import { describe, expect, it } from "vite-plus/test";
import {
  EQ_DEFAULT,
  EQ_PRESETS,
  eqPreset,
  FLAT,
  isFlat,
  isNeutral,
  parseEq,
  preamp,
  snapBalance,
  snapGain,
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
  it("is neutral only when flat, stereo and centred", () => {
    expect(isNeutral({ gains: FLAT, mono: false, balance: 0 })).toBe(true);
    expect(isNeutral({ gains: FLAT, mono: true, balance: 0 })).toBe(false);
    expect(isNeutral({ gains: FLAT, mono: false, balance: 0.05 })).toBe(false);
  });
  it("snaps the balance to 5% steps within -1..1", () => {
    expect(snapBalance(0.33)).toBe(0.35);
    expect(snapBalance(-3)).toBe(-1);
  });
});
