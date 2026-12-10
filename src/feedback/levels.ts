// The UI sounds setting (Settings → Playback): off, or an overall volume that scales every
// click together (a master gain in ./sfx.ts). Each voice's own gain (./voices.ts) sets how
// loud it is next to the others; tune overall loudness here.

export const SOUND_LEVELS = { off: 0, low: 1, mid: 1.7, high: 3 } as const;

export type SoundLevel = keyof typeof SOUND_LEVELS;

/** In switch order, quiet to loud. */
export const SOUND_LEVEL_NAMES = Object.keys(SOUND_LEVELS) as SoundLevel[];

export const DEFAULT_SOUND_LEVEL: SoundLevel = "mid";

export const isSoundLevel = (v: unknown): v is SoundLevel =>
  typeof v === "string" && Object.hasOwn(SOUND_LEVELS, v);
