// Recipes for the controls' mechanical sounds. Knobs
// and switches: a short burst of decaying noise through a bandpass filter. Buttons
// ("thock"): a longer burst over a falling
// triangle-wave thud. Sliders: a continuous rub that follows the hand's speed, and a knock
// at either end. Pure data, so it's testable without Web Audio; src/feedback/sfx.ts
// plays them.

/** A knob's travel, 0..1, is cut into this many detents; crossing one clicks. */
export const DETENTS = 24;

/** Noise bursts to pick from, so repeated clicks don't sound identical. */
export const NOISE_VARIANTS = 4;

/** Noise bursts: length (s), and how fast they decay (e-folding time, share of length). */
export const BURSTS = {
  tick: { length: 0.012, shape: 0.25 },
  key: { length: 0.018, shape: 0.12 },
} as const;
export type Burst = keyof typeof BURSTS;

export interface Voice {
  /** Which burst (default tick), and which of its variants. */
  burst?: Burst;
  noise: number;
  /** Bandpass centre (Hz) and Q: the click's "material". */
  freq: number;
  q: number;
  /** Peak gain, and the time (s) to decay to silence; without, the burst's own decay. */
  gain: number;
  decay?: number;
  /** The low thud under a button's click: a triangle wave falling from `from` to `to` Hz
   *  in `sweep` s, at peak `gain`, silent after `decay` s. */
  thud?: { from: number; to: number; sweep: number; gain: number; decay: number };
}

type Random = () => number;

/** 1 ± amount, uniformly. */
const jitter = (random: Random, amount: number) => 1 + (random() * 2 - 1) * amount;

/** Slight per-click variation: pitch ±4%, level ±12%, length ±10%, one of the bursts. */
function vary(v: Omit<Voice, "noise">, random: Random): Voice {
  return {
    ...v,
    noise: Math.floor(random() * NOISE_VARIANTS) % NOISE_VARIANTS,
    freq: v.freq * jitter(random, 0.04),
    gain: v.gain * jitter(random, 0.12),
    decay: v.decay === undefined ? undefined : v.decay * jitter(random, 0.1),
  };
}

const detentOf = (v: number) => Math.round(v * DETENTS);

/** Whether moving a knob from `from` to `to` (0..1) passes into another detent. */
export const crossesDetent = (from: number, to: number) => detentOf(from) !== detentOf(to);

/** A knob detent at position v (0..1): higher up the travel, slightly higher pitched. */
export const detentVoice = (v: number, random: Random = Math.random) =>
  vary({ freq: 3200 * (0.85 + v * 0.35), q: 3.6, gain: 0.09, decay: 0.011 }, random);

/** A slide switch snapping into a stop; `pitch` around 1 tells the stops apart. */
export const snapVoice = (pitch = 1, random: Random = Math.random) =>
  vary({ freq: 2650 * pitch, q: 2.6, gain: 0.24, decay: 0.014 }, random);

/** A slider's handle rubbing along its slot: filtered noise for as long as it moves. */
export interface Rub {
  /** Bandpass centre (Hz): brighter the faster it moves. */
  freq: number;
  gain: number;
}

/**
 * The hiss of a radio between stations, for as long as it searches: wide-band noise whose
 * colour drifts. Quiet: about -43 dBFS at the mid sound level, well under any music.
 */
export const HISS = { freq: 2100, drift: 700, driftHz: 0.6, q: 0.5, gain: 0.02 } as const;

/** The rub's bandpass Q: wide, so it's a soft hiss without a pitch of its own. */
export const RUB_Q = 0.8;
/** The speed (px/ms) at which the rub is at its loudest and brightest. */
const RUB_FULL_SPEED = 2;
/** How loud sliders are, rub and knock together: barely there, under the music. */
const SLIDER_LEVEL = 0.07;
const RUB_GAIN = 0.05 * SLIDER_LEVEL;

/** 0..1 for a speed in px/ms; the root keeps slow, careful drags audible. */
const effort = (speed: number) => Math.sqrt(Math.min(1, Math.max(0, speed) / RUB_FULL_SPEED));

/** A slider's handle moving at `speed` px/ms. */
export const rubVoice = (speed: number): Rub => ({
  freq: 1100 + 1300 * effort(speed),
  gain: RUB_GAIN * effort(speed),
});

/** At an end, give or take: a pointer position can round to just short of 0 or 1. */
const atEnd = (v: number) => v < 0.001 || v > 0.999;

/** Whether moving a slider from `from` to `to` (0..1) brings it up against an end. */
export const reachesEnd = (from: number, to: number) => atEnd(to) && !atEnd(from);

/** A slider's handle knocking against the end of its slot, harder the faster it arrives. */
export function endStopVoice(speed: number, random: Random = Math.random): Voice {
  const force = (0.35 + 0.65 * effort(speed)) * SLIDER_LEVEL;
  const click = vary({ freq: 1250, q: 1.6, gain: 0.16 * force, decay: 0.012 }, random);
  return { ...click, thud: { from: 170, to: 80, sweep: 0.03, gain: 0.13 * force, decay: 0.036 } };
}

/**
 * A toggle switch flipping: the showcase's MOD slide switch (ko-mod-switch), which snaps at
 * 0.9 + stop × 0.15 over three stops; a toggle uses the outer two.
 */
export const toggleVoice = (on: boolean, random: Random = Math.random) =>
  snapVoice(on ? 1.2 : 0.9, random);

/** Kinds of button: accent keys sound a little lower, transport keys lower still. */
export const KEY_PITCH = { standard: 1, accent: 0.86, transport: 0.78 } as const;
export type KeyKind = keyof typeof KEY_PITCH;

export const isKeyKind = (v: unknown): v is KeyKind =>
  typeof v === "string" && Object.hasOwn(KEY_PITCH, v);

// Button loudness, before the UI sounds level (./levels.ts) scales everything. Only
// buttons use these; knobs and switches have their own gains above.
/** The sharp click on top (filtered noise). */
const KEY_CLICK_GAIN = 0.24;
/** The low thud underneath (falling triangle wave). */
const KEY_THUD_GAIN = 0.28;

/** A button pressed: a sharp click over a low thud ("thock"). */
export function keyVoice(kind: KeyKind = "standard", random: Random = Math.random): Voice {
  const pitch = KEY_PITCH[kind] * jitter(random, 0.025);
  const click = vary({ burst: "key", freq: 1450 * pitch, q: 1.8, gain: KEY_CLICK_GAIN }, random);
  const thud = { from: 215 * pitch, to: 62 * pitch, sweep: 0.048, decay: 0.052 };
  return { ...click, thud: { ...thud, gain: KEY_THUD_GAIN * jitter(random, 0.12) } };
}

/** How loud a key coming back up is, relative to it going down. */
export const KEY_UP_LEVEL = 0.4;
/** A key coming back up sits a little higher than it went down. */
const KEY_UP_PITCH = 1.08;

/** A button released (springing back up): the press, quieter and a touch higher. */
export function keyUpVoice(kind: KeyKind = "standard", random: Random = Math.random): Voice {
  const v = keyVoice(kind, random);
  return {
    ...v,
    freq: v.freq * KEY_UP_PITCH,
    gain: v.gain * KEY_UP_LEVEL,
    thud: v.thud && {
      ...v.thud,
      from: v.thud.from * KEY_UP_PITCH,
      to: v.thud.to * KEY_UP_PITCH,
      gain: v.thud.gain * KEY_UP_LEVEL,
    },
  };
}
