import { describe, expect, it } from "vite-plus/test";
import {
  ACCENTS,
  BACKDROPS,
  CRT_SECONDS,
  CRTS,
  DEFAULTS,
  fromKnob,
  importTheme,
  KEYS,
  KNOB_CAPS,
  KNOBS,
  NEUTRALS,
  ORIGINAL,
  parseTheme,
  sameTheme,
  stopsOf,
  themeFileName,
  themeVars,
  toKnob,
  TONES,
  type Theme,
} from "./theme";

const CUSTOM: Theme = {
  ...DEFAULTS,
  tone: "sage",
  backdrop: "walnut",
  woodScale: 1.5,
  keys: "graphite",
  accent: "olive",
  second: "teal",
  crt: "green",
  crtSecond: "amber",
  knob: "ivory",
  knobCap: "teal",
  knobStyle: "fluted",
  grain: 0.08,
  grainBlend: "overlay",
  keyRelief: 0.6,
  keyRadius: 3,
  keyDish: 0.8,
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
    expect(t).toEqual({ ...ORIGINAL, tone: "smoke", relief: 0.3, keyRelief: 0.3 });
  });
  it("gives themes stored before the second accent the original one", () => {
    expect(parseTheme(JSON.stringify({ ...CUSTOM, second: undefined }))).toEqual({
      ...CUSTOM,
      second: ORIGINAL.second,
    });
  });
  it("gives themes stored before the knob colour the charcoal pot", () => {
    expect(parseTheme(JSON.stringify({ ...CUSTOM, knob: undefined })).knob).toBe("charcoal");
    expect(parseTheme(JSON.stringify({ ...CUSTOM, knob: "gold" })).knob).toBe("charcoal");
  });
  it("gives themes stored before the knob cap and style a matching cap on a smooth pot", () => {
    const t = parseTheme(JSON.stringify({ ...CUSTOM, knobCap: undefined, knobStyle: "square" }));
    expect(t).toEqual({ ...CUSTOM, knobCap: "match", knobStyle: "smooth" });
  });
  it("lets themes stored before the background and button colours follow the chassis", () => {
    const t = parseTheme(JSON.stringify({ ...CUSTOM, backdrop: undefined, keys: "gold" }));
    expect(t).toEqual({ ...CUSTOM, backdrop: "match", keys: "match" });
  });
  it("lets the displays of themes stored before their colours follow the accents", () => {
    const t = parseTheme(JSON.stringify({ ...CUSTOM, crt: undefined, crtSecond: "plaid" }));
    expect(t).toEqual({ ...CUSTOM, crt: "match", crtSecond: "match" });
  });
  it("lets a background that no longer exists follow the chassis", () => {
    expect(parseTheme(JSON.stringify({ ...CUSTOM, backdrop: "cobalt" })).backdrop).toBe("match");
  });
  it("gives a chassis tone that no longer exists the original one", () => {
    expect(parseTheme(JSON.stringify({ ...CUSTOM, tone: "bone" })).tone).toBe(ORIGINAL.tone);
  });
  it("gives themes without a valid wood scale the original size", () => {
    expect(parseTheme(JSON.stringify({ ...CUSTOM, woodScale: undefined })).woodScale).toBe(1);
    expect(parseTheme(JSON.stringify({ ...CUSTOM, woodScale: 9 })).woodScale).toBe(1);
  });
  it("gives the buttons of themes stored before their own relief and corners the chassis's", () => {
    const old = {
      ...CUSTOM,
      relief: 0.75,
      radius: 0.3,
      keyRelief: undefined,
      keyRadius: undefined,
      keyDish: undefined,
    };
    expect(parseTheme(JSON.stringify(old))).toMatchObject({
      keyRelief: 0.75,
      keyRadius: 0.4,
      keyDish: 0.4,
    });
    // Deeper than buttons go: their shadows were capped there.
    expect(parseTheme(JSON.stringify({ ...old, relief: 2 })).keyRelief).toBe(1.4);
  });
  it("gives the dishes of themes stored before their own corners the buttons'", () => {
    expect(parseTheme(JSON.stringify({ ...CUSTOM, keyDish: undefined })).keyDish).toBe(3);
  });
  it("round-trips a theme", () => {
    expect(parseTheme(JSON.stringify(CUSTOM))).toEqual(CUSTOM);
  });
});

describe("theme files", () => {
  it("bring back the theme that was downloaded", () => {
    expect(importTheme(JSON.stringify(CUSTOM))).toEqual(CUSTOM);
  });
  it("may lack fields added since", () => {
    expect(importTheme('{"tone":"sage","accent":"olive"}')).toEqual({
      ...ORIGINAL,
      tone: "sage",
      accent: "olive",
    });
  });
  it("are refused when they hold something else", () => {
    for (const json of ["", "{not json", "null", "42", "[]", '{"name":"melomane"}']) {
      expect(importTheme(json)).toBeUndefined();
    }
  });
  it("are named after the theme", () => {
    expect(themeFileName("Late night")).toBe("late-night.json");
    expect(themeFileName(" Été / 2026! ")).toBe("été-2026.json");
    expect(themeFileName("../..")).toBe("theme.json");
  });
});

describe("sameTheme", () => {
  it("compares every field", () => {
    expect(sameTheme(CUSTOM, { ...CUSTOM })).toBe(true);
    expect(sameTheme(CUSTOM, { ...CUSTOM, radius: 1.2 })).toBe(false);
  });
});

describe("themeVars", () => {
  it("lets the background and buttons override the chassis tone's", () => {
    const vars = themeVars({ ...DEFAULTS, tone: "slate", backdrop: "oak", keys: "ivory" });
    expect(vars["--chassis"]).toBe(TONES.slate["--chassis"]);
    expect(vars["--bg-canvas"]).toBe(BACKDROPS.oak["--bg-canvas"]);
    expect(vars["--key-base"]).toBe(KEYS.ivory["--key-base"]);
  });
  it("keeps the chassis tone's own when they match it", () => {
    const vars = themeVars({ ...ORIGINAL, tone: "slate" });
    expect(vars).toMatchObject(TONES.slate);
  });
  it("colours the displays apart from the accents, which they can follow", () => {
    expect(themeVars(ORIGINAL)).not.toHaveProperty("--phosphor");
    expect(themeVars(ORIGINAL)).not.toHaveProperty("--phosphor-2");
    const vars = themeVars({ ...ORIGINAL, crt: "green", crtSecond: "amber" });
    expect(vars).toMatchObject({ ...CRTS.green, ...CRT_SECONDS.amber });
    expect(vars["--hero"]).toBe(themeVars(ORIGINAL)["--hero"]);
  });
  it("sets the displays' primary and secondary colour independently", () => {
    expect(themeVars({ ...ORIGINAL, crt: "green" })).not.toHaveProperty("--phosphor-2");
    expect(themeVars({ ...ORIGINAL, crtSecond: "green" })).not.toHaveProperty("--phosphor");
  });
});

/** WCAG contrast ratio of two #rrggbb colours. */
function contrast(a: string, b: string) {
  const luminance = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!;
  };
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

describe("contrast", () => {
  it.each(Object.entries(BACKDROPS).filter(([name]) => name !== "match"))(
    "text is readable on the %s background",
    (_, vars) => {
      for (const ink of ["--canvas-ink", "--canvas-ink-2", "--canvas-muted"]) {
        expect(contrast(vars[ink]!, vars["--bg-canvas"]!)).toBeGreaterThanOrEqual(4.5);
      }
    },
  );
  it.each(NEUTRALS)("the %s accent is readable on, and as, keys, panels and displays", (name) => {
    const vars = ACCENTS[name];
    expect(contrast(vars["--hero-ink"]!, vars["--hero"]!)).toBeGreaterThanOrEqual(4.5);
    for (const tone of ["putty", "sage"] as const) {
      expect(contrast(vars["--hero-text"]!, TONES[tone]["--chassis"])).toBeGreaterThanOrEqual(4.5);
    }
    // The screen, then the readout cells under it.
    for (const bg of ["#161513", "#23221f"]) {
      expect(contrast(vars["--hero-lit"]!, bg)).toBeGreaterThanOrEqual(4.5);
    }
  });
  it.each(["copper", "brass", "silver"] as const)("text is readable on the %s chassis", (tone) => {
    for (const ink of ["--ink", "--ink-2", "--muted"] as const) {
      for (const ground of ["--chassis", "--bg-canvas"] as const) {
        expect(contrast(TONES[tone][ink], TONES[tone][ground])).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
  it.each(Object.entries(CRTS).filter(([name]) => name !== "match"))(
    "every secondary colour and the primary are readable on the %s display",
    (_, vars) => {
      // The screen itself, then the readout cells under it (.crt-cell).
      for (const bg of [vars["--crt-bg"]!, "#23221f"]) {
        expect(contrast(vars["--phosphor"]!, bg)).toBeGreaterThanOrEqual(4.5);
        for (const second of Object.values(CRT_SECONDS)) {
          const lit = second["--phosphor-2"]; // none on "match"
          if (lit) expect(contrast(lit, bg)).toBeGreaterThanOrEqual(4.5);
        }
      }
    },
  );
  it.each(Object.entries(KEYS).filter(([name]) => name !== "match"))(
    "legends are readable on %s buttons",
    (_, vars) => {
      for (const ink of ["--key-ink", "--key-label", "--key-on"]) {
        // The latched mark can be a mix with the hero accent: nothing to compute here.
        if (vars[ink]!.startsWith("#")) {
          expect(contrast(vars[ink]!, vars["--key-base"]!)).toBeGreaterThanOrEqual(3);
        }
      }
    },
  );
});

describe("knob caps", () => {
  const vars = (t: Partial<Theme>) => themeVars({ ...ORIGINAL, ...t });
  it("match the knob unless picked", () => {
    expect(vars({ knob: "ivory" })).toMatchObject(KNOBS.ivory);
  });
  it("change only the cap", () => {
    const v = vars({ knob: "ivory", knobCap: "teal" });
    expect(v).toMatchObject(KNOB_CAPS.teal);
    expect(v["--knob-skirt-base"]).toBe(KNOBS.ivory["--knob-skirt-base"]);
    expect(v["--knob-nub"]).toBe(KNOBS.ivory["--knob-nub"]);
  });
  it("can be charcoal on another colour", () => {
    expect(vars({ knob: "ivory", knobCap: "charcoal" })["--knob-cap-base"]).toBe("#2a2421");
  });
  it.each(Object.entries(KNOB_CAPS).filter(([name]) => name !== "match"))(
    "%s has a readable pointer",
    (_, v) => {
      expect(contrast(v["--knob-cap-nub"]!, v["--knob-cap-base"]!)).toBeGreaterThanOrEqual(3);
    },
  );
});

describe("knobs", () => {
  it("map 0..1 onto the range, snapped to the step", () => {
    expect(fromKnob("relief", 0.5)).toBe(1);
    expect(fromKnob("grain", 0)).toBe(0);
    expect(fromKnob("radius", 1)).toBe(1.6);
  });
  it.each(["relief", "radius", "keyRelief", "keyRadius", "keyDish"] as const)(
    "%s has the original value on a stop",
    (key) => {
      const last = stopsOf(key) - 1;
      const values = Array.from({ length: last + 1 }, (_, i) => fromKnob(key, i / last));
      expect(new Set(values).size).toBe(last + 1);
      expect(values).toContain(ORIGINAL[key]);
    },
  );
  it("invert", () => {
    expect(toKnob("relief", 1)).toBe(0.5);
    expect(fromKnob("grainSize", toKnob("grainSize", 0.8))).toBe(0.8);
  });
});
