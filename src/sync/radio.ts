// The radio and the server's play queue. A station isn't in the queue, but starting one has to
// stop my other devices like playing music does, so it claims the queue without changing it.

import type { PlayQueue } from "@/api";
import { savedElsewhere } from "./playQueue";

type Saved = Pick<PlayQueue, "changedBy" | "entry"> | undefined;

/**
 * How a station claims the queue on the server:
 * - "adopt": take that queue over here first, then save it back. Another device saved it last
 *   (what's here is older), or there's nothing here to save.
 * - "save": save the one here, which is that queue.
 * - "nothing": there's no queue, so no device is playing one.
 */
export function radioClaim(pq: Saved, ours: string, hasTracks: boolean) {
  if (!pq?.entry?.length) return "nothing";
  return savedElsewhere(pq, ours) || !hasTracks ? "adopt" : "save";
}

/** Whether another device started playing after the station here claimed the queue. */
export function takenFromRadio(pq: Saved, ours: string): boolean {
  return !!pq?.entry?.length && savedElsewhere(pq, ours);
}
