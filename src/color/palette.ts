// Jog-stage colors from an album cover: the two most prominent, clearly different hues,
// tuned to the stage's brightness so the cream meta card and the tick marks stay
// readable. Pure: takes RGBA pixels (e.g. canvas getImageData of a small cover).

export interface StagePalette {
  /** Top half of the stage, and its slightly darker end. */
  top: string;
  topEnd: string;
  /** Bottom half. */
  bottom: string;
  bottomEnd: string;
}

interface Hsl {
  h: number; // 0..360
  s: number; // 0..1
  l: number; // 0..1
}

function rgbToHsl(r: number, g: number, b: number): Hsl {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  if (h < 0) h += 360;
  return { h, s, l };
}

export function hslToHex({ h, s, l }: Hsl): string {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] =
    h < 60
      ? [c, x, 0]
      : h < 120
        ? [x, c, 0]
        : h < 180
          ? [0, c, x]
          : h < 240
            ? [0, x, c]
            : h < 300
              ? [x, 0, c]
              : [c, 0, x];
  const hex = (v: number) =>
    Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

const hueDistance = (a: number, b: number) => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};

/** Pixels below this saturation count as gray: they don't make a hue. */
const GRAY = 0.18;
const HUE_BINS = 24;
/** The second color must differ at least this much in hue from the first. */
const MIN_HUE_GAP = 35;

interface Bucket {
  count: number;
  /** Sums, for the average color (hue as a vector, so 350° and 10° average to 0°). */
  x: number;
  y: number;
  s: number;
  l: number;
}

function average(b: Bucket): Hsl {
  let h = (Math.atan2(b.y, b.x) * 180) / Math.PI;
  if (h < 0) h += 360;
  return { h, s: b.s / b.count, l: b.l / b.count };
}

/** Fit a color to the stage: lively but not neon, mid-bright. Grays stay gray. */
function forStage(c: Hsl, light: boolean): Hsl {
  const s = c.s < GRAY ? c.s : Math.min(0.85, Math.max(0.5, c.s));
  const l = light ? Math.min(0.62, Math.max(0.52, c.l)) : Math.min(0.54, Math.max(0.44, c.l));
  return { h: c.h, s, l };
}

const darker = (c: Hsl) => ({ ...c, l: Math.max(0, c.l - 0.05) });

/**
 * The stage palette for a cover, or undefined when the pixels say nothing (empty or
 * transparent). `rgba` is a flat RGBA array, as in ImageData.data.
 */
export function stagePalette(rgba: ArrayLike<number>): StagePalette | undefined {
  const bins: Bucket[] = Array.from({ length: HUE_BINS }, () => ({
    count: 0,
    x: 0,
    y: 0,
    s: 0,
    l: 0,
  }));
  const gray: Bucket = { count: 0, x: 0, y: 0, s: 0, l: 0 };
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    if (rgba[i + 3]! < 128) continue;
    const c = rgbToHsl(rgba[i]!, rgba[i + 1]!, rgba[i + 2]!);
    // Near-black and near-white say little about a cover's color.
    const muted = c.l < 0.1 || c.l > 0.94;
    const b = c.s < GRAY || muted ? gray : bins[Math.floor(c.h / (360 / HUE_BINS)) % HUE_BINS]!;
    b.count++;
    b.x += Math.cos((c.h * Math.PI) / 180);
    b.y += Math.sin((c.h * Math.PI) / 180);
    b.s += c.s;
    b.l += c.l;
  }
  const colored = bins.filter((b) => b.count > 0);
  const total = colored.reduce((n, b) => n + b.count, 0) + gray.count;
  if (!total) return undefined;

  // Vivid hues win over larger dull areas, but a sliver of color doesn't beat a gray
  // cover: a hue needs a few percent of the pixels to count.
  const score = (b: Bucket) => b.count * (0.35 + b.s / b.count);
  const candidates = colored
    .filter((b) => b.count >= total * 0.03)
    .map((b) => ({ c: average(b), score: score(b) }))
    .sort((a, b) => b.score - a.score);

  let first: Hsl;
  let second: Hsl;
  if (!candidates.length) {
    // A gray cover: a light and a darker gray. Nearly neutral: the "tint" of gray
    // pixels is mostly JPEG noise. Fixed lightness, so the split stays visible.
    const g = gray.count ? average(gray) : { h: 0, s: 0, l: 0.5 };
    const s = Math.min(g.s * 0.4, 0.05);
    const top = { h: g.h, s, l: 0.66 };
    const bottom = { h: g.h, s, l: 0.5 };
    return {
      top: hslToHex(top),
      topEnd: hslToHex(darker(top)),
      bottom: hslToHex(bottom),
      bottomEnd: hslToHex(darker(bottom)),
    };
  } else {
    first = candidates[0]!.c;
    const other = candidates.find((x) => hueDistance(x.c.h, first.h) >= MIN_HUE_GAP);
    // One hue only: pair it with a neighbor, like the stage's yellow and orange.
    second = other?.c ?? { ...first, h: (first.h + 330) % 360 };
  }
  // Lighter color on top, as with the default yellow over orange.
  const [a, b] = first.l >= second.l ? [first, second] : [second, first];
  const top = forStage(a, true);
  const bottom = forStage(b, false);
  return {
    top: hslToHex(top),
    topEnd: hslToHex(darker(top)),
    bottom: hslToHex(bottom),
    bottomEnd: hslToHex(darker(bottom)),
  };
}
