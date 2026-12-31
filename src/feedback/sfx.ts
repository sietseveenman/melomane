// Plays the voices (./voices.ts) through Web Audio. All synthesis runs on the
// browser's audio thread; the main thread only wires up a few nodes per click, so there is
// nothing to move to a worker (workers have no AudioContext anyway).
//
// Its own AudioContext, not the scope's (src/audio/analyser.ts): that one follows music
// playback. Created on the first gesture (browsers only let a context start from one), and
// suspended when idle or hidden so the audio hardware can sleep; the next click resumes it.

import { type Burst, BURSTS, HISS, NOISE_VARIANTS, type Rub, RUB_Q, type Voice } from "./voices";

/** Suspend the context after this long without a click. */
const IDLE_MS = 20_000;

let ctx: AudioContext | undefined;
/** Every click plays through this; its gain is the UI sounds level (./levels.ts). */
let master: GainNode | undefined;
let volume = 1;
let bursts: Record<Burst, AudioBuffer[]> | undefined;
let idle: ReturnType<typeof setTimeout> | undefined;
/** The rub playing now, if any, and the noise it loops. */
let rubbing: { src: AudioBufferSourceNode; filter: BiquadFilterNode; gain: GainNode } | undefined;
let rubNoise: AudioBuffer | undefined;

/** Decaying white-noise bursts of each kind, made once and reused by every click. */
function makeBursts(ac: AudioContext) {
  const make = ({ length, shape }: (typeof BURSTS)[Burst]) => {
    const len = Math.floor(ac.sampleRate * length);
    return Array.from({ length: NOISE_VARIANTS }, () => {
      const buf = ac.createBuffer(1, len, ac.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++)
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * shape));
      return buf;
    });
  };
  return { tick: make(BURSTS.tick), key: make(BURSTS.key) };
}

/** The running context, created and resumed as needed; undefined without Web Audio. */
function context() {
  if (typeof AudioContext === "undefined") return;
  if (!ctx) {
    try {
      ctx = new AudioContext({ latencyHint: "interactive" });
    } catch {
      return;
    }
    master = ctx.createGain();
    master.gain.value = volume;
    master.connect(ctx.destination);
    bursts = makeBursts(ctx);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) void ctx?.suspend().catch(() => {});
    });
  }
  // Suspended (idle, hidden, or created outside a gesture) or "interrupted" (iOS).
  if (ctx.state !== "running") void ctx.resume().catch(() => {});
  clearTimeout(idle);
  idle = setTimeout(() => void ctx?.suspend().catch(() => {}), IDLE_MS);
  return ctx;
}

/** Overall volume of every click, 0..2 or so. */
export function setVolume(v: number) {
  volume = v;
  if (master) master.gain.value = v;
}

/**
 * Creates or resumes the context. Call from a user gesture (pointerdown, keydown): Safari
 * only starts audio inside one, and a knob's clicks come from pointermove, which isn't.
 */
export function wake() {
  context();
}

export function play(v: Voice) {
  const ac = context();
  if (!ac || !master || !bursts) return;
  const t = ac.currentTime;

  const set = bursts[v.burst ?? "tick"];
  const src = ac.createBufferSource();
  src.buffer = set[v.noise] ?? set[0]!;
  const filter = ac.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = v.freq;
  filter.Q.value = v.q;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(v.gain, t);
  if (v.decay !== undefined) gain.gain.exponentialRampToValueAtTime(0.001, t + v.decay);
  src.connect(filter).connect(gain).connect(master);
  src.start(t);

  if (v.thud) {
    const { from, to, sweep, gain: level, decay } = v.thud;
    const osc = ac.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + sweep);
    const thud = ac.createGain();
    thud.gain.setValueAtTime(level, t);
    thud.gain.exponentialRampToValueAtTime(0.001, t + decay);
    osc.connect(thud).connect(master);
    osc.start(t);
    osc.stop(t + decay + 0.004);
  }
}

/** How quickly (s, time constant) a rub follows the hand, and dies away once it stops. */
const RUB_ATTACK = 0.012;
const RUB_RELEASE = 0.03;
/** A rub not renewed for this long (s) fades: longer than the gap between pointer moves. */
const RUB_HOLD = 0.05;

/** A second of noise whose level wavers, like a handle on a not quite smooth slot; it loops. */
function makeRubNoise(ac: AudioContext) {
  const buf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const data = buf.getChannelData(0);
  const grains = Array.from({ length: 70 }, () => 0.45 + Math.random() * 0.55);
  for (let i = 0; i < data.length; i++) {
    const at = (i / data.length) * grains.length;
    const a = grains[Math.floor(at)]!;
    const b = grains[(Math.floor(at) + 1) % grains.length]!;
    data[i] = (Math.random() * 2 - 1) * (a + (b - a) * (at % 1));
  }
  return buf;
}

/**
 * Starts the rub, or bends the one playing towards `v`. Call on every move; it fades and
 * stops by itself when the calls do, so a hand holding still is silent and nothing has to
 * say that the drag ended.
 */
export function rub(v: Rub) {
  const ac = context();
  if (!ac || !master) return;
  const t = ac.currentTime;

  if (!rubbing) {
    const src = ac.createBufferSource();
    src.buffer = rubNoise ??= makeRubNoise(ac);
    src.loop = true;
    const filter = ac.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = v.freq;
    filter.Q.value = RUB_Q;
    const gain = ac.createGain();
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(master);
    src.start(t, Math.random());
    src.onended = () => {
      gain.disconnect();
      if (rubbing?.src === src) rubbing = undefined;
    };
    rubbing = { src, filter, gain };
  }

  const { src, filter, gain } = rubbing;
  filter.frequency.setTargetAtTime(v.freq, t, RUB_ATTACK);
  gain.gain.cancelScheduledValues(t);
  gain.gain.setTargetAtTime(v.gain, t, RUB_ATTACK);
  gain.gain.setTargetAtTime(0, t + RUB_HOLD, RUB_RELEASE);
  // Each call moves the stop further out; ten time constants on, it's long silent.
  src.stop(t + RUB_HOLD + RUB_RELEASE * 10);
}

/** The hiss playing now, if any. */
let hissing: { sources: AudioScheduledSourceNode[]; gain: GainNode } | undefined;
/** How quickly (s, time constant) the hiss comes up, and clears once there's a signal. */
const HISS_ATTACK = 0.05;
const HISS_RELEASE = 0.09;

/** Sets how loud the radio hisses, 0..1; 0 stops it. */
export function hiss(level: number) {
  if (!level) {
    if (!hissing || !ctx) return;
    const { sources, gain } = hissing;
    hissing = undefined;
    gain.gain.cancelScheduledValues(ctx.currentTime);
    gain.gain.setTargetAtTime(0, ctx.currentTime, HISS_RELEASE);
    for (const s of sources) s.stop(ctx.currentTime + HISS_RELEASE * 8);
    return;
  }
  const ac = context();
  if (!ac || !master) return;
  if (!hissing) {
    const src = ac.createBufferSource();
    src.buffer = rubNoise ??= makeRubNoise(ac);
    src.loop = true;
    const filter = ac.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = HISS.freq;
    filter.Q.value = HISS.q;
    const drift = ac.createOscillator();
    drift.frequency.value = HISS.driftHz;
    const depth = ac.createGain();
    depth.gain.value = HISS.drift;
    drift.connect(depth).connect(filter.frequency);
    const gain = ac.createGain();
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(master);
    src.start(ac.currentTime, Math.random());
    drift.start();
    src.onended = () => gain.disconnect();
    hissing = { sources: [src, drift], gain };
  }
  hissing.gain.gain.setTargetAtTime(HISS.gain * level, ac.currentTime, HISS_ATTACK);
}
