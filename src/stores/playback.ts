// Playback actions used across views and the track menu: play an album/playlist from
// a given song, queue songs, and find the playlists a song is in ("Play from").

import type { Album, AlbumWithSongs, Id, Playlist, PlaylistWithSongs, Song } from "@/api";
import { cached } from "@/composables/useApi";
import { describeError } from "@/errors";
import { type QueueSource, shuffled } from "@/queue";
import { useCatalog } from "./catalog";
import { storedSong } from "./downloads";
import { useNetwork } from "./network";
import { usePlayer } from "./player";
import { toast } from "./toast";

const { player } = usePlayer();
const { online } = useNetwork();

/** Offline, only downloaded songs can play. */
export const playable = (s: Song) => online.value || storedSong(s.id) !== undefined;

export const getAlbum = (id: Id) => cached<AlbumWithSongs>(`album:${id}`, (c) => c.getAlbum(id));
export const getPlaylist = (id: Id) =>
  cached<PlaylistWithSongs>(`playlist:${id}`, (c) => c.getPlaylist(id));
export const getPlaylists = () => cached<Playlist[]>("playlists", (c) => c.getPlaylists());

/** Replace the queue with `songs`, starting at `start` (a song id or an index). */
export function playList(songs: readonly Song[], start: Id | number, source: QueueSource) {
  let index = Math.max(
    0,
    typeof start === "number" ? start : songs.findIndex((s) => s.id === start),
  );
  if (!online.value) {
    // Queue only what's on the device, starting at the chosen song (or the next one).
    const first = songs.findIndex((s, i) => i >= index && playable(s));
    const startSong = songs[first === -1 ? songs.findIndex(playable) : first];
    songs = songs.filter(playable);
    if (!songs.length) {
      toast("Offline · none of these songs are downloaded", 3500);
      return;
    }
    index = Math.max(0, songs.indexOf(startSong!));
  }
  player.playFrom(songs, index, source);
}

export async function playAlbum(id: Id, startSongId?: Id) {
  await report(async () => {
    const album = await getAlbum(id);
    playList(album.song ?? [], startSongId ?? 0, { kind: "album", id, name: album.name });
  });
}

export async function playPlaylist(id: Id, startSongId?: Id) {
  await report(async () => {
    const pl = await getPlaylist(id);
    playList(pl.entry ?? [], startSongId ?? 0, { kind: "playlist", id, name: pl.name });
  });
}

/**
 * Replace the queue with every song in the library, in random order. The list itself
 * is shuffled; the shuffle mode is left as it is.
 */
export async function shuffleLibrary() {
  await report(async () => {
    const songs = await librarySongs();
    if (!songs.length) return toast("The library is empty", 3000);
    playList(shuffled(songs), 0, { kind: "library", name: "Library" });
  });
}

/** Every song: from the synced catalog, or (public devices, no sync yet) from the server. */
async function librarySongs(): Promise<Song[]> {
  const synced = useCatalog().catalog.value.albums;
  if (synced.length) return synced.flatMap((a) => a.song ?? []);
  const list = await cached<Album[]>("albums:az", async (c) => {
    const out: Album[] = [];
    for (let offset = 0; ; offset += 500) {
      const page = await c.getAlbumList2({ type: "alphabeticalByName", size: 500, offset });
      out.push(...page);
      if (page.length < 500) return out;
    }
  });
  const albums = await Promise.all(list.map((a) => getAlbum(a.id)));
  return albums.flatMap((a) => a.song ?? []);
}

export function playNext(songs: readonly Song[]) {
  songs = songs.filter(playable);
  if (!songs.length) return;
  player.playNext(songs);
  toast(
    songs.length === 1 ? `Playing next: ${songs[0]!.title}` : `Playing ${songs.length} songs next`,
  );
}

export function addToQueue(songs: readonly Song[]) {
  songs = songs.filter(playable);
  if (!songs.length) return;
  player.addToQueue(songs);
  toast(
    songs.length === 1
      ? `Added to queue: ${songs[0]!.title}`
      : `Added ${songs.length} songs to queue`,
  );
}

/**
 * Playlists that contain the song. Online only: loads every playlist (cached), which is
 * fine for a family library; the catalog sync will index this locally later.
 */
export async function playlistsContaining(songId: Id): Promise<Playlist[]> {
  const all = await getPlaylists();
  const full = await Promise.all(all.map((p) => getPlaylist(p.id)));
  return full.filter((p) => p.entry?.some((s) => s.id === songId));
}

async function report(fn: () => Promise<void>) {
  try {
    await fn();
  } catch (e) {
    toast(describeError(e), 4000);
  }
}
