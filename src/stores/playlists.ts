// Playlist editing (online only).
//
// Edits are optimistic: the cached playlist (and the playlist list) update immediately,
// so every view shows the change, then the server call runs. Calls for one playlist run
// one after another, so position-based edits (remove by index) line up with the server's
// state. If a call fails, the cached copies are dropped, views refetch the server's truth,
// and a toast says what went wrong.

import type { Id, Playlist, PlaylistWithSongs, Song, SubsonicClient } from "@/api";
import { invalidate, peekCached, setCached } from "@/composables/useApi";
import { describeError } from "@/errors";
import { promptText } from "./dialog";
import { getPlaylist, getPlaylists } from "./playback";
import { useSession } from "./session";
import { toast } from "./toast";

const { client, session } = useSession();

/** Only your own playlists are editable; others' public playlists are read-only. */
// Navidrome usernames are case-insensitive at login: a user who logs in as "Alice" may own "alice"'s lists.
export function isOwnPlaylist(p: Pick<Playlist, "owner">): boolean {
  const me = session.value?.credentials.username;
  return !p.owner || (!!me && p.owner.toLowerCase() === me.toLowerCase());
}

/** Refetch the playlist list in the background (it may have changed elsewhere, e.g. in
 * Navidrome's own UI); views showing it update when it arrives. */
export async function refreshPlaylists() {
  const c = client.value;
  if (!c) return;
  try {
    setCached("playlists", await c.getPlaylists());
  } catch {
    // Keep showing the cached list.
  }
}

// --- cache --------------------------------------------------------------------------

const summary = (p: PlaylistWithSongs): Playlist => {
  const { entry, ...rest } = p;
  void entry;
  return rest;
};

/** Store a playlist (with recomputed totals) in the cache, and in the playlist list. */
function store(p: PlaylistWithSongs) {
  const entry = p.entry ?? [];
  const full: PlaylistWithSongs = {
    ...p,
    entry,
    songCount: entry.length,
    duration: entry.reduce((sum, s) => sum + (s.duration ?? 0), 0),
    changed: new Date().toISOString(),
  };
  setCached(`playlist:${p.id}`, full);
  const list = peekCached<Playlist[]>("playlists");
  if (list) {
    const exists = list.some((x) => x.id === p.id);
    setCached(
      "playlists",
      exists ? list.map((x) => (x.id === p.id ? summary(full) : x)) : [...list, summary(full)],
    );
  }
}

function forget(id: Id) {
  invalidate(`playlist:${id}`);
  invalidate("playlists");
}

// --- server calls, serialized per playlist ------------------------------------------

const queues = new Map<Id, Promise<unknown>>();

function serial(id: Id, call: (c: SubsonicClient) => Promise<unknown>): Promise<void> {
  const run = async () => {
    const c = client.value;
    if (!c) throw new Error("Not logged in.");
    await call(c);
  };
  const next = (queues.get(id) ?? Promise.resolve()).catch(() => {}).then(run);
  queues.set(id, next);
  return next;
}

async function edit(
  id: Id,
  change: (p: PlaylistWithSongs) => PlaylistWithSongs,
  call: (
    c: SubsonicClient,
    before: PlaylistWithSongs,
    after: PlaylistWithSongs,
  ) => Promise<unknown>,
): Promise<boolean> {
  // From the cache when there (it is, for a page showing the playlist), so the change
  // lands synchronously and list animations can measure the new rows on the next tick.
  let before: PlaylistWithSongs;
  try {
    before = peekCached<PlaylistWithSongs>(`playlist:${id}`) ?? (await getPlaylist(id));
  } catch (e) {
    toast(describeError(e), 4000);
    return false;
  }
  if (!isOwnPlaylist(before)) {
    toast("You can only edit your own playlists.", 4000);
    return false;
  }
  const after = change(before);
  store(after);
  try {
    await serial(id, (c) => call(c, before, after));
    return true;
  } catch (e) {
    forget(id);
    toast(`Couldn't save “${before.name}”: ${describeError(e)}`, 5000);
    return false;
  }
}

// --- operations ---------------------------------------------------------------------

/** Creates a playlist (optionally with songs) and returns its id. */
export async function createPlaylist(
  name: string,
  songs: readonly Song[] = [],
): Promise<Id | undefined> {
  const c = client.value;
  if (!c) return undefined;
  try {
    let created = await c.createPlaylist(
      name,
      songs.map((s) => s.id),
    );
    if (!created) {
      // Plain Subsonic servers don't return it: find the newest playlist with this name.
      invalidate("playlists");
      const all = await getPlaylists();
      const match = all
        .filter((p) => p.name === name && isOwnPlaylist(p))
        .sort((a, b) => b.created.localeCompare(a.created))[0];
      if (!match) return undefined;
      created = await c.getPlaylist(match.id);
    }
    store({ ...created, entry: created.entry ?? [...songs] });
    toast(`Created “${name}”`);
    return created.id;
  } catch (e) {
    toast(`Couldn't create “${name}”: ${describeError(e)}`, 5000);
    return undefined;
  }
}

export function renamePlaylist(id: Id, name: string) {
  return edit(
    id,
    (p) => ({ ...p, name }),
    (c) => c.updatePlaylist(id, { name }),
  );
}

export async function deletePlaylist(id: Id): Promise<boolean> {
  const c = client.value;
  if (!c) return false;
  const list = peekCached<Playlist[]>("playlists");
  if (list)
    setCached(
      "playlists",
      list.filter((p) => p.id !== id),
    );
  try {
    await serial(id, (cl) => cl.deletePlaylist(id));
    // The playlist's own cache entry stays: dropping it would make the open page refetch
    // a playlist that's gone. Nothing links to it any more.
    return true;
  } catch (e) {
    forget(id);
    toast(`Couldn't delete the playlist: ${describeError(e)}`, 5000);
    return false;
  }
}

export async function addToPlaylist(id: Id, songs: readonly Song[]) {
  if (!songs.length) return false;
  const ok = await edit(
    id,
    (p) => ({ ...p, entry: [...(p.entry ?? []), ...songs] }),
    (c) => c.updatePlaylist(id, { add: songs.map((s) => s.id) }),
  );
  if (ok) {
    const name = peekCached<PlaylistWithSongs>(`playlist:${id}`)?.name ?? "playlist";
    toast(songs.length === 1 ? `Added to “${name}”` : `Added ${songs.length} songs to “${name}”`);
  }
  return ok;
}

export function removeFromPlaylist(id: Id, index: number) {
  return edit(
    id,
    (p) => ({ ...p, entry: (p.entry ?? []).filter((_, i) => i !== index) }),
    (c) => c.updatePlaylist(id, { removeIndexes: [index] }),
  );
}

export function movePlaylistSong(id: Id, from: number, to: number) {
  return edit(
    id,
    (p) => {
      const entry = [...(p.entry ?? [])];
      const [song] = entry.splice(from, 1);
      if (song) entry.splice(to, 0, song);
      return { ...p, entry };
    },
    (c, _before, after) =>
      c.replacePlaylistSongs(
        id,
        (after.entry ?? []).map((s) => s.id),
      ),
  );
}

/** Ask for a name and create a playlist (with `songs`); returns its id. */
export async function promptNewPlaylist(songs: readonly Song[] = []): Promise<Id | undefined> {
  const name = await promptText({
    title: "New playlist",
    placeholder: "Name",
    confirm: "Create",
  });
  return name ? createPlaylist(name, songs) : undefined;
}
