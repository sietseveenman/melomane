import { describe, expect, it } from "vite-plus/test";
import {
  balanceGains,
  EQ_DEFAULT,
  EQ_PRESETS,
  eqPreset,
  FLAT,
  isFlat,
  isNeutral,
  makeupGain,
  parseEq,
  preamp,
  snapBalance,
  snapGain,
  snapTrim,
} from "./equaliser";

describe("parseEq", () => {
  it("falls back to off and flat for missing or corrupt data", () => {
    expect(parseEq(null)).toEqual(EQ_DEFAULT);
    expect(parseEq("{nope")).toEqual(EQ_DEFAULT);
    expect(parseEq("42")).toEqual(EQ_DEFAULT);
  });
  it("keeps valid gains, snapped and clamped", () => {
    expect(parseEq(JSON.stringify({ on: true, gains: [1.2, -30, 0, 3, 99, 0, 0, 0] }))).toEqual({
      on: true,
      gains: [1, -12, 0, 3, 12, 0, 0, 0],
    });
  });
  it("drops gains of the wrong shape", () => {
    expect(parseEq(JSON.stringify({ on: true, gains: [1, 2] }))).toEqual({ on: true, gains: FLAT });
    expect(parseEq(JSON.stringify({ on: "yes", gains: [1, 2, 3, 4, 5, 6, 7, "8"] }))).toEqual(
      EQ_DEFAULT,
    );
  });
});

describe("presets", () => {
  it("names gains that match a preset", () => {
    expect(eqPreset(FLAT)).toBe("Flat");
    expect(eqPreset([...EQ_PRESETS.Bass!])).toBe("Bass");
    expect(eqPreset([6, 5, 3, 1, 0, 0, 0, 0.5])).toBeUndefined();
  });
  it("knows flat", () => {
    expect(isFlat(FLAT)).toBe(true);
    expect(isFlat([0, 0, 0.5, 0, 0, 0, 0, 0])).toBe(false);
  });
});

describe("gains", () => {
  it("snap to half a dB within the range", () => {
    expect(snapGain(3.3)).toBe(3.5);
    expect(snapGain(-20)).toBe(-12);
  });
  it("cut the preamp by the largest boost", () => {
    expect(preamp([6, 3, -2, 0, 0])).toBe(-6);
    expect(preamp([-3, -1, 0, 0, 0]) + 0).toBe(0);
  });
});

describe("sound chain", () => {
  it("is neutral only when flat, untrimmed, stereo and centred", () => {
    const neutral = { gains: FLAT, trim: 0, mono: false, balance: 0 };
    expect(isNeutral(neutral)).toBe(true);
    expect(isNeutral({ ...neutral, trim: -0.5 })).toBe(false);
    expect(isNeutral({ ...neutral, mono: true })).toBe(false);
    expect(isNeutral({ ...neutral, balance: 0.05 })).toBe(false);
  });
  it("snaps the trim to half a dB within ±6 dB", () => {
    expect(snapTrim(2.2)).toBe(2);
    expect(snapTrim(9)).toBe(6);
    expect(snapTrim(-9)).toBe(-6);
  });
  it("knows the limiter's makeup gain: none when it doesn't compress", () => {
    expect(makeupGain(-1, 20)).toBeCloseTo(0.57);
    expect(makeupGain(-1, 1) + 0).toBe(0);
  });
  it("balances by turning the far side down, never the near side up", () => {
    expect(balanceGains(0)).toEqual([1, 1]);
    expect(balanceGains(-0.5)).toEqual([1, 0.5]);
    expect(balanceGains(0.25)).toEqual([0.75, 1]);
    expect(balanceGains(-1)).toEqual([1, 0]);
    expect(balanceGains(1)).toEqual([0, 1]);
  });
  it("snaps the balance to 5% steps within -1..1", () => {
    expect(snapBalance(0.33)).toBe(0.35);
    expect(snapBalance(-3)).toBe(-1);
  });
});
