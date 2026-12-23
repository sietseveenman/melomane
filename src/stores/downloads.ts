// Pinned downloads: pin songs, albums and playlists; their
// audio is fetched at the per-device download quality and kept in OPFS until no pin needs
// it. Personal devices only. Pins and the index of stored songs live in IndexedDB.
//
// One sync loop does all the work, one song at a time: remove what no pin references,
// then download what's missing. Anything that changes pins (pin, unpin, a pinned
// playlist changing) kicks it.

import { computed, shallowRef, watch } from "vue";
import type { AlbumWithSongs, PlaylistWithSongs, Song } from "@/api";
import { requestParams } from "@/audio";
import { peekCached } from "@/composables/useApi";
import { formatBytes } from "@/format";
import {
  type AudioStore,
  createAudioStore,
  type Db,
  estimateBytes,
  openDb,
  type Pin,
  type PinKind,
  pinKey,
  pinnedSong,
  pinProgress,
  reconcile,
  requiredSongs,
  type StoredSong,
} from "@/offline";
import { confirmAction } from "./dialog";
import { useSession } from "./session";
import { useSettings } from "./settings";
import { toast } from "./toast";

const { session, client } = useSession();
const { downloadQuality } = useSettings();

/** Downloads are for personal devices; public devices only stream. */
const enabled = computed(() => !!session.value?.personal && db !== undefined && available.value);

const pins = shallowRef<Pin[]>([]);
const stored = shallowRef<ReadonlyMap<string, StoredSong>>(new Map());
const storedIds = computed<ReadonlySet<string>>(() => new Set(stored.value.keys()));
/** The song being downloaded; `total` is an estimate when the server sends no length. */
const active = shallowRef<{ id: string; title: string; received: number; total: number }>();
/** The id of that song, until it's stored. A computed of its own: `active` changes with every
 * chunk, and song rows only need to know which song it is. */
const downloadingId = computed(() => {
  const id = active.value?.id;
  return id !== undefined && !storedIds.value.has(id) ? id : undefined;
});
/** Songs that failed this session; retried when back online or on a new pin. */
const failed = shallowRef<ReadonlySet<string>>(new Set());
const usage = shallowRef<{ used: number; quota: number; persisted: boolean }>();
const available = shallowRef(false);

let db: Db | undefined;
let audio: AudioStore | undefined;

const ready = (async () => {
  try {
    db = await openDb("melomane", 1, ["pins", "songs", "audio"]);
    audio = await createAudioStore(db, "audio");
    pins.value = (await db.getAll<Pin>("pins")).sort((a, b) => a.at - b.at);
    stored.value = new Map((await db.getAll<StoredSong>("songs")).map((s) => [s.id, s]));
    available.value = true;
  } catch {
    db = undefined; // IndexedDB unavailable (some private modes): no downloads.
  }
  void updateUsage();
  void refreshPinnedPlaylists();
  void sync();
})();

async function updateUsage() {
  const est = await navigator.storage?.estimate?.().catch(() => undefined);
  const persisted = (await navigator.storage?.persisted?.().catch(() => false)) ?? false;
  usage.value = est ? { used: est.usage ?? 0, quota: est.quota ?? 0, persisted } : undefined;
}

// --- Sync loop -------------------------------------------------------------------

let running = false;
let again = false;
let abort: AbortController | undefined;

async function sync() {
  // Pins and the stored index load one after the other: never reconcile in between.
  await ready;
  if (running) {
    again = true;
    return;
  }
  running = true;
  try {
    do {
      again = false;
      const { download, remove } = reconcile(pins.value, storedIds.value);
      for (const id of remove) await removeSong(id);
      if (!enabled.value || !client.value || !navigator.onLine) break;
      const next = download.find((s) => !failed.value.has(s.id));
      if (!next) break;
      if (await fetchSong(next)) again = true;
    } while (again);
  } finally {
    running = false;
    active.value = undefined;
    void updateUsage();
  }
}

/** Download one song; false when downloading should stop (e.g. storage is full). */
async function fetchSong(song: Pin["songs"][number]): Promise<boolean> {
  const c = client.value!;
  const quality = downloadQuality.value;
  // The download endpoint returns the original file; stream transcodes.
  const url =
    quality === "original" ? c.downloadUrl(song.id) : c.streamUrl(song.id, requestParams(quality));
  const estimate = estimateBytes(song, quality);
  active.value = { id: song.id, title: song.title, received: 0, total: estimate };
  abort = new AbortController();
  try {
    const res = await fetch(url, { signal: abort.signal });
    const type = res.headers.get("content-type") ?? "";
    // Subsonic errors arrive as a 200 with a JSON or XML body.
    if (!res.ok || !res.body || /json|xml/.test(type)) throw new Error(`HTTP ${res.status}`);
    const total = Number(res.headers.get("content-length")) || estimate;
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.length;
      active.value = { id: song.id, title: song.title, received, total: Math.max(total, received) };
    }
    const blob = new Blob(chunks as BlobPart[], { type });
    await audio!.put(song.id, blob);
    const record: StoredSong = { id: song.id, quality, size: blob.size, at: Date.now() };
    await db!.put("songs", song.id, record);
    stored.value = new Map(stored.value).set(song.id, record);
    return true;
  } catch (e) {
    if (abort.signal.aborted) return true; // unpinned meanwhile
    failed.value = new Set(failed.value).add(song.id);
    if (e instanceof DOMException && e.name === "QuotaExceededError") {
      toast("This device is out of storage. Downloads paused.", 5000);
      return false;
    }
    toast(`Couldn't download “${song.title}”.`, 4000);
    return true;
  } finally {
    abort = undefined;
  }
}

async function removeSong(id: string) {
  await audio?.delete(id);
  await db?.delete("songs", id);
  const next = new Map(stored.value);
  next.delete(id);
  stored.value = next;
}

// --- Pins ------------------------------------------------------------------------

async function savePin(pin: Pin) {
  await db!.put("pins", pinKey(pin.kind, pin.id), pin);
  const key = pinKey(pin.kind, pin.id);
  const i = pins.value.findIndex((p) => pinKey(p.kind, p.id) === key);
  pins.value = i < 0 ? [...pins.value, pin] : pins.value.map((x, j) => (j === i ? pin : x));
}

/** Pin a song, album or playlist: its songs download and stay until unpinned. */
export async function pin(
  kind: PinKind,
  id: string,
  name: string,
  songs: readonly Song[],
  coverArt?: string,
) {
  await ready;
  if (!enabled.value) return;
  const p: Pin = { kind, id, name, coverArt, songs: songs.map(pinnedSong), at: Date.now() };

  // Warn before a download that won't fit.
  const missing = reconcile([...pins.value, p], storedIds.value).download;
  const need = missing.reduce((n, s) => n + estimateBytes(s, downloadQuality.value), 0);
  const est = await navigator.storage?.estimate?.().catch(() => undefined);
  const free = est?.quota ? est.quota - (est.usage ?? 0) : Infinity;
  if (need > free) {
    const ok = await confirmAction({
      title: "Not enough space",
      text: `“${name}” needs about ${formatBytes(need)}, but only ${formatBytes(free)} is free on this device. Download anyway?`,
      confirm: "Download",
    });
    if (!ok) return;
  }
  // Ask the browser not to evict downloads under storage pressure.
  void navigator.storage?.persist?.().catch(() => false);

  await savePin(p);
  failed.value = new Set();
  void sync();
}

/** Remove a pin; its songs go unless another pin still references them. */
export async function unpin(kind: PinKind, id: string) {
  await ready;
  if (!db) return;
  const key = pinKey(kind, id);
  await db.delete("pins", key);
  pins.value = pins.value.filter((p) => pinKey(p.kind, p.id) !== key);
  if (active.value && !requiredSongs(pins.value).has(active.value.id)) abort?.abort();
  void sync();
}

/** Unpin an album or playlist, after asking. */
export async function removeDownload(kind: PinKind, id: string, name: string) {
  const ok = await confirmAction({
    title: "Remove download",
    text: `Remove “${name}” from this device? Songs that are also in another download stay.`,
    confirm: "Remove",
  });
  if (ok) await unpin(kind, id);
}

/** Follow a pinned playlist's changes. */
async function updatePlaylistPin(pl: PlaylistWithSongs) {
  const p = pins.value.find((x) => x.kind === "playlist" && x.id === pl.id);
  if (!p) return;
  const songs = (pl.entry ?? []).map(pinnedSong);
  const same =
    p.name === pl.name &&
    songs.length === p.songs.length &&
    songs.every((s, i) => s.id === p.songs[i]!.id);
  if (same) return;
  await savePin({ ...p, name: pl.name, coverArt: pl.coverArt, songs });
  void sync();
}

/**
 * After a catalog sync: pinned albums take the server's current song list, so songs
 * whose ids changed (moved or renamed files) are fetched again and the
 * orphaned copies released.
 */
export async function followAlbums(albums: readonly AlbumWithSongs[]) {
  await ready;
  let changed = false;
  for (const a of albums) {
    const p = pins.value.find((x) => x.kind === "album" && x.id === a.id);
    if (!p) continue;
    const songs = (a.song ?? []).map(pinnedSong);
    if (songs.length === p.songs.length && songs.every((s, i) => s.id === p.songs[i]!.id)) continue;
    await savePin({ ...p, name: a.name, coverArt: a.coverArt, songs });
    changed = true;
  }
  if (changed) void sync();
}

async function refreshPinnedPlaylists() {
  const c = client.value;
  if (!c || !navigator.onLine) return;
  for (const p of pins.value.filter((x) => x.kind === "playlist")) {
    try {
      await updatePlaylistPin(await c.getPlaylist(p.id));
    } catch {
      // Offline, or the playlist is gone: keep what's pinned.
    }
  }
}

// Edits made in the app (and any refetch) land in the API cache: follow them there.
watch(
  () =>
    pins.value
      .filter((p) => p.kind === "playlist")
      .map((p) => peekCached<PlaylistWithSongs>(`playlist:${p.id}`)),
  (lists) => lists.forEach((pl) => pl && void updatePlaylistPin(pl)),
);

watch(client, () => {
  void refreshPinnedPlaylists();
  void sync();
});
window.addEventListener("online", () => {
  failed.value = new Set();
  void refreshPinnedPlaylists();
  void sync();
});

// --- Playback ----------------------------------------------------------------------

/** The stored copy of a song, if any (synchronous, for the player). */
export function storedSong(id: string): StoredSong | undefined {
  return stored.value.get(id);
}

/** A playable URL for a stored song; revoke it with URL.revokeObjectURL when done. */
export async function localUrl(id: string): Promise<string | undefined> {
  await ready;
  const blob = await audio?.get(id);
  return blob ? URL.createObjectURL(blob) : undefined;
}

export function useDownloads() {
  return {
    enabled,
    pins,
    stored,
    active,
    downloadingId,
    usage,
    isStored: (id: string) => storedIds.value.has(id),
    pinOf: (kind: PinKind, id: string) => pins.value.find((p) => p.kind === kind && p.id === id),
    progress: (p: Pin) => pinProgress(p, storedIds.value),
  };
}
