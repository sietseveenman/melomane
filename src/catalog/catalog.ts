// Local catalog: albums with their songs, artists and
// playlists with their songs, kept on personal devices so the library can be browsed
// and searched offline. Framework-agnostic and pure: the catalog store does the I/O.
//
// `answer` serves the same cache keys the views load through useApi, so views work
// unchanged offline.

import type {
  Album,
  AlbumWithSongs,
  Artist,
  ArtistIndex,
  ArtistWithAlbums,
  Playlist,
  PlaylistWithSongs,
  SearchResult3,
  Song,
} from "@/api";
import type { Favorites } from "@/favorites";

export interface Catalog {
  albums: AlbumWithSongs[];
  artists: ArtistIndex[];
  playlists: PlaylistWithSongs[];
  /** The user's favorites as last fetched (src/stores/favorites.ts), for offline use. */
  favorites?: Favorites;
  /** Epoch milliseconds; 0 when never synced. */
  syncedAt: number;
}

export const emptyCatalog = (): Catalog => ({
  albums: [],
  artists: [],
  playlists: [],
  syncedAt: 0,
});

// --- Sync planning ------------------------------------------------------------------

/**
 * What an album list entry says about the album. The API has no "changed" date for
 * albums, so a different signature (tracks added or removed, retagged name, new cover,
 * ...) means fetching the album again.
 */
export function albumSignature(a: Album): string {
  return [a.name, a.artist, a.songCount, a.duration, a.created, a.coverArt, a.year].join("|");
}

/** Albums to fetch (new or changed) and stored albums to keep, given the server's list. */
export function planAlbums(
  list: readonly Album[],
  have: readonly AlbumWithSongs[],
): { fetch: string[]; keep: Map<string, AlbumWithSongs> } {
  const stored = new Map(have.map((a) => [a.id, a]));
  const keep = new Map<string, AlbumWithSongs>();
  const fetch: string[] = [];
  for (const a of list) {
    const s = stored.get(a.id);
    if (s && albumSignature(s) === albumSignature(a)) keep.set(a.id, s);
    else fetch.push(a.id);
  }
  return { fetch, keep };
}

/** Playlists to fetch (new or changed since stored) and stored ones to keep. */
export function planPlaylists(
  list: readonly Playlist[],
  have: readonly PlaylistWithSongs[],
): { fetch: string[]; keep: Map<string, PlaylistWithSongs> } {
  const stored = new Map(have.map((p) => [p.id, p]));
  const keep = new Map<string, PlaylistWithSongs>();
  const fetch: string[] = [];
  for (const p of list) {
    const s = stored.get(p.id);
    if (s && s.changed === p.changed && s.songCount === p.songCount && s.name === p.name)
      keep.set(p.id, s);
    else fetch.push(p.id);
  }
  return { fetch, keep };
}

// --- Queries -------------------------------------------------------------------------

const sortKey = (a: Album) => (a.sortName ?? a.name).toLowerCase();

export function sortAlbums(albums: readonly Album[], by: "az" | "newest"): Album[] {
  return [...albums].sort((a, b) =>
    by === "newest" ? b.created.localeCompare(a.created) : sortKey(a).localeCompare(sortKey(b)),
  );
}

/** An album list entry: the album without its songs, like getAlbumList2 returns. */
const entry = ({ song: _song, ...a }: AlbumWithSongs): Album => a;

export function allArtists(c: Catalog): Artist[] {
  return c.artists.flatMap((i) => i.artist ?? []);
}

export function artistWithAlbums(c: Catalog, id: string): ArtistWithAlbums | undefined {
  const artist = allArtists(c).find((a) => a.id === id);
  if (!artist) return undefined;
  const album = c.albums
    .filter((a) => a.artistId === id || a.artists?.some((r) => r.id === id))
    .map(entry)
    .sort((a, b) => (a.year ?? 0) - (b.year ?? 0));
  return { ...artist, album };
}

/** Lowercase without accents: "Beyoncé" matches "beyonce". */
const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** Every word of the query appears in one of the fields. */
function matcher(query: string) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  return (...fields: (string | undefined)[]) => {
    const text = fold(fields.filter(Boolean).join(" "));
    return words.length > 0 && words.every((w) => text.includes(w));
  };
}

/** Local search, shaped like search3 with the counts the library view asks for. */
export function search(
  c: Catalog,
  query: string,
  limits = { song: 12, album: 30, artist: 20 },
): Required<SearchResult3> {
  const match = matcher(query);
  const song: Song[] = [];
  for (const a of c.albums) {
    for (const s of a.song ?? []) {
      if (song.length >= limits.song) break;
      if (match(s.title, s.artist, s.album)) song.push(s);
    }
  }
  return {
    artist: allArtists(c)
      .filter((a) => match(a.name))
      .slice(0, limits.artist),
    album: c.albums
      .filter((a) => match(a.name, a.artist))
      .slice(0, limits.album)
      .map(entry),
    song,
  };
}

/**
 * The part of the catalog that's on the device, to browse and search with `answer`: albums
 * and playlists with at least one stored song, holding only those songs (their `songCount`
 * stays the full count), and the artists of those albums.
 */
export function onDevice(c: Catalog, isStored: (songId: string) => boolean): Catalog {
  const albums = c.albums
    .map((a) => ({ ...a, song: (a.song ?? []).filter((s) => isStored(s.id)) }))
    .filter((a) => a.song.length);
  const playlists = c.playlists
    .map((p) => ({ ...p, entry: (p.entry ?? []).filter((s) => isStored(s.id)) }))
    .filter((p) => p.entry.length);
  const albumCounts = new Map<string, number>();
  for (const a of albums) {
    for (const id of new Set([a.artistId, ...(a.artists ?? []).map((r) => r.id)])) {
      if (id) albumCounts.set(id, (albumCounts.get(id) ?? 0) + 1);
    }
  }
  const artists = c.artists
    .map((i) => ({
      ...i,
      artist: (i.artist ?? [])
        .filter((a) => albumCounts.has(a.id))
        .map((a) => ({ ...a, albumCount: albumCounts.get(a.id) })),
    }))
    .filter((i) => i.artist.length);
  return { ...c, albums, artists, playlists };
}

/**
 * The cached value for a useApi/cached key, from the catalog; undefined for keys the
 * catalog can't answer (they show their usual error offline).
 */
export function answer(c: Catalog, key: string): unknown {
  if (!c.syncedAt) return undefined;
  const i = key.indexOf(":");
  const kind = i < 0 ? key : key.slice(0, i);
  const arg = i < 0 ? "" : key.slice(i + 1);
  switch (kind) {
    case "albums":
      return sortAlbums(c.albums.map(entry), arg === "newest" ? "newest" : "az");
    case "home":
      return arg === "newest" ? sortAlbums(c.albums.map(entry), "newest").slice(0, 18) : undefined;
    case "album":
      return c.albums.find((a) => a.id === arg);
    case "artists":
      return c.artists;
    case "artist":
      return artistWithAlbums(c, arg);
    case "playlists":
      return c.playlists.map(({ entry: _entry, ...p }) => p);
    case "playlist":
      return c.playlists.find((p) => p.id === arg);
    case "search":
      return search(c, arg);
    default:
      return undefined;
  }
}

/** Fold a fresh server answer for `key` into the catalog (keeps offline views current). */
export function remember(c: Catalog, key: string, value: unknown): Catalog | undefined {
  if (!c.syncedAt) return undefined;
  if (key.startsWith("album:")) {
    const a = value as AlbumWithSongs;
    const i = c.albums.findIndex((x) => x.id === a.id);
    if (i < 0) return undefined;
    return { ...c, albums: c.albums.map((x, j) => (j === i ? a : x)) };
  }
  if (key.startsWith("playlist:")) {
    const p = value as PlaylistWithSongs;
    const i = c.playlists.findIndex((x) => x.id === p.id);
    const playlists = i < 0 ? [...c.playlists, p] : c.playlists.map((x, j) => (j === i ? p : x));
    return { ...c, playlists };
  }
  return undefined;
}
