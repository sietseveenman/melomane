// Sound shaping on the playing <audio>: an 8-band equaliser, mono and balance. Unlike the
// scope's tap (analyser.ts) this has to route the elements themselves (the playing one and
// the standby that preloads the next track, src/audio/player.ts) through Web Audio
// (createMediaElementSource), which can't be undone and ties playback to an AudioContext
// that mobile browsers may suspend in the background. So it routes lazily: only once
// something is in use (EQ on and off flat, mono, or off-centre balance;
// src/stores/player.ts); set back afterwards it stays routed, neutral, until reload.

/** Band centres, Hz, about 1.25 octaves apart: a low shelf, six peaks, a high shelf. */
export const EQ_BANDS = [40, 100, 250, 600, 1400, 3200, 7500, 16000] as const;
/** Each band's gain runs from -EQ_RANGE to +EQ_RANGE dB. */
export const EQ_RANGE = 12;

export type Gains = readonly number[];

export const FLAT: Gains = EQ_BANDS.map(() => 0);

export const EQ_PRESETS: Record<string, Gains> = {
  Flat: FLAT,
  Bass: [6, 5, 3, 1, 0, 0, 0, 0],
  Vocal: [-2, -2, -1, 2, 3, 3, 1, 0],
  Treble: [0, 0, 0, 0, 1, 3, 5, 6],
  Loudness: [5, 4, 1, -1, -1, 1, 3, 4],
};

/** The preset these gains match exactly, if any. */
export function eqPreset(gains: Gains) {
  return Object.entries(EQ_PRESETS).find(([, p]) => p.every((g, i) => g === gains[i]))?.[0];
}

export const isFlat = (gains: Gains) => gains.every((g) => g === 0);

/** Gain in dB snapped to half a dB, within the range. */
export function snapGain(db: number) {
  return Math.round(Math.min(EQ_RANGE, Math.max(-EQ_RANGE, db)) * 2) / 2;
}

/** Cut in front of the filters, dB, so a boost can't clip: the largest boost. */
export const preamp = (gains: Gains) => -Math.max(0, ...gains);

export interface EqSetting {
  on: boolean;
  gains: Gains;
}

export const EQ_DEFAULT: EqSetting = { on: false, gains: FLAT };

/** The setting from stored JSON: anything invalid falls back to off and flat. */
export function parseEq(json: string | null): EqSetting {
  try {
    const raw: unknown = JSON.parse(json ?? "null");
    if (!raw || typeof raw !== "object") return EQ_DEFAULT;
    const { on, gains } = raw as Record<string, unknown>;
    const ok =
      Array.isArray(gains) &&
      gains.length === EQ_BANDS.length &&
      gains.every((g) => typeof g === "number" && Number.isFinite(g));
    return { on: on === true, gains: ok ? gains.map(snapGain) : FLAT };
  } catch {
    return EQ_DEFAULT;
  }
}

/** What the chain applies: EQ gains (flat when the EQ is off), mono, balance -1..1. */
export interface Sound {
  gains: Gains;
  mono: boolean;
  balance: number;
}

/** Nothing to do: playback needn't be routed for this. */
export const isNeutral = (s: Sound) => isFlat(s.gains) && !s.mono && s.balance === 0;

/** Balance snapped to steps of 0.05, within -1 (left) .. 1 (right). */
export const snapBalance = (b: number) => Math.round(Math.min(1, Math.max(-1, b)) * 20) / 20;

export interface SoundChain {
  set(sound: Sound): void;
}

/**
 * Routes the elements through one chain; only one plays at a time. Undefined where Web
 * Audio is missing.
 */
export function routeSound(elements: readonly HTMLMediaElement[]): SoundChain | undefined {
  if (typeof AudioContext === "undefined") return;
  const ctx = new AudioContext();
  const pre = ctx.createGain();
  for (const el of elements) ctx.createMediaElementSource(el).connect(pre);
  const filters = EQ_BANDS.map((hz, i) => {
    const f = ctx.createBiquadFilter();
    f.type = i === 0 ? "lowshelf" : i === EQ_BANDS.length - 1 ? "highshelf" : "peaking";
    f.frequency.value = hz;
    f.Q.value = 1.1; // about 1.25 octaves wide, like the spacing
    return f;
  });
  // Mono: a node limited to one channel downmixes, and the panner spreads it back.
  const mono = ctx.createGain();
  mono.channelCountMode = "explicit";
  mono.channelCount = 2;
  const pan = ctx.createStereoPanner();
  const chain: AudioNode[] = [pre, ...filters, mono, pan, ctx.destination];
  chain.slice(1).forEach((node, i) => chain[i]!.connect(node));

  // The routed elements are silent while the context isn't running: created outside a
  // gesture it starts suspended, and phones suspend it in the background. Resume on play
  // and on any gesture.
  const resume = () => {
    if (ctx.state !== "running") void ctx.resume().catch(() => {});
  };
  for (const el of elements) el.addEventListener("play", resume);
  for (const type of ["pointerdown", "keydown"]) {
    document.addEventListener(type, resume, { capture: true, passive: true });
  }
  resume();

  return {
    set({ gains, mono: isMono, balance }) {
      const t = ctx.currentTime;
      filters.forEach((f, i) => f.gain.setTargetAtTime(gains[i] ?? 0, t, 0.02));
      pre.gain.setTargetAtTime(10 ** (preamp(gains) / 20), t, 0.02);
      mono.channelCount = isMono ? 1 : 2;
      pan.pan.setTargetAtTime(balance, t, 0.02);
    },
  };
}
