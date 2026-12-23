// Pinned downloads. Pins are references, not copies: a song
// stays on the device while any pin references it. Framework-agnostic and pure; the
// downloads store does the I/O.

import { type Quality, requestParams, transcodes } from "@/audio";

export type PinKind = "song" | "album" | "playlist";

export interface PinnedSong {
  id: string;
  title: string;
  artist?: string;
  album?: string;
  albumId?: string;
  coverArt?: string;
  duration?: number;
  suffix?: string;
  bitRate?: number;
  bitDepth?: number;
  samplingRate?: number;
  size?: number;
}

export interface Pin {
  kind: PinKind;
  id: string;
  name: string;
  coverArt?: string;
  /** The songs this pin keeps on the device (a playlist's change with it). */
  songs: PinnedSong[];
  /** Epoch milliseconds. */
  at: number;
}

/** A stored song: what was downloaded, so the indicator can say what plays offline. */
export interface StoredSong {
  id: string;
  quality: Quality;
  /** Bytes. */
  size: number;
  at: number;
}

export const pinKey = (kind: PinKind, id: string) => `${kind}:${id}`;

/** Every song some pin references, first pin first. */
export function requiredSongs(pins: readonly Pin[]): Map<string, PinnedSong> {
  const out = new Map<string, PinnedSong>();
  for (const pin of pins) for (const s of pin.songs) if (!out.has(s.id)) out.set(s.id, s);
  return out;
}

/**
 * The pinned songs that are on the device, each once: the latest pin first, and within a
 * pin its own order (so an album stays in track order).
 */
export function downloadedSongs(
  pins: readonly Pin[],
  stored: { has(id: string): boolean },
): PinnedSong[] {
  const latestFirst = [...pins].sort((a, b) => b.at - a.at);
  return [...requiredSongs(latestFirst).values()].filter((s) => stored.has(s.id));
}

/** What to fetch and what to delete to make the stored songs match the pins. */
export function reconcile(
  pins: readonly Pin[],
  stored: ReadonlySet<string>,
): { download: PinnedSong[]; remove: string[] } {
  const required = requiredSongs(pins);
  return {
    download: [...required.values()].filter((s) => !stored.has(s.id)),
    remove: [...stored].filter((id) => !required.has(id)),
  };
}

/** Rough download size in bytes at `quality`; 0 when nothing is known. */
export function estimateBytes(song: PinnedSong, quality: Quality): number {
  if (!transcodes(song, quality)) {
    if (song.size) return song.size;
    return ((song.bitRate ?? 0) * 1000 * (song.duration ?? 0)) / 8;
  }
  const { maxBitRate = 0 } = requestParams(quality);
  return (maxBitRate * 1000 * (song.duration ?? 0)) / 8;
}

/** Keep only what a pin needs from a Song (pins are stored, so keep them small). */
export function pinnedSong(s: PinnedSong): PinnedSong {
  const { id, title, artist, album, albumId, coverArt, duration } = s;
  const { suffix, bitRate, bitDepth, samplingRate, size } = s;
  return {
    id,
    title,
    artist,
    album,
    albumId,
    coverArt,
    duration,
    suffix,
    bitRate,
    bitDepth,
    samplingRate,
    size,
  };
}

/** How many of a pin's songs are stored. */
export function pinProgress(
  pin: Pin,
  stored: ReadonlySet<string>,
): { done: number; total: number } {
  const ids = new Set(pin.songs.map((s) => s.id));
  let done = 0;
  for (const id of ids) if (stored.has(id)) done++;
  return { done, total: ids.size };
}
