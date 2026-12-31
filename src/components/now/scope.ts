// Drawing for the now-playing scope (Scope.vue): the spectrum mode of the telemetry panel,
// driven by the playing audio instead of sine waves.

export interface Signal {
  freq: Uint8Array;
  time: Uint8Array;
  sampleRate: number;
}

export interface Palette {
  a: string; // --phosphor
  b: string; // --phosphor-2
  ink: string;
  glow: number; // --crt-glow
  font: string;
}

export interface Levels {
  low: number; // 0..1, 20–250 Hz
  mid: number; // 250 Hz–2 kHz
  high: number; // 2–12 kHz
  /** RMS of the waveform in dBFS, -Infinity when silent. */
  db: number;
  /** Frequency of the loudest bin, 0 when silent. */
  peakHz: number;
}

const hzPerBin = (s: Signal) => s.sampleRate / 2 / s.freq.length;
const binOf = (s: Signal, hz: number) =>
  Math.min(s.freq.length - 1, Math.max(0, Math.round(hz / hzPerBin(s))));

function mean(s: Signal, fromHz: number, toHz: number) {
  const a = binOf(s, fromHz);
  const b = Math.max(a, binOf(s, toHz));
  let sum = 0;
  for (let i = a; i <= b; i++) sum += s.freq[i]!;
  return sum / ((b - a + 1) * 255);
}

export function levels(s: Signal): Levels {
  let sq = 0;
  for (const v of s.time) sq += ((v - 128) / 128) ** 2;
  const rms = Math.sqrt(sq / s.time.length);
  let peak = 0;
  let at = 0;
  for (let i = binOf(s, 30); i <= binOf(s, 16000); i++) {
    if (s.freq[i]! > peak) [peak, at] = [s.freq[i]!, i];
  }
  return {
    low: mean(s, 20, 250),
    mid: mean(s, 250, 2000),
    high: mean(s, 2000, 12000),
    db: rms > 0 ? 20 * Math.log10(rms) : -Infinity,
    peakHz: peak ? at * hzPerBin(s) : 0,
  };
}

/** `count` log-spaced bands between `lo` and `hi` Hz, each the loudest bin in it, 0..1. */
export function bands(s: Signal, count: number, lo = 40, hi = 16000): number[] {
  const out: number[] = [];
  const ratio = Math.log(hi / lo) / count;
  for (let k = 0; k < count; k++) {
    const a = binOf(s, lo * Math.exp(ratio * k));
    const b = Math.max(a, binOf(s, lo * Math.exp(ratio * (k + 1))) - 1);
    let m = 0;
    for (let i = a; i <= b; i++) m = Math.max(m, s.freq[i]!);
    out.push(m / 255);
  }
  return out;
}

/**
 * A stand-in signal where the audio can't be read (no captureStream, or a stream
 * without CORS): pink-ish noise floor with a kick at 120 bpm.
 */
export function simulate(s: Signal, t: number) {
  const kick = (1 - ((t * 2) % 1)) ** 3;
  const step = hzPerBin(s);
  for (let i = 0; i < s.freq.length; i++) {
    const hz = Math.max(20, i * step);
    const tilt = 1 - Math.log10(hz / 20) / 3; // 1 at 20 Hz, 0 at 20 kHz
    const wobble = 0.08 * Math.sin(t * 3.1 + i * 0.07) + 0.05 * Math.sin(t * 7.3 + i * 0.31);
    const v = 0.1 + 0.5 * tilt + kick * 0.3 * Math.max(0, 1 - hz / 250) + wobble;
    s.freq[i] = Math.max(0, Math.min(255, v * 255));
  }
  const n = s.time.length;
  for (let i = 0; i < n; i++) {
    const x = i / n;
    const v =
      0.32 * Math.sin(2 * Math.PI * x * 6 + t * 5) +
      0.12 * Math.sin(2 * Math.PI * x * 23 - t * 9) +
      kick * 0.25 * Math.sin(2 * Math.PI * x * 2.5);
    s.time[i] = 128 + Math.round(v * 127);
  }
}

/** Static, as between two stations: every band flickering on its own. */
export function noise(s: Signal, random: () => number = Math.random) {
  for (let i = 0; i < s.freq.length; i++) s.freq[i] = 25 + random() * 95;
  for (let i = 0; i < s.time.length; i++) s.time[i] = 128 + (random() - 0.5) * 70;
}

/** Fills the signal with silence. */
export function silence(s: Signal) {
  s.freq.fill(0);
  s.time.fill(128);
}

/** How the display draws the signal (a setting; clicking the display switches it). */
export const VISUALIZERS = ["bars", "wave"] as const;
export type Visualizer = (typeof VISUALIZERS)[number];
export const isVisualizer = (v: unknown): v is Visualizer => VISUALIZERS.includes(v as Visualizer);

/** State kept between frames. */
export interface Motion {
  /** The bars' falling peak caps. */
  caps: number[];
  /** The wave's earlier traces (-1..1), newest first, and the time (s) since the last. */
  trails: number[][];
  trailAge: number;
  /** The bass level lately, and how hard it's hitting above that, 0..1. */
  bass: number;
  punch: number;
}
export const motion = (): Motion => ({ caps: [], trails: [], trailAge: 0, bass: 0, punch: 0 });

export interface Frame {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  t: number;
  dt: number;
  signal: Signal;
  levels: Levels;
  palette: Palette;
  motion: Motion;
  style: Visualizer;
  /** Just the bars or the trace, edge to edge: for a strip too low for captions. */
  compact?: boolean;
}

export function draw(f: Frame) {
  f.ctx.clearRect(0, 0, f.w, f.h);
  if (f.style === "wave") wave(f);
  else spectrum(f);
}

// ---- helpers ----

function glow(f: Frame, color: string, blur = 8) {
  f.ctx.shadowColor = color;
  f.ctx.shadowBlur = blur * f.palette.glow;
}

/**
 * Draws the first of `texts` (longest first) that fits in `maxW`; when none does, the
 * last one cut short with an ellipsis. Keeps captions clear of what sits beside them.
 */
function label(
  f: Frame,
  texts: string | readonly string[],
  x: number,
  y: number,
  maxW = Infinity,
  color = f.palette.a,
) {
  const { ctx } = f;
  ctx.shadowBlur = 0;
  ctx.fillStyle = color;
  ctx.font = `700 10px ${f.palette.font}`;
  const list = typeof texts === "string" ? [texts] : texts;
  const fits = (s: string) => ctx.measureText(s).width <= maxW;
  let text = list.find(fits);
  if (text === undefined) {
    const last = list[list.length - 1]!;
    let n = last.length;
    while (n > 0 && !fits(`${last.slice(0, n)}…`)) n--;
    if (!n) return;
    text = `${last.slice(0, n).trimEnd()}…`;
  }
  ctx.fillText(text, x, y);
}

/** Room at the left and right of the screen. */
const pad = 18;

/** Low enough (the mini player's display) that every pixel of height counts. */
const isLow = (f: Frame) => !!f.compact && f.h < 60;

/** The top of the screen: a caption, and a VU matrix at the right. */
function header(f: Frame, caption: readonly string[]) {
  const { ctx, w, palette: p } = f;
  // Matrix: one column per band group, lit bottom-up like a VU meter.
  const cols = 10;
  const rows = 4;
  const matrixW = (cols - 1) * 11 + 6;
  label(f, caption, pad, 22, w - pad * 2 - matrixW - 12);
  const groups = bands(f.signal, cols);
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      const on = groups[c]! > (rows - r) / (rows + 1);
      ctx.shadowBlur = on ? 6 * p.glow : 0;
      ctx.shadowColor = p.b;
      ctx.fillStyle = on ? p.b : p.a;
      ctx.globalAlpha = on ? 1 : 0.22;
      ctx.beginPath();
      ctx.arc(w - pad - (cols - 1 - c) * 11 - 3, 12 + r * 9, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
}

// ---- log spectrum bars ----

const TICKS = [63, 250, 1000, 4000, 16000];

function spectrum(f: Frame) {
  const { ctx, w, h, dt, palette: p, motion: m } = f;
  if (!f.compact) {
    header(f, [
      "ARCHIVE_LOG // RAYS RANGE 40 HZ - 16 KHZ",
      "RAYS RANGE 40 HZ - 16 KHZ",
      "40 HZ - 16 KHZ",
    ]);
  }

  // Bars with falling peak caps.
  const count = w < 150 ? 12 : w < 420 ? 24 : 40;
  const vals = bands(f.signal, count);
  const low = isLow(f);
  const side = low ? 10 : pad;
  const top = low ? 9 : f.compact ? 14 : 54;
  const base = low ? h - 7 : f.compact ? h - 12 : h - 34;
  const span = base - top;
  const step = (w - side * 2) / count;
  const bw = Math.max(3, step * 0.6);
  if (m.caps.length !== count) m.caps = Array.from({ length: count }, () => 0);
  glow(f, p.a, 6);
  // One ramp up the scale, shared by all bars (and their caps): the hero at the foot
  // into the second accent at the top, so louder bars reach further into it.
  const ramp = ctx.createLinearGradient(0, base, 0, top);
  ramp.addColorStop(0, p.a);
  ramp.addColorStop(1, p.b);
  ctx.fillStyle = ramp;
  vals.forEach((v, i) => {
    const x = side + i * step;
    const bh = Math.max(2, v * span);
    ctx.fillRect(x, base - bh, bw, bh);
    m.caps[i] = Math.max(v, m.caps[i]! - dt * 0.35);
    ctx.fillRect(x, base - m.caps[i]! * span - 4, bw, 2);
  });

  ctx.shadowBlur = 0;
  if (f.compact) return;
  // Baseline with frequency ticks.
  ctx.strokeStyle = p.ink;
  ctx.globalAlpha = 0.4;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad, base + 6);
  ctx.lineTo(w - pad, base + 6);
  ctx.stroke();
  ctx.globalAlpha = 0.6;
  ctx.fillStyle = p.ink;
  ctx.font = `600 9px ${p.font}`;
  for (const hz of TICKS) {
    const x = pad + (Math.log(hz / 40) / Math.log(16000 / 40)) * (w - pad * 2);
    ctx.fillText(hz >= 1000 ? `${hz / 1000}K` : String(hz), Math.min(x, w - pad - 20), base + 20);
  }
  ctx.globalAlpha = 1;
}

// ---- oscilloscope trace ----

/** Earlier traces left glowing behind the current one, and the time (s) between them. */
const TRAILS = 3;
const TRAIL_EVERY = 0.035;

/** Follows the bass: jumps up when it hits harder than it has been, then falls back. */
function punch(f: Frame) {
  const { dt, levels: lv, motion: m } = f;
  if (!dt) return (m.punch = 0); // reduced motion
  m.bass += (lv.low - m.bass) * Math.min(1, dt * 2.5);
  return (m.punch = Math.max(m.punch - dt * 4, Math.min(1, Math.max(0, lv.low - m.bass) * 5)));
}

function wave(f: Frame) {
  const { ctx, w, h, dt, palette: p, signal, motion: m } = f;
  if (!f.compact) {
    header(f, ["SCOPE // WAVEFORM · TRIGGER RISING", "SCOPE // WAVEFORM", "SCOPE"]);
  }
  const t = signal.time;
  // Trigger on the first rising zero crossing, so a steady tone stands still.
  const span = Math.floor(t.length / 2);
  let start = 0;
  for (let i = 1; i < t.length - span; i++) {
    if (t[i - 1]! < 128 && t[i]! >= 128) {
      start = i;
      break;
    }
  }
  const low = isLow(f);
  const side = low ? 10 : pad;
  const top = low ? 2 : f.compact ? 6 : 48;
  const bottom = low ? 2 : f.compact ? 6 : 16;
  const mid = top + (h - top - bottom) / 2;
  const amp = (h - top - bottom - 8) / 2;

  // Overdriven, more so on a beat: quiet passages swing wide too, and tanh rounds off the
  // loud ones before they leave the screen.
  const hit = punch(f);
  const drive = 1.7 + 1.5 * hit;
  const trace = Array.from({ length: Math.ceil(span / 2) }, (_, k) =>
    Math.tanh(((t[start + k * 2]! - 128) / 128) * drive),
  );
  const path = (points: number[]) => {
    points.forEach((v, k) =>
      ctx.lineTo(side + (k / (points.length - 1)) * (w - side * 2), mid - v * amp),
    );
  };

  // Centre line.
  ctx.strokeStyle = p.ink;
  ctx.globalAlpha = 0.25;
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 5]);
  ctx.beginPath();
  ctx.moveTo(side, mid);
  ctx.lineTo(w - side, mid);
  ctx.stroke();
  ctx.setLineDash([]);

  // Afterglow: the area under the trace in the second accent, brighter on a beat.
  ctx.globalAlpha = 0.18 + 0.16 * hit;
  ctx.fillStyle = p.b;
  ctx.beginPath();
  ctx.moveTo(side, mid);
  path(trace);
  ctx.lineTo(w - side, mid);
  ctx.fill();

  // Persistence: the last few traces, fading with age.
  ctx.lineJoin = "round";
  ctx.strokeStyle = p.b;
  ctx.lineWidth = 1.5;
  m.trails.forEach((points, age) => {
    ctx.globalAlpha = 0.45 * (1 - age / TRAILS);
    ctx.beginPath();
    path(points);
    ctx.stroke();
  });
  m.trailAge += dt;
  if (!dt) m.trails = [];
  else if (m.trailAge >= TRAIL_EVERY) {
    m.trailAge = 0;
    m.trails = [trace, ...m.trails].slice(0, TRAILS);
  }

  // The trace.
  ctx.globalAlpha = 1;
  glow(f, p.a, 10 + 12 * hit);
  ctx.strokeStyle = p.a;
  ctx.lineWidth = 2 + 1.2 * hit;
  ctx.beginPath();
  path(trace);
  ctx.stroke();
  ctx.shadowBlur = 0;
}
