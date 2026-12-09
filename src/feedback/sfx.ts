// Plays the voices (./voices.ts) through Web Audio. All synthesis runs on the
// browser's audio thread; the main thread only wires up a few nodes per click, so there is
// nothing to move to a worker (workers have no AudioContext anyway).
//
// Its own AudioContext, not the scope's (src/audio/analyser.ts): that one follows music
// playback. Created on the first gesture (browsers only let a context start from one), and
// suspended when idle or hidden so the audio hardware can sleep; the next click resumes it.

import { type Burst, BURSTS, NOISE_VARIANTS, type Voice } from "./voices";

/** Suspend the context after this long without a click. */
const IDLE_MS = 20_000;

let ctx: AudioContext | undefined;
/** Every click plays through this; its gain is the UI sounds level (./levels.ts). */
let master: GainNode | undefined;
let volume = 1;
let bursts: Record<Burst, AudioBuffer[]> | undefined;
let idle: ReturnType<typeof setTimeout> | undefined;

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
