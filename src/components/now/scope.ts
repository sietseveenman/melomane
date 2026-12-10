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

/** Fills the signal with silence. */
export function silence(s: Signal) {
  s.freq.fill(0);
  s.time.fill(128);
}

/** How the display draws the signal (a setting, picked on the display). */
export const VISUALIZERS = ["bars", "wave", "meter"] as const;
export type Visualizer = (typeof VISUALIZERS)[number];
export const isVisualizer = (v: unknown): v is Visualizer => VISUALIZERS.includes(v as Visualizer);

/** State kept between frames: the bars' falling peak caps, the meter's needle. */
export interface Motion {
  caps: number[];
  /** Needle position, 0..1. */
  needle: number;
}
export const motion = (): Motion => ({ caps: [], needle: 0 });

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
}

export function draw(f: Frame) {
  f.ctx.clearRect(0, 0, f.w, f.h);
  if (f.style === "wave") wave(f);
  else if (f.style === "meter") meter(f);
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

// ---- log spectrum bars + VU matrix ----

const TICKS = [63, 250, 1000, 4000, 16000];

function spectrum(f: Frame) {
  const { ctx, w, h, dt, palette: p, motion: m } = f;
  const pad = 18;

  // Matrix: one column per band group, lit bottom-up like a VU meter.
  const cols = 10;
  const rows = 4;
  const matrixW = (cols - 1) * 11 + 6;
  label(
    f,
    ["ARCHIVE_LOG // RAYS RANGE 40 HZ - 16 KHZ", "RAYS RANGE 40 HZ - 16 KHZ", "40 HZ - 16 KHZ"],
    pad,
    22,
    w - pad * 2 - matrixW - 12,
  );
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

  // Bars with falling peak caps.
  const count = w < 420 ? 24 : 40;
  const vals = bands(f.signal, count);
  const top = 54;
  const base = h - 34;
  const span = base - top;
  const step = (w - pad * 2) / count;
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
    const x = pad + i * step;
    const bh = Math.max(2, v * span);
    ctx.fillRect(x, base - bh, bw, bh);
    m.caps[i] = Math.max(v, m.caps[i]! - dt * 0.35);
    ctx.fillRect(x, base - m.caps[i]! * span - 4, bw, 2);
  });

  // Baseline with frequency ticks.
  ctx.shadowBlur = 0;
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

function wave(f: Frame) {
  const { ctx, w, h, palette: p, signal } = f;
  const pad = 18;
  label(
    f,
    ["SCOPE // WAVEFORM · TRIGGER RISING", "SCOPE // WAVEFORM", "SCOPE"],
    pad,
    22,
    w - pad * 2,
  );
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
  const top = 40;
  const mid = top + (h - top - 16) / 2;
  const amp = (h - top - 24) / 2;
  const x = (i: number) => pad + (i / (span - 1)) * (w - pad * 2);
  const y = (i: number) => mid - ((t[start + i]! - 128) / 128) * amp;

  // Centre line.
  ctx.shadowBlur = 0;
  ctx.strokeStyle = p.ink;
  ctx.globalAlpha = 0.25;
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 5]);
  ctx.beginPath();
  ctx.moveTo(pad, mid);
  ctx.lineTo(w - pad, mid);
  ctx.stroke();
  ctx.setLineDash([]);

  // Afterglow: the area under the trace in the second accent.
  ctx.globalAlpha = 0.18;
  ctx.fillStyle = p.b;
  ctx.beginPath();
  ctx.moveTo(x(0), mid);
  for (let i = 0; i < span; i += 2) ctx.lineTo(x(i), y(i));
  ctx.lineTo(x(span - 1), mid);
  ctx.fill();

  // The trace.
  ctx.globalAlpha = 1;
  glow(f, p.a, 10);
  ctx.strokeStyle = p.a;
  ctx.lineWidth = 2;
  ctx.lineJoin = "round";
  ctx.beginPath();
  for (let i = 0; i < span; i += 2) {
    if (i === 0) ctx.moveTo(x(i), y(i));
    else ctx.lineTo(x(i), y(i));
  }
  ctx.stroke();
  ctx.shadowBlur = 0;
}

// ---- analog VU meter ----

/** VU marks: 0 VU is -18 dBFS RMS. */
const VU_MARKS = [-20, -10, -7, -5, -3, -1, 0, 1, 2, 3];
const VU_MIN = 10 ** (-20 / 20);
const VU_MAX = 10 ** (3 / 20);
/** Needle position (0..1) for a level in VU; scaled by amplitude, like the real thing. */
const vuPos = (vu: number) =>
  Math.min(1, Math.max(0, (10 ** (vu / 20) - VU_MIN) / (VU_MAX - VU_MIN)));
const SWEEP = (100 * Math.PI) / 180;

function meter(f: Frame) {
  const { ctx, w, h, dt, palette: p, motion: m, levels: lv } = f;
  const pad = 18;
  // Room up to the PEAK lamp's label on the right.
  label(f, ["VU // RMS · 0 VU = -18 DBFS", "VU // RMS", "VU"], pad, 22, w - pad * 2 - 52);

  const vu = lv.db > -100 ? lv.db + 18 : -40;
  // Ballistics: the needle takes about 300 ms to settle.
  m.needle += (vuPos(vu) - m.needle) * Math.min(1, dt * 9);

  const cx = w / 2;
  const cy = h - 18;
  const r = Math.max(40, Math.min(w * 0.42, h - 64));
  const angle = (pos: number) => -Math.PI / 2 - SWEEP / 2 + pos * SWEEP;
  const at = (a: number, rr: number) => [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr] as const;

  // Scale arc: ink up to 0 VU, the second accent above it.
  ctx.shadowBlur = 0;
  ctx.lineWidth = 2;
  const zero = angle(vuPos(0));
  ctx.strokeStyle = p.ink;
  ctx.globalAlpha = 0.5;
  ctx.beginPath();
  ctx.arc(cx, cy, r, angle(0), zero);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.lineWidth = 5;
  ctx.strokeStyle = p.b;
  glow(f, p.b, 6);
  ctx.beginPath();
  ctx.arc(cx, cy, r, zero, angle(1));
  ctx.stroke();

  // Ticks and numbers.
  ctx.shadowBlur = 0;
  ctx.lineWidth = 1.5;
  ctx.font = `600 9px ${p.font}`;
  ctx.textAlign = "center";
  for (const mark of VU_MARKS) {
    const a = angle(vuPos(mark));
    const [x1, y1] = at(a, r + 2);
    const [x2, y2] = at(a, r + 9);
    const hot = mark > 0;
    ctx.strokeStyle = hot ? p.b : p.ink;
    ctx.fillStyle = hot ? p.b : p.ink;
    ctx.globalAlpha = hot ? 1 : 0.6;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    const [tx, ty] = at(a, r + 18);
    ctx.fillText(mark > 0 ? `+${mark}` : String(mark), tx, ty + 3);
  }
  ctx.textAlign = "start";
  ctx.globalAlpha = 1;

  // Needle and pivot.
  const [nx, ny] = at(angle(m.needle), r - 4);
  glow(f, p.a, 10);
  ctx.strokeStyle = p.a;
  ctx.lineWidth = 2.5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(nx, ny);
  ctx.stroke();
  ctx.lineCap = "butt";
  ctx.fillStyle = p.a;
  ctx.beginPath();
  ctx.arc(cx, cy, 6, 0, Math.PI * 2);
  ctx.fill();

  // Peak lamp: lit above +2 VU.
  const peak = vu > 2;
  ctx.shadowBlur = peak ? 10 * p.glow : 0;
  ctx.shadowColor = p.b;
  ctx.fillStyle = p.b;
  ctx.globalAlpha = peak ? 1 : 0.22;
  ctx.beginPath();
  ctx.arc(w - pad - 4, 18, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  label(f, "PEAK", w - pad - 40, 22, Infinity, p.ink);
}
