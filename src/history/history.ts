// Local play history: a per-device,
// per-user list of recent plays. Not synced, not sent to the server. Framework-agnostic
// and immutable, like the queue model.

/** Where a play came from: what "Recently played" links back to. */
export interface PlayContext {
  kind: "album" | "playlist";
  id: string;
  name: string;
  /** Cover of the played song; for playlists the Home view prefers the playlist's own. */
  coverArt?: string;
  artist?: string;
}

export interface Play {
  songId: string;
  /** Song title, for "Recently played". Missing in plays stored before it was added. */
  title?: string;
  /** The song's album, for leaving recent albums out of the recommendations. */
  albumId?: string;
  context?: PlayContext;
  /** Epoch milliseconds. */
  at: number;
}

/** Newest first. */
export type History = readonly Play[];

/** Plays kept; older ones drop off. */
export const MAX_PLAYS = 200;
/** A play counts after this many seconds, or after half of a shorter track. */
export const COUNT_AFTER = 30;

export function counts(position: number, duration: number): boolean {
  const threshold = duration > 0 ? Math.min(COUNT_AFTER, duration / 2) : COUNT_AFTER;
  return position >= threshold;
}

export interface SongLike {
  id: string;
  title?: string;
  album?: string;
  albumId?: string;
  artist?: string;
  coverArt?: string;
}

export interface SourceLike {
  kind: string;
  id?: string;
  name: string;
}

/**
 * The context to remember for a song played from `source`. Albums and playlists are
 * remembered as such; anything else (and a song queued into another album's queue with
 * "play next") falls back to the song's own album.
 */
export function contextFor(song: SongLike, source?: SourceLike): PlayContext | undefined {
  const art = { coverArt: song.coverArt, artist: song.artist };
  if (source?.kind === "playlist" && source.id) {
    return { kind: "playlist", id: source.id, name: source.name, ...art };
  }
  if (source?.kind === "album" && source.id && (!song.albumId || song.albumId === source.id)) {
    return { kind: "album", id: source.id, name: source.name, ...art };
  }
  if (song.albumId) {
    return { kind: "album", id: song.albumId, name: song.album ?? song.title ?? "", ...art };
  }
  return undefined;
}

export function addPlay(history: History, play: Play): History {
  return [play, ...history].slice(0, MAX_PLAYS);
}

/**
 * Songs played, most recent first, each once, with the album or playlist they were
 * played from (plays without one are left out: there's nothing to play them from).
 */
export function recentSongs(history: History, limit = 12): (Play & { context: PlayContext })[] {
  const seen = new Set<string>();
  const out: (Play & { context: PlayContext })[] = [];
  for (const play of history) {
    if (!play.context || seen.has(play.songId)) continue;
    seen.add(play.songId);
    out.push(play as Play & { context: PlayContext });
    if (out.length === limit) break;
  }
  return out;
}

/** Albums of the last `plays` plays: the recommendations leave these out. */
export function recentAlbumIds(history: History, plays = 20): Set<string> {
  const ids = new Set<string>();
  for (const p of history.slice(0, plays)) if (p.albumId) ids.add(p.albumId);
  return ids;
}

/** Parse stored history, dropping anything malformed. */
export function parseHistory(json: string | null): History {
  if (!json) return [];
  try {
    const data: unknown = JSON.parse(json);
    if (!Array.isArray(data)) return [];
    return data.filter(
      (p): p is Play =>
        typeof p === "object" &&
        p !== null &&
        typeof (p as Play).songId === "string" &&
        typeof (p as Play).at === "number",
    );
  } catch {
    return [];
  }
}
