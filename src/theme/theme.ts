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
} satisfies {
  tone: Record<Tone, string>;
  accent: Record<Accent, string>;
};

export interface Theme {
  tone: Tone;
  accent: Accent;
  /** Secondary accent. */
  second: Accent;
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
