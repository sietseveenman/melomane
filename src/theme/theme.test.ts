import { describe, expect, it } from "vite-plus/test";
import { DEFAULTS, fromKnob, parseTheme, toKnob, type Theme } from "./theme";

const CUSTOM: Theme = {
  ...DEFAULTS,
  tone: "sage",
  accent: "olive",
  second: "teal",
  knob: "ivory",
  grain: 0.08,
  grainBlend: "overlay",
};

describe("parseTheme", () => {
  it("falls back to the defaults for missing or corrupt data", () => {
    expect(parseTheme(null)).toEqual(DEFAULTS);
    expect(parseTheme("{not json")).toEqual(DEFAULTS);
    expect(parseTheme("42")).toEqual(DEFAULTS);
  });
  it("keeps valid fields and drops invalid ones", () => {
    const t = parseTheme(
      JSON.stringify({ tone: "smoke", accent: "pink", relief: 0.3, grain: 9, variant: "b" }),
    );
    expect(t).toEqual({ ...DEFAULTS, tone: "smoke", relief: 0.3 });
  });
  it("gives themes stored before the second accent the default one", () => {
    expect(parseTheme(JSON.stringify({ ...CUSTOM, second: undefined }))).toEqual({
      ...CUSTOM,
      second: DEFAULTS.second,
    });
  });
  it("gives themes stored before the knob colour the charcoal pot", () => {
    expect(parseTheme(JSON.stringify({ ...CUSTOM, knob: undefined })).knob).toBe("charcoal");
    expect(parseTheme(JSON.stringify({ ...CUSTOM, knob: "gold" })).knob).toBe("charcoal");
  });
  it("round-trips a theme", () => {
    expect(parseTheme(JSON.stringify(CUSTOM))).toEqual(CUSTOM);
  });
});

describe("knobs", () => {
  it("map 0..1 onto the range, snapped to the step", () => {
    expect(fromKnob("relief", 0.5)).toBe(1);
    expect(fromKnob("grain", 0)).toBe(0);
    expect(fromKnob("radius", 1)).toBe(1.6);
  });
  it("invert", () => {
    expect(toKnob("relief", 1)).toBe(0.5);
    expect(fromKnob("grainSize", toKnob("grainSize", 0.8))).toBe(0.8);
  });
});
