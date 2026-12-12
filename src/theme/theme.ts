// User-facing theme: chassis tone, hero and secondary accent (also the CRT colours),
// film grain, relief and corners. Pure data + DOM application; the
// reactive, persisted copy lives in stores/theme.ts.

type Vars = Record<string, string>;

/** Chassis tones: CSS variables over the cream defaults in tactile.css. */
export const TONES = {
  cream: {},
  bone: {
    "--bg-canvas": "#e3e0d6",
    "--chassis": "#eeece5",
    "--chassis-hi": "#f6f4ee",
    "--chassis-lo": "#e2dfd6",
    "--well-a": "#e2dfd6",
    "--well-b": "#ebe9e2",
    "--groove": "#dddad1",
    "--tile-a": "#f5f3ed",
    "--tile-b": "#e8e6de",
    "--cap-a": "#faf9f5",
    "--cap-b": "#e4e2d9",
  },
  putty: {
    "--bg-canvas": "#cfc8b8",
    "--chassis": "#dbd4c4",
    "--chassis-hi": "#e4ddce",
    "--chassis-lo": "#cec6b5",
    "--well-a": "#cfc8b7",
    "--well-b": "#d9d2c3",
    "--groove": "#cac2b1",
    "--tile-a": "#e3dccd",
    "--tile-b": "#d5cebe",
    "--cap-a": "#e9e3d6",
    "--cap-b": "#d2cab9",
    "--sh-d": "rgba(150,140,118,0.55)",
    "--sh-id": "rgba(140,130,108,0.65)",
  },
  sage: {
    "--bg-canvas": "#cdd1c4",
    "--chassis": "#d9dccf",
    "--chassis-hi": "#e2e5d9",
    "--chassis-lo": "#ccd0c2",
    "--well-a": "#ccd0c2",
    "--well-b": "#d6d9cc",
    "--groove": "#c7cbbd",
    "--tile-a": "#e1e4d8",
    "--tile-b": "#d3d7c9",
    "--cap-a": "#e8ebe0",
    "--cap-b": "#cfd3c5",
    "--sh-d": "rgba(132,140,118,0.55)",
    "--sh-id": "rgba(124,132,110,0.65)",
  },
  smoke: {
    "--bg-canvas": "#262522",
    "--chassis": "#2f2e2b",
    "--chassis-hi": "#383733",
    "--chassis-lo": "#292825",
    "--well-a": "#232220",
    "--well-b": "#2b2a27",
    "--groove": "#22211e",
    "--tile-a": "#3a3935",
    "--tile-b": "#2e2d2a",
    "--cap-a": "#43423d",
    "--cap-b": "#2c2b28",
    "--sh-l": "rgba(255,255,255,0.07)",
    "--sh-d": "rgba(0,0,0,0.55)",
    "--sh-id": "rgba(0,0,0,0.6)",
    "--sh-il": "rgba(255,255,255,0.06)",
    "--edge": "rgba(255,255,255,0.07)",
    "--well-edge": "rgba(255,255,255,0.15)",
    "--switch-edge": "rgba(255,255,255,0.15)",
    "--rule": "rgba(255,255,255,0.08)",
    "--ink": "#ece8dc",
    "--ink-2": "#b3afa3",
    "--muted": "#8f8b80",
    "--charcoal": "#ece8dc",
    "--on-charcoal": "#262522",
    // The player bar's quality label: the hero's dark shade is too dim here.
    "--quality": "var(--muted)",
  },
} satisfies Record<string, Vars>;

/** Accent colours: base, highlight, shade, text on it and glow. Either can be the
 *  hero accent (keys, switches, LEDs) or the secondary accent (gradients'
 *  start, the favorite switch, cover placeholders). */
const PALETTE = {
  tangerine: {
    base: "#e85a2a",
    hi: "#f26b3d",
    dark: "#be3f14",
    ink: "#fffdf9",
    glow: "rgba(190,63,20,0.36)",
  },
  ochre: {
    base: "#eab32e",
    hi: "#f4c348",
    dark: "#c89214",
    ink: "#252422",
    glow: "rgba(182,132,18,0.32)",
  },
  olive: {
    base: "#7d8450",
    hi: "#949b62",
    dark: "#5f653a",
    ink: "#fffdf9",
    glow: "rgba(80,90,40,0.35)",
  },
  teal: {
    base: "#2f6f6a",
    hi: "#3f8780",
    dark: "#1f504c",
    ink: "#fffdf9",
    glow: "rgba(31,80,76,0.35)",
  },
  brick: {
    base: "#b33c2e",
    hi: "#c9503f",
    dark: "#8a2a1f",
    ink: "#fffdf9",
    glow: "rgba(138,42,31,0.35)",
  },
  cobalt: {
    base: "#2f5d9e",
    hi: "#4072b5",
    dark: "#1f4277",
    ink: "#fffdf9",
    glow: "rgba(31,66,119,0.35)",
  },
  plum: {
    base: "#7a3e6a",
    hi: "#914f80",
    dark: "#5a2c4e",
    ink: "#fffdf9",
    glow: "rgba(90,44,78,0.35)",
  },
  rose: {
    base: "#e07a7a",
    hi: "#ec9090",
    dark: "#bb5858",
    ink: "#252422",
    glow: "rgba(187,88,88,0.32)",
  },
};

export type Accent = keyof typeof PALETTE;

/** The palette as CSS variables: --{prefix}, --{prefix}-hi, -dark, -ink, -glow. */
function accentVars(prefix: string) {
  return Object.fromEntries(
    Object.entries(PALETTE).map(([name, c]) => [
      name,
      {
        [`--${prefix}`]: c.base,
        [`--${prefix}-hi`]: c.hi,
        [`--${prefix}-dark`]: c.dark,
        [`--${prefix}-ink`]: c.ink,
        [`--${prefix}-glow`]: c.glow,
      },
    ]),
  ) as Record<Accent, Vars>;
}

/** Hero accent. */
export const ACCENTS = accentVars("hero");
/** Secondary accent. */
export const SECONDS = accentVars("second");

/** Knob colourways: the molded pot's skirt, cap and pointer nub. Read by Knob.vue
 *  through --knob-* variables; charcoal is its built-in default. */
const POTS = {
  charcoal: {
    skirtTop: "#32353a",
    skirtBase: "#1f2125",
    skirtEdge: "#121316",
    skirtHi: "rgba(255,255,255,0.22)",
    skirtLo: "rgba(0,0,0,0.75)",
    capTop: "#3a3d42",
    capBase: "#202226",
    capHi: "rgba(255,255,255,0.28)",
    nub: "#adb0b6",
    nubHi: "rgba(255,255,255,0.85)",
  },
  ivory: {
    skirtTop: "#fbf9f3",
    skirtBase: "#e4dfd2",
    skirtEdge: "#c6c0b0",
    skirtHi: "rgba(255,255,255,0.95)",
    skirtLo: "rgba(90,80,60,0.35)",
    capTop: "#ffffff",
    capBase: "#e8e3d7",
    capHi: "rgba(255,255,255,1)",
    nub: "#2f2e2b",
    nubHi: "rgba(255,255,255,0.25)",
  },
  silver: {
    skirtTop: "#dfe1e4",
    skirtBase: "#a9adb3",
    skirtEdge: "#7b7f86",
    skirtHi: "rgba(255,255,255,0.85)",
    skirtLo: "rgba(0,0,0,0.4)",
    capTop: "#eceef0",
    capBase: "#b3b7bd",
    capHi: "rgba(255,255,255,0.9)",
    nub: "#2a2c30",
    nubHi: "rgba(255,255,255,0.2)",
  },
  tangerine: {
    skirtTop: "#f2703f",
    skirtBase: "#d24f20",
    skirtEdge: "#9e3410",
    skirtHi: "rgba(255,255,255,0.35)",
    skirtLo: "rgba(80,20,0,0.6)",
    capTop: "#f7814f",
    capBase: "#d65424",
    capHi: "rgba(255,255,255,0.4)",
    nub: "#fffdf9",
    nubHi: "rgba(255,255,255,0.9)",
  },
  ochre: {
    skirtTop: "#f6c95a",
    skirtBase: "#dba424",
    skirtEdge: "#a87a10",
    skirtHi: "rgba(255,255,255,0.5)",
    skirtLo: "rgba(90,60,0,0.5)",
    capTop: "#f9d36c",
    capBase: "#dfab2c",
    capHi: "rgba(255,255,255,0.55)",
    nub: "#252422",
    nubHi: "rgba(255,255,255,0.3)",
  },
  olive: {
    skirtTop: "#8e955e",
    skirtBase: "#6b7243",
    skirtEdge: "#474c2a",
    skirtHi: "rgba(255,255,255,0.3)",
    skirtLo: "rgba(30,35,10,0.6)",
    capTop: "#9aa168",
    capBase: "#6e7546",
    capHi: "rgba(255,255,255,0.35)",
    nub: "#f2efe6",
    nubHi: "rgba(255,255,255,0.9)",
  },
  teal: {
    skirtTop: "#3f8780",
    skirtBase: "#2a635e",
    skirtEdge: "#173f3b",
    skirtHi: "rgba(255,255,255,0.3)",
    skirtLo: "rgba(0,30,25,0.65)",
    capTop: "#4a938c",
    capBase: "#2d6863",
    capHi: "rgba(255,255,255,0.35)",
    nub: "#f2efe6",
    nubHi: "rgba(255,255,255,0.9)",
  },
  brick: {
    skirtTop: "#c9503f",
    skirtBase: "#a6362a",
    skirtEdge: "#74221a",
    skirtHi: "rgba(255,255,255,0.3)",
    skirtLo: "rgba(50,10,5,0.65)",
    capTop: "#d25b4a",
    capBase: "#aa3a2d",
    capHi: "rgba(255,255,255,0.35)",
    nub: "#fffdf9",
    nubHi: "rgba(255,255,255,0.9)",
  },
  cobalt: {
    skirtTop: "#4a78b8",
    skirtBase: "#2a5594",
    skirtEdge: "#183866",
    skirtHi: "rgba(255,255,255,0.3)",
    skirtLo: "rgba(0,10,40,0.65)",
    capTop: "#5383c4",
    capBase: "#2c5898",
    capHi: "rgba(255,255,255,0.35)",
    nub: "#f2efe6",
    nubHi: "rgba(255,255,255,0.9)",
  },
  plum: {
    skirtTop: "#914f80",
    skirtBase: "#6e3a61",
    skirtEdge: "#4a2541",
    skirtHi: "rgba(255,255,255,0.3)",
    skirtLo: "rgba(40,10,30,0.65)",
    capTop: "#9c5a8b",
    capBase: "#723d65",
    capHi: "rgba(255,255,255,0.35)",
    nub: "#f2efe6",
    nubHi: "rgba(255,255,255,0.9)",
  },
  rose: {
    skirtTop: "#f09a9a",
    skirtBase: "#d87070",
    skirtEdge: "#a84c4c",
    skirtHi: "rgba(255,255,255,0.45)",
    skirtLo: "rgba(90,30,30,0.5)",
    capTop: "#f4a8a8",
    capBase: "#dc7777",
    capHi: "rgba(255,255,255,0.5)",
    nub: "#252422",
    nubHi: "rgba(255,255,255,0.3)",
  },
  berry: {
    skirtTop: "#c4567a",
    skirtBase: "#9e3a5c",
    skirtEdge: "#6c2240",
    skirtHi: "rgba(255,255,255,0.3)",
    skirtLo: "rgba(50,5,25,0.65)",
    capTop: "#cd6185",
    capBase: "#a23e60",
    capHi: "rgba(255,255,255,0.35)",
    nub: "#fffdf9",
    nubHi: "rgba(255,255,255,0.9)",
  },
};

export type KnobFinish = keyof typeof POTS;

/** Knob colourways as CSS variables. Charcoal sets none: Knob.vue's fallbacks. */
export const KNOBS = Object.fromEntries(
  Object.entries(POTS).map(([name, c]) => [
    name,
    name === "charcoal"
      ? {}
      : {
          "--knob-skirt-top": c.skirtTop,
          "--knob-skirt-base": c.skirtBase,
          "--knob-skirt-edge": c.skirtEdge,
          "--knob-skirt-hi": c.skirtHi,
          "--knob-skirt-lo": c.skirtLo,
          "--knob-cap-top": c.capTop,
          "--knob-cap-base": c.capBase,
          "--knob-cap-hi": c.capHi,
          "--knob-nub": c.nub,
          "--knob-nub-hi": c.nubHi,
        },
  ]),
) as Record<KnobFinish, Vars>;

export const GRAIN_BLENDS = ["multiply", "overlay", "soft-light", "screen"] as const;

export type Tone = keyof typeof TONES;
export type GrainBlend = (typeof GRAIN_BLENDS)[number];

/** Display colours for the pickers. */
export const SWATCHES = {
  tone: { cream: "#e4e2da", bone: "#eeece5", putty: "#dbd4c4", sage: "#d9dccf", smoke: "#2f2e2b" },
  accent: Object.fromEntries(Object.entries(PALETTE).map(([k, c]) => [k, c.base])) as Record<
    Accent,
    string
  >,
  /** The skirt's lit gradient, so the chip reads as a little pot. */
  knob: Object.fromEntries(
    Object.entries(POTS).map(([k, c]) => [
      k,
      `radial-gradient(circle at 38% 30%, ${c.skirtTop}, ${c.skirtBase} 72%, ${c.skirtEdge})`,
    ]),
  ) as Record<KnobFinish, string>,
} satisfies {
  tone: Record<Tone, string>;
  accent: Record<Accent, string>;
  knob: Record<KnobFinish, string>;
};

export interface Theme {
  tone: Tone;
  accent: Accent;
  /** Secondary accent. */
  second: Accent;
  /** Knob colourway. */
  knob: KnobFinish;
  /** Film grain opacity. */
  grain: number;
  /** feTurbulence baseFrequency: lower is coarser. */
  grainSize: number;
  grainBlend: GrainBlend;
  /** Neumorphic depth multiplier. */
  relief: number;
  /** Corner radius multiplier. */
  radius: number;
}

export type NumberKey = "grain" | "grainSize" | "relief" | "radius";

export const DEFAULTS: Theme = {
  tone: "cream",
  accent: "tangerine",
  second: "ochre",
  knob: "charcoal",
  grain: 0.06,
  grainSize: 0.8,
  grainBlend: "multiply",
  relief: 1,
  radius: 1,
};

/** Knob ranges: [min, max, step]; knobs map 0..1 onto them. */
export const RANGES: Record<NumberKey, readonly [number, number, number]> = {
  relief: [0, 2, 0.01],
  radius: [0.3, 1.6, 0.01],
  grain: [0, 0.35, 0.01],
  grainSize: [0.25, 1.6, 0.01],
};

/** Knob position (0..1) for a theme value. */
export function toKnob(key: NumberKey, v: number) {
  const [min, max] = RANGES[key];
  return (v - min) / (max - min);
}
/** Theme value for a knob position, snapped to the key's step. */
export function fromKnob(key: NumberKey, k: number) {
  const [min, max, step] = RANGES[key];
  return +(Math.round((min + k * (max - min)) / step) * step).toFixed(2);
}

/** A theme from stored JSON: unknown or invalid fields fall back to the defaults. */
export function parseTheme(json: string | null): Theme {
  let raw: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(json ?? "{}");
    if (parsed && typeof parsed === "object") raw = parsed as Record<string, unknown>;
  } catch {
    // corrupt: defaults
  }
  const pick = <T extends string>(v: unknown, options: readonly T[], fallback: T) =>
    options.includes(v as T) ? (v as T) : fallback;
  const num = (key: NumberKey) => {
    const v = raw[key];
    const [min, max] = RANGES[key];
    return typeof v === "number" && v >= min && v <= max ? v : DEFAULTS[key];
  };
  return {
    tone: pick(raw.tone, Object.keys(TONES) as Tone[], DEFAULTS.tone),
    accent: pick(raw.accent, Object.keys(PALETTE) as Accent[], DEFAULTS.accent),
    second: pick(raw.second, Object.keys(PALETTE) as Accent[], DEFAULTS.second),
    knob: pick(raw.knob, Object.keys(POTS) as KnobFinish[], DEFAULTS.knob),
    grainBlend: pick(raw.grainBlend, GRAIN_BLENDS, DEFAULTS.grainBlend),
    grain: num("grain"),
    grainSize: num("grainSize"),
    relief: num("relief"),
    radius: num("radius"),
  };
}

function applyVars(root: HTMLElement, presets: Record<string, Vars>, name: string) {
  for (const k of new Set(Object.values(presets).flatMap(Object.keys))) {
    root.style.removeProperty(k);
  }
  for (const [k, v] of Object.entries(presets[name] ?? {})) root.style.setProperty(k, v);
}

/** Sets the theme's CSS variables on the root element. The grain texture (an SVG
 *  filter's baseFrequency) is bound in App.vue. */
export function applyTheme(t: Theme, root = document.documentElement) {
  applyVars(root, TONES, t.tone);
  applyVars(root, ACCENTS, t.accent);
  applyVars(root, SECONDS, t.second);
  applyVars(root, KNOBS, t.knob);
  root.style.setProperty("--grain-opacity", String(t.grain));
  root.style.setProperty("--grain-blend", t.grainBlend);
  root.style.setProperty("--relief", String(t.relief));
  root.style.setProperty("--r", String(t.radius));
  root.style.colorScheme = t.tone === "smoke" ? "dark" : "light";
  syncThemeColor(root);
}

/** Points the browser / installed-app chrome (status bar, Android's title bar) at the
 *  page canvas, so the bars around the app follow the chassis tone. */
function syncThemeColor(root: HTMLElement) {
  const color = getComputedStyle(root).getPropertyValue("--bg-canvas").trim();
  if (!color) return;
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement("meta");
    meta.name = "theme-color";
    document.head.append(meta);
  }
  meta.content = color;
}
