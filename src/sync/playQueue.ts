// Cross-device play queue: what to save, how to restore, and who owns
// playback. Framework-agnostic and pure; the sync store does the I/O and timing.

import type { PlayQueue } from "@/api";

export interface SavedQueue<T> {
  tracks: T[];
  index: number;
  /** Seconds. */
  position: number;
}

/** What savePlayQueue stores: the flat play order, the current track, position in ms. */
export function toSave<T extends { id: string }>(
  tracks: readonly T[],
  index: number,
  positionSeconds: number,
): { ids: string[]; current?: string; position: number } {
  return {
    ids: tracks.map((t) => t.id),
    current: tracks[index]?.id,
    position: Math.max(0, Math.round(positionSeconds * 1000)),
  };
}

/** A server queue as tracks + index + seconds; undefined when it's empty. */
export function fromServer<T extends { id: string }>(
  pq: Pick<PlayQueue, "current" | "position"> & { entry?: T[] },
): SavedQueue<T> | undefined {
  const tracks = pq.entry ?? [];
  if (!tracks.length) return undefined;
  const index = Math.max(
    0,
    tracks.findIndex((t) => t.id === pq.current),
  );
  return { tracks, index, position: (pq.position ?? 0) / 1000 };
}

/**
 * Whether another client saved the queue since this device last did: then it owns
 * playback, and this device yields. A queue saved by nobody (or never) is up for grabs.
 */
export function savedElsewhere(
  pq: Pick<PlayQueue, "changedBy"> | undefined,
  ours: string,
): boolean {
  return !!pq?.changedBy && pq.changedBy !== ours;
}

/** Same tracks, same current track, and the position within a few seconds. */
export function sameQueue<T extends { id: string }>(
  a: SavedQueue<T>,
  b: SavedQueue<T>,
  toleranceSeconds = 5,
): boolean {
  return (
    a.tracks.length === b.tracks.length &&
    a.tracks.every((t, i) => t.id === b.tracks[i]!.id) &&
    a.index === b.index &&
    Math.abs(a.position - b.position) <= toleranceSeconds
  );
}
