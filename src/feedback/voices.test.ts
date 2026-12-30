import { describe, expect, it } from "vite-plus/test";
import {
  crossesDetent,
  DETENTS,
  detentVoice,
  endStopVoice,
  isKeyKind,
  KEY_PITCH,
  KEY_UP_LEVEL,
  keyUpVoice,
  keyVoice,
  NOISE_VARIANTS,
  reachesEnd,
  rubVoice,
  snapVoice,
  toggleVoice,
  type Voice,
} from "./voices";

/** A random source that always returns r. */
const fixed = (r: number) => () => r;

describe("crossesDetent", () => {
  it("is false within a detent", () => {
    expect(crossesDetent(0.5, 0.5 + 0.4 / DETENTS)).toBe(false);
  });
  it("is true passing into the next, either way", () => {
    expect(crossesDetent(0.5, 0.5 + 1 / DETENTS)).toBe(true);
    expect(crossesDetent(0.5, 0.5 - 1 / DETENTS)).toBe(true);
  });
  it("clicks on every wheel and arrow-key step (0.05)", () => {
    for (let v = 0; v <= 0.95; v += 0.05) expect(crossesDetent(v, v + 0.05)).toBe(true);
  });
});

describe("reachesEnd", () => {
  it("is true arriving at either end, even a rounding error short of it", () => {
    expect(reachesEnd(0.9, 1)).toBe(true);
    expect(reachesEnd(0.1, 0)).toBe(true);
    expect(reachesEnd(0.9, 1 - 1e-9)).toBe(true);
  });
  it("is false on the way, leaving an end, or settling against it", () => {
    expect(reachesEnd(0.5, 0.9)).toBe(false);
    expect(reachesEnd(1, 0.9)).toBe(false);
    expect(reachesEnd(1 - 1e-9, 1)).toBe(false);
  });
});

describe("variation", () => {
  const all = (r: number): Voice[] => [
    detentVoice(0.5, fixed(r)),
    toggleVoice(true, fixed(r)),
    snapVoice(1, fixed(r)),
    keyVoice("standard", fixed(r)),
  ];
  it("stays within a few percent of the recipe", () => {
    const [lo, mid, hi] = [all(0), all(0.5), all(0.999999)];
    for (let i = 0; i < mid.length; i++) {
      expect(lo[i]!.gain / mid[i]!.gain).toBeCloseTo(0.88);
    }
    // Clicks with their own pitch and envelope (the key's pitch varies a little more).
    for (let i = 0; i < 3; i++) {
      expect(lo[i]!.freq / mid[i]!.freq).toBeCloseTo(0.96);
      expect(hi[i]!.freq / mid[i]!.freq).toBeCloseTo(1.04);
      expect(hi[i]!.decay! / mid[i]!.decay!).toBeCloseTo(1.1);
    }
  });
  it("picks a valid noise burst", () => {
    for (const r of [0, 0.3, 0.999999]) {
      for (const v of all(r)) {
        expect(v.noise).toBeGreaterThanOrEqual(0);
        expect(v.noise).toBeLessThan(NOISE_VARIANTS);
      }
    }
  });
  it("differs from click to click by default", () => {
    const freqs = new Set(Array.from({ length: 20 }, () => detentVoice(0.5).freq));
    expect(freqs.size).toBeGreaterThan(1);
  });
});

describe("voices", () => {
  it("pitch a detent up along the knob's travel", () => {
    expect(detentVoice(1, fixed(0.5)).freq).toBeGreaterThan(detentVoice(0, fixed(0.5)).freq);
  });
  it("snap toggles like the MOD switch's outer stops, higher on than off", () => {
    expect(toggleVoice(true, fixed(0.5))).toEqual(snapVoice(1.2, fixed(0.5)));
    expect(toggleVoice(false, fixed(0.5))).toEqual(snapVoice(0.9, fixed(0.5)));
  });
  it("snap at the given pitch", () => {
    expect(snapVoice(1.1, fixed(0.5)).freq).toBeCloseTo(snapVoice(1, fixed(0.5)).freq * 1.1);
  });
  it("key: a thock, accent lower than standard, transport lower still", () => {
    const key = (k: keyof typeof KEY_PITCH) => keyVoice(k, fixed(0.5));
    const std = key("standard");
    expect(std.burst).toBe("key");
    expect(std.decay).toBeUndefined();
    expect(std.thud!.from).toBeGreaterThan(std.thud!.to);
    expect(key("accent").thud!.from).toBeLessThan(std.thud!.from);
    expect(key("transport").thud!.from).toBeLessThan(key("accent").thud!.from);
    expect(key("transport").freq / std.freq).toBeCloseTo(KEY_PITCH.transport);
  });
  it("key up: the press at 60%, a touch higher", () => {
    const down = keyVoice("standard", fixed(0.5));
    const up = keyUpVoice("standard", fixed(0.5));
    expect(up.gain).toBeCloseTo(down.gain * KEY_UP_LEVEL);
    expect(up.thud!.gain).toBeCloseTo(down.thud!.gain * KEY_UP_LEVEL);
    expect(up.freq).toBeGreaterThan(down.freq);
  });
  it("rub: silent at rest, louder and brighter with speed, up to a limit", () => {
    expect(rubVoice(0).gain).toBe(0);
    expect(rubVoice(1).gain).toBeGreaterThan(rubVoice(0.1).gain);
    expect(rubVoice(1).freq).toBeGreaterThan(rubVoice(0.1).freq);
    expect(rubVoice(100)).toEqual(rubVoice(10));
  });
  it("knock harder at a slider's end the faster it arrives, but always audibly", () => {
    const [slow, fast] = [endStopVoice(0.05, fixed(0.5)), endStopVoice(5, fixed(0.5))];
    expect(slow.gain).toBeGreaterThan(0);
    expect(fast.gain).toBeGreaterThan(slow.gain);
    expect(fast.thud!.gain).toBeGreaterThan(slow.thud!.gain);
  });
  it("key kinds come from data-sfx, nothing else", () => {
    for (const k of ["standard", "accent", "transport"]) expect(isKeyKind(k)).toBe(true);
    for (const v of ["off", undefined, "", "toString"]) expect(isKeyKind(v)).toBe(false);
  });
  it("decay before going silent, so clicks don't smear", () => {
    for (const v of [detentVoice(0.5), toggleVoice(true), snapVoice()]) {
      expect(v.decay).toBeLessThan(0.03);
    }
    expect(keyVoice().thud!.decay).toBeLessThan(0.1);
  });
});
