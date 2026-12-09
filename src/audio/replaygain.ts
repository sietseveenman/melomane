// ReplayGain (OpenSubsonic `replayGain` on a song): play tracks at an even loudness.
// "track" evens out every song; "album" keeps an album's own dynamics (a quiet intro
// stays quiet) and falls back to the track gain where the album's is missing.

import type { ReplayGain } from "@/api";

export const REPLAY_GAIN_MODES = ["off", "track", "album"] as const;
export type ReplayGainMode = (typeof REPLAY_GAIN_MODES)[number];

export const isReplayGainMode = (v: unknown): v is ReplayGainMode =>
  REPLAY_GAIN_MODES.includes(v as ReplayGainMode);

/**
 * Linear gain for a song: its gain in dB (plus the base gain), limited so its peak
 * doesn't clip. 1 when off or the song has no ReplayGain data.
 */
export function replayGain(rg: ReplayGain | undefined, mode: ReplayGainMode): number {
  if (mode === "off" || !rg) return 1;
  const album = mode === "album" && rg.albumGain !== undefined;
  const db = album ? rg.albumGain : rg.trackGain;
  if (db === undefined) return 1;
  const peak = album ? rg.albumPeak : rg.trackPeak;
  const linear = 10 ** ((db + (rg.baseGain ?? 0)) / 20);
  return peak && peak > 0 ? Math.min(linear, 1 / peak) : linear;
}
