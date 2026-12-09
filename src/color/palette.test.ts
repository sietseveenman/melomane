import { describe, expect, it } from "vite-plus/test";
import { stagePalette } from "./palette";

/** A flat RGBA array of `n` pixels per color. */
function pixels(...parts: [rgb: [number, number, number], n: number][]): number[] {
  return parts.flatMap(([[r, g, b], n]) => Array.from({ length: n }, () => [r, g, b, 255]).flat());
}

const hue = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [
    number,
    number,
    number,
  ];
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (!d) return 0;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
};
const near = (a: number, b: number, tol = 20) => {
  const d = Math.abs(a - b) % 360;
  return Math.min(d, 360 - d) <= tol;
};

describe("stagePalette", () => {
  it("takes the cover's two main hues", () => {
    const p = stagePalette(pixels([[200, 30, 30], 60], [[30, 60, 200], 40]))!;
    const hues = [hue(p.top), hue(p.bottom)];
    expect(hues.some((h) => near(h, 0))).toBe(true);
    expect(hues.some((h) => near(h, 225))).toBe(true);
  });

  it("pairs a single hue with a neighbor", () => {
    const p = stagePalette(pixels([[40, 160, 60], 100]))!;
    expect(near(hue(p.top), 128) || near(hue(p.bottom), 128)).toBe(true);
    expect(p.top).not.toBe(p.bottom);
  });

  it("prefers a vivid hue over a big dull area, but ignores slivers", () => {
    const vivid = stagePalette(pixels([[90, 80, 70], 70], [[230, 200, 20], 30]))!;
    expect([hue(vivid.top), hue(vivid.bottom)].some((h) => near(h, 52))).toBe(true);
    // 1% red on a gray cover: still a gray stage.
    const sliver = stagePalette(pixels([[120, 120, 120], 99], [[230, 20, 20], 1]))!;
    for (const c of [sliver.top, sliver.bottom]) {
      const [r, g, b] = [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16));
      expect(Math.max(r!, g!, b!) - Math.min(r!, g!, b!)).toBeLessThan(40);
    }
  });

  it("keeps gray covers gray", () => {
    const p = stagePalette(pixels([[128, 128, 128], 50], [[30, 30, 30], 50]))!;
    for (const c of [p.top, p.bottom]) {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
      expect(Math.max(r!, g!, b!) - Math.min(r!, g!, b!)).toBeLessThan(40);
    }
  });

  it("keeps the stage mid-bright, lighter on top", () => {
    const p = stagePalette(pixels([[10, 10, 60], 50], [[250, 240, 200], 50], [[255, 120, 0], 50]))!;
    const light = (hex: string) => {
      const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
      return (Math.max(...v) + Math.min(...v)) / 2 / 255;
    };
    for (const c of [p.top, p.bottom]) expect(light(c)).toBeGreaterThan(0.4);
    expect(light(p.top)).toBeGreaterThanOrEqual(light(p.bottom));
  });

  it("says nothing for empty or transparent pixels", () => {
    expect(stagePalette([])).toBeUndefined();
    expect(stagePalette([255, 0, 0, 0])).toBeUndefined();
  });
});
