// Sound shaping on the playing <audio>: an 8-band equaliser, trim, mono and balance. Unlike the
// scope's tap (analyser.ts) this has to route the elements themselves (the playing one and
// the standby that preloads the next track, src/audio/player.ts) through Web Audio
// (createMediaElementSource), which can't be undone and ties playback to an AudioContext
// that mobile browsers may suspend in the background. So it routes lazily: only once
// something is in use (EQ on and off flat, trim, mono, or off-centre balance;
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

/** Trim, dB, runs from -TRIM_RANGE to +TRIM_RANGE. */
export const TRIM_RANGE = 6;

/** Trim snapped to half a dB, within the range. */
export function snapTrim(db: number) {
  return Math.round(Math.min(TRIM_RANGE, Math.max(-TRIM_RANGE, db)) * 2) / 2;
}

/**
 * The limiter that catches peaks once the trim raises the level: above -1 dBFS, hard. Off
 * (ratio 1) while the trim doesn't raise it, so it never touches the sound otherwise.
 */
export const LIMITER = { threshold: -1, ratio: 20 } as const;

/**
 * The gain, dB, a DynamicsCompressorNode adds after compressing: per the Web Audio spec
 * 0.6 × what its curve takes off a full-scale signal (knee 0). The chain takes it back off.
 */
export const makeupGain = (threshold: number, ratio: number) => -0.6 * threshold * (1 - 1 / ratio);

/**
 * What the chain applies: EQ gains (flat when the EQ is off), trim in dB, mono,
 * balance -1..1.
 */
export interface Sound {
  gains: Gains;
  trim: number;
  mono: boolean;
  balance: number;
}

/** Nothing to do: playback needn't be routed for this. */
export const isNeutral = (s: Sound) =>
  isFlat(s.gains) && s.trim === 0 && !s.mono && s.balance === 0;

/** Balance snapped to steps of 0.05, within -1 (left) .. 1 (right). */
export const snapBalance = (b: number) => Math.round(Math.min(1, Math.max(-1, b)) * 20) / 20;

/**
 * Left and right channel gains for a balance: as on a hi-fi amplifier, turning it towards
 * one side turns the other side down, to silent at the end, and leaves the near side as it
 * is. Each channel stays in its own ear (unlike a StereoPannerNode, which pans the far
 * channel across into the near one).
 */
export const balanceGains = (b: number): [left: number, right: number] => [
  Math.min(1, 1 - b),
  Math.min(1, 1 + b),
];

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
  // Mono: a node limited to one channel downmixes ((L + R) / 2), and a two-channel node
  // up-mixes that to both ears at the same level (a splitter alone would put it in the left).
  const mono = ctx.createGain();
  mono.channelCountMode = "explicit";
  mono.channelCount = 2;
  const stereo = ctx.createGain();
  stereo.channelCountMode = "explicit";
  stereo.channelCount = 2;
  // Balance: a gain per channel.
  const split = ctx.createChannelSplitter(2);
  const left = ctx.createGain();
  const right = ctx.createGain();
  const merge = ctx.createChannelMerger(2);
  split.connect(left, 0).connect(merge, 0, 0);
  split.connect(right, 1).connect(merge, 0, 1);
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = LIMITER.threshold;
  limiter.knee.value = 0;
  limiter.ratio.value = 1;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.25;
  const makeup = ctx.createGain();
  // Into the balance, and out of it.
  const chains: AudioNode[][] = [
    [pre, ...filters, mono, stereo, split],
    [merge, limiter, makeup, ctx.destination],
  ];
  for (const c of chains) c.slice(1).forEach((node, i) => c[i]!.connect(node));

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
    set({ gains, trim, mono: isMono, balance }) {
      const t = ctx.currentTime;
      filters.forEach((f, i) => f.gain.setTargetAtTime(gains[i] ?? 0, t, 0.02));
      pre.gain.setTargetAtTime(10 ** ((preamp(gains) + trim) / 20), t, 0.02);
      const ratio = trim > 0 ? LIMITER.ratio : 1;
      limiter.ratio.setTargetAtTime(ratio, t, 0.02);
      makeup.gain.setTargetAtTime(10 ** (-makeupGain(LIMITER.threshold, ratio) / 20), t, 0.02);
      mono.channelCount = isMono ? 1 : 2;
      const [l, r] = balanceGains(balance);
      left.gain.setTargetAtTime(l, t, 0.02);
      right.gain.setTargetAtTime(r, t, 0.02);
    },
  };
}
