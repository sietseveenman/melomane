// User-facing theme: chassis tone, background, button colour, hero and secondary accent,
// CRT displays (the accents unless picked), knobs, film grain, relief and corners. Pure data +
// DOM application; the reactive, persisted copy lives in stores/theme.ts.

// Wood scans by Poly Haven (polyhaven.com, CC0), toned: oak_veneer_02, cherry_veneer,
// teak_veneer, walnut_veneer_02 and smoke_speckled_veneer.
import oak from "@/assets/wood-oak.webp";
import oakChip from "@/assets/chip-oak.webp";
import cherry from "@/assets/wood-cherry.webp";
import cherryChip from "@/assets/chip-cherry.webp";
import teak from "@/assets/wood-teak.webp";
import teakChip from "@/assets/chip-teak.webp";
import walnut from "@/assets/wood-walnut.webp";
import walnutChip from "@/assets/chip-walnut.webp";
import ebony from "@/assets/wood-ebony.webp";
import ebonyChip from "@/assets/chip-ebony.webp";

type Vars = Record<string, string>;

/** Chassis tones: CSS variables over the cream defaults in tactile.css. */
export const TONES = {
  cream: {},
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
    "--sh-id": "rgba(0,0,0,0.6)",
    "--sh-il": "rgba(255,255,255,0.06)",
    "--edge": "rgba(255,255,255,0.07)",
    "--recess": "rgba(0,0,0,0.7)",
    // Lighter than the panel here, to stand out from it.
    "--fader": "#5b5048",
    "--fader-hi": "#8a7c70",
    "--fader-lo": "#2c2621",
    "--fader-cast": "rgba(0,0,0,0.42)",
    "--slot-off": "#45433d",
    "--slot-on": "#0d0b09",
    "--slot-shade": "rgba(0,0,0,0.6)",
    "--slope-dark": "#1a1917",
    "--slope-light": "#4b4943",
    "--plate-hi": "#5c5a54",
    "--plate-lo": "#171614",
    "--plate-line": "rgba(0,0,0,0.7)",
    "--plate-cast": "rgba(0,0,0,0.5)",
    "--sheen": "rgba(255,255,255,0.05)",
    "--engrave": "0 1px 0 rgba(0,0,0,0.6)",
    "--rule": "rgba(255,255,255,0.08)",
    "--ink": "#ece8dc",
    "--ink-2": "#b3afa3",
    "--muted": "#8f8b80",
    "--charcoal": "#ece8dc",
    "--on-charcoal": "#262522",
    // The player bar's quality label: the hero's dark shade is too dim here.
    "--quality": "var(--muted)",
    "--hot": "color-mix(in srgb, var(--hero-lit-hi) 80%, #fff)",
    // Dark keycaps: dimmer light, deeper shadows.
    "--key-on": "color-mix(in srgb, var(--hero-lit-hi) 65%, var(--ink))",
    "--key-glint": "rgba(255,255,255,0.2)",
    "--key-edge": "rgba(0,0,0,0.55)",
    "--key-line": "rgba(0,0,0,0.35)",
    "--key-cast": "rgba(0,0,0,0.6)",
    "--bed": "#080807",
    "--bed-dark": "rgba(0,0,0,0.6)",
    "--bed-light": "rgba(255,255,255,0.16)",
  },
  // Satin copper: dark engraving on the metal, with off-white keys.
  copper: {
    "--bg-canvas": "#b97f60",
    "--chassis": "#c68c6c",
    "--chassis-hi": "#d79f80",
    "--chassis-lo": "#b57b5c",
    "--well-a": "#b0775a",
    "--well-b": "#bf8566",
    "--groove": "#ab7254",
    "--tile-a": "#d29a7b",
    "--tile-b": "#bd8263",
    "--cap-a": "#deaa8d",
    "--cap-b": "#b97e5f",
    "--sh-id": "rgba(92,46,24,0.6)",
    "--sh-il": "rgba(255,226,206,0.42)",
    "--edge": "rgba(255,226,206,0.38)",
    "--recess": "rgba(72,32,14,0.55)",
    "--slot-off": "#94593c",
    "--slot-on": "#2a140b",
    "--slot-shade": "rgba(60,26,10,0.5)",
    "--slope-dark": "#85492d",
    "--slope-light": "#edc3a9",
    "--plate-hi": "#f3cdb5",
    "--plate-lo": "#7c452b",
    "--plate-far": "#a96d4e",
    "--plate-line": "rgba(66,28,12,0.6)",
    "--plate-cast": "rgba(56,24,10,0.4)",
    "--sheen": "rgba(255,232,214,0.32)",
    "--desk-hi": "#c98f70",
    "--desk-lo": "#a56b4d",
    "--engrave": "0 1px 0 rgba(255,226,206,0.4)",
    "--rule": "rgba(58,24,10,0.2)",
    "--ink": "#23110a",
    "--ink-2": "#321a0f",
    "--muted": "#381d11",
    "--charcoal": "#23110a",
    "--quality": "var(--muted)",
    "--hot": "color-mix(in srgb, var(--hero-text) 45%, #1c0a04)",
    // The keys stay light here.
    "--key-hi": "#f6f0e6",
    "--key-base": "#ebe4d8",
    "--key-shade": "#d8cfc0",
    "--key-dish-a": "#e2dacd",
    "--key-dish-b": "#f4eee4",
    "--key-ink": "#2b211c",
    "--key-label": "#63544b",
    "--key-on": "color-mix(in srgb, var(--hero-text) 80%, #252422)",
    "--bed-dark": "rgba(66,28,12,0.7)",
    "--bed-light": "rgba(255,224,202,0.6)",
  },
  // Satin brass, engraved and keyed like the copper.
  brass: {
    "--bg-canvas": "#b59a57",
    "--chassis": "#c3a864",
    "--chassis-hi": "#d5bc7c",
    "--chassis-lo": "#b19653",
    "--well-a": "#ac9150",
    "--well-b": "#bba05d",
    "--groove": "#a68b4b",
    "--tile-a": "#cfb574",
    "--tile-b": "#ba9f5b",
    "--cap-a": "#dcc58a",
    "--cap-b": "#b59a56",
    "--sh-id": "rgba(84,62,18,0.6)",
    "--sh-il": "rgba(255,243,206,0.42)",
    "--edge": "rgba(255,243,206,0.38)",
    "--recess": "rgba(64,45,10,0.55)",
    "--slot-off": "#8c7236",
    "--slot-on": "#241a08",
    "--slot-shade": "rgba(52,36,8,0.5)",
    "--slope-dark": "#7a6229",
    "--slope-light": "#ecdba9",
    "--plate-hi": "#f2e4b9",
    "--plate-lo": "#725a26",
    "--plate-far": "#a38847",
    "--plate-line": "rgba(58,42,12,0.6)",
    "--plate-cast": "rgba(48,35,10,0.4)",
    "--sheen": "rgba(255,247,218,0.32)",
    "--desk-hi": "#c5ab68",
    "--desk-lo": "#a08645",
    "--engrave": "0 1px 0 rgba(255,243,206,0.4)",
    "--rule": "rgba(50,36,8,0.2)",
    "--ink": "#1f1708",
    "--ink-2": "#30240e",
    "--muted": "#372a11",
    "--charcoal": "#1f1708",
    "--quality": "var(--muted)",
    "--hot": "color-mix(in srgb, var(--hero-text) 45%, #171004)",
    // The keys stay light here.
    "--key-hi": "#f5f1e5",
    "--key-base": "#eae5d6",
    "--key-shade": "#d6d0bd",
    "--key-dish-a": "#e1dbca",
    "--key-dish-b": "#f3efe2",
    "--key-ink": "#29241a",
    "--key-label": "#5f5745",
    "--key-on": "color-mix(in srgb, var(--hero-text) 80%, #252422)",
    "--bed-dark": "rgba(58,42,12,0.7)",
    "--bed-light": "rgba(255,242,204,0.6)",
  },
  // Satin silver, engraved and keyed like the copper.
  silver: {
    "--bg-canvas": "#a9adb2",
    "--chassis": "#b8bcc1",
    "--chassis-hi": "#cbced2",
    "--chassis-lo": "#a6aab0",
    "--well-a": "#a1a5ab",
    "--well-b": "#b0b4b9",
    "--groove": "#9b9fa5",
    "--tile-a": "#c5c8cd",
    "--tile-b": "#aeb2b7",
    "--cap-a": "#d3d6d9",
    "--cap-b": "#a9adb3",
    "--sh-id": "rgba(62,68,76,0.55)",
    "--sh-il": "rgba(255,255,255,0.5)",
    "--edge": "rgba(255,255,255,0.45)",
    "--recess": "rgba(38,43,50,0.5)",
    "--slot-off": "#80858c",
    "--slot-on": "#15181b",
    "--slot-shade": "rgba(28,32,38,0.5)",
    "--slope-dark": "#6e737a",
    "--slope-light": "#e6e8eb",
    "--plate-hi": "#f1f3f5",
    "--plate-lo": "#646970",
    "--plate-far": "#979ca2",
    "--plate-line": "rgba(40,45,52,0.6)",
    "--plate-cast": "rgba(32,36,42,0.38)",
    "--sheen": "rgba(255,255,255,0.38)",
    "--desk-hi": "#b8bcc0",
    "--desk-lo": "#969ba1",
    "--engrave": "0 1px 0 rgba(255,255,255,0.45)",
    "--rule": "rgba(28,32,38,0.18)",
    "--ink": "#16181b",
    "--ink-2": "#2a2d32",
    "--muted": "#33373c",
    "--charcoal": "#16181b",
    "--quality": "var(--muted)",
    "--hot": "color-mix(in srgb, var(--hero-text) 55%, #101215)",
    // The keys stay light here.
    "--key-hi": "#f4f4f2",
    "--key-base": "#e9e9e6",
    "--key-shade": "#d3d4d3",
    "--key-dish-a": "#dfdfdd",
    "--key-dish-b": "#f2f2f0",
    "--key-ink": "#242629",
    "--key-label": "#565a5f",
    "--key-on": "color-mix(in srgb, var(--hero-text) 80%, #252422)",
    "--bed-dark": "rgba(40,45,52,0.7)",
    "--bed-light": "rgba(255,255,255,0.65)",
  },
  // Dark anodised aluminium, with off-white keys.
  slate: {
    "--bg-canvas": "#4c5255",
    "--chassis": "#4c5256",
    "--chassis-hi": "#5b6165",
    "--chassis-lo": "#42484b",
    "--well-a": "#3b4043",
    "--well-b": "#454b4e",
    "--groove": "#3a3f42",
    "--tile-a": "#596063",
    "--tile-b": "#484e51",
    "--cap-a": "#646b6f",
    "--cap-b": "#464c4f",
    "--sh-id": "rgba(18,20,22,0.55)",
    "--sh-il": "rgba(255,255,255,0.08)",
    "--edge": "rgba(255,255,255,0.14)",
    "--recess": "rgba(14,16,18,0.6)",
    "--fader": "#303234",
    "--fader-hi": "#686d70",
    "--fader-lo": "#141516",
    "--fader-cast": "rgba(12,14,16,0.4)",
    "--slot-off": "#33383b",
    "--slot-on": "#0b0c0d",
    "--slot-shade": "rgba(8,10,12,0.6)",
    "--slope-dark": "#24292b",
    "--slope-light": "#80888c",
    "--plate-hi": "#8d9498",
    "--plate-lo": "#23282a",
    "--plate-line": "rgba(18,20,22,0.75)",
    "--plate-cast": "rgba(8,10,12,0.42)",
    "--sheen": "rgba(255,255,255,0.07)",
    "--desk-hi": "#5f6569",
    "--desk-lo": "#3e4346",
    "--engrave": "0 1px 0 rgba(0,0,0,0.5)",
    "--rule": "rgba(255,255,255,0.12)",
    "--ink": "#f2f3f1",
    "--ink-2": "#d7dadb",
    "--muted": "#c5cacc",
    "--charcoal": "#f2f3f1",
    "--on-charcoal": "#2b2f31",
    "--quality": "var(--muted)",
    "--hot": "color-mix(in srgb, var(--hero-lit-hi) 55%, #fff)",
    // The keys stay light here.
    "--key-hi": "#f2f0ea",
    "--key-base": "#e6e4dd",
    "--key-shade": "#d3d1c8",
    "--key-dish-a": "#dddbd3",
    "--key-dish-b": "#f0eee8",
    "--key-ink": "#2b2a28",
    "--key-label": "#5d5b55",
    "--key-on": "color-mix(in srgb, var(--hero-text) 80%, #252422)",
    "--bed": "#070709",
    "--bed-dark": "rgba(12,14,15,0.9)",
    "--bed-light": "rgba(215,222,226,0.42)",
  },
} satisfies Record<string, Vars>;

interface AccentColor {
  base: string;
  hi: string;
  dark: string;
  /** Text on it. */
  ink: string;
  glow: string;
  /** As text on a light surface, where `dark` is too light for it. */
  text?: string;
  /** As light (LEDs, displays, slider fills) and text on a dark surface, where `base` and `hi`
   *  are too dark for it. */
  lit?: string;
  litHi?: string;
}

/** Accents without a hue. They can match the panels, so marks on those lean on the ink. */
const NEUTRAL = {
  ivory: {
    base: "#ebe8df",
    hi: "#f7f5ee",
    dark: "#d3d0c5",
    ink: "#252422",
    glow: "rgba(120,114,96,0.3)",
    text: "#5d5a50",
  },
  sand: {
    base: "#d1c2a3",
    hi: "#e0d3b8",
    dark: "#b3a382",
    ink: "#252422",
    glow: "rgba(130,112,74,0.32)",
    text: "#66552f",
  },
  silver: {
    base: "#c6c9cd",
    hi: "#dcdee1",
    dark: "#a3a7ad",
    ink: "#25272a",
    glow: "rgba(92,98,108,0.32)",
    text: "#50565e",
  },
  graphite: {
    base: "#3b3a36",
    hi: "#4d4b47",
    dark: "#292825",
    ink: "#f2efe6",
    glow: "rgba(30,29,26,0.35)",
    lit: "#b9b6ac",
    litHi: "#cfccc2",
  },
  onyx: {
    base: "#1a1a1b",
    hi: "#2b2b2d",
    dark: "#0d0d0e",
    ink: "#f2efe6",
    glow: "rgba(0,0,0,0.4)",
    lit: "#9a9b9e",
    litHi: "#b4b5b8",
  },
} satisfies Record<string, AccentColor>;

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
  ...NEUTRAL,
} satisfies Record<string, AccentColor>;

export type Accent = keyof typeof PALETTE;
/** The accents without a hue, in a row of their own in the pickers. */
export const NEUTRALS = Object.keys(NEUTRAL) as Accent[];

/** The palette as CSS variables: --{prefix}, --{prefix}-hi, -dark, -ink, -glow, and the accent
 *  as text on light surfaces (-text), as light (-lit, -lit-hi) and as a mark on a panel (-mark). */
function accentVars(prefix: string) {
  return Object.fromEntries(
    Object.entries<AccentColor>(PALETTE).map(([name, c]) => [
      name,
      {
        [`--${prefix}`]: c.base,
        [`--${prefix}-hi`]: c.hi,
        [`--${prefix}-dark`]: c.dark,
        [`--${prefix}-ink`]: c.ink,
        [`--${prefix}-glow`]: c.glow,
        [`--${prefix}-text`]: c.text ?? c.dark,
        [`--${prefix}-lit`]: c.lit ?? c.base,
        [`--${prefix}-lit-hi`]: c.litHi ?? c.hi,
        [`--${prefix}-mark`]:
          name in NEUTRAL ? `color-mix(in srgb, ${c.base} 25%, var(--ink))` : c.base,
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
  onyx: {
    skirtTop: "#252527",
    skirtBase: "#121213",
    skirtEdge: "#050506",
    skirtHi: "rgba(255,255,255,0.2)",
    skirtLo: "rgba(0,0,0,0.85)",
    capTop: "#2b2b2d",
    capBase: "#151516",
    capHi: "rgba(255,255,255,0.3)",
    nub: "#f2efe6",
    nubHi: "rgba(255,255,255,0.9)",
  },
  charcoal: {
    skirtTop: "#3b3532",
    skirtBase: "#26211e",
    skirtEdge: "#14100e",
    skirtHi: "rgba(255,236,216,0.24)",
    skirtLo: "rgba(0,0,0,0.75)",
    capTop: "#423b37",
    capBase: "#2a2421",
    capHi: "rgba(255,236,216,0.34)",
    nub: "#b8afa4",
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
type Pot = (typeof POTS)[KnobFinish];

/** The cap's part of a colourway. The nub is there too, for styles whose pointer sits on
 *  the cap instead of the skirt. */
const capVars = (c: Pot): Vars => ({
  "--knob-cap-top": c.capTop,
  "--knob-cap-base": c.capBase,
  "--knob-cap-hi": c.capHi,
  "--knob-cap-lo": c.skirtLo,
  "--knob-cap-nub": c.nub,
});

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
          "--knob-nub": c.nub,
          "--knob-nub-hi": c.nubHi,
          ...capVars(c),
        },
  ]),
) as Record<KnobFinish, Vars>;

interface Desk {
  base: string;
  hi: string;
  lo: string;
  /** Picks the ink for text printed right on it (section titles, counts); panels and
   *  cards keep the chassis tone's own ink. */
  dark: boolean;
  /** Woods: a seamless scan, and a small piece of it for the picker, so opening Settings
   *  doesn't load every scan. `base` is its average colour, shown until it's there. */
  wood?: { scan: string; chip: string };
}

/** Backgrounds: the desk behind the panels. Neutrals from white to black, then woods. */
const DESKS = {
  white: { base: "#f1f0ec", hi: "#faf9f7", lo: "#dfddd7", dark: false },
  cream: { base: "#dad7ce", hi: "#e4e2da", lo: "#c5c1b6", dark: false },
  putty: { base: "#cfc8b8", hi: "#dbd4c4", lo: "#bab29f", dark: false },
  stone: { base: "#b9b8b4", hi: "#c7c6c2", lo: "#a3a29d", dark: false },
  slate: { base: "#4c5255", hi: "#5f6569", lo: "#3e4346", dark: true },
  smoke: { base: "#262522", hi: "#33322e", lo: "#1b1a18", dark: true },
  black: { base: "#0f0f0e", hi: "#1a1a18", lo: "#080807", dark: true },
  oak: {
    base: "#d3b07c",
    hi: "#dfc08f",
    lo: "#bd9862",
    dark: false,
    wood: { scan: oak, chip: oakChip },
  },
  cherry: {
    base: "#783b24",
    hi: "#8a4a31",
    lo: "#5e2b18",
    dark: true,
    wood: { scan: cherry, chip: cherryChip },
  },
  teak: {
    base: "#6a4125",
    hi: "#7a4e2f",
    lo: "#53311a",
    dark: true,
    wood: { scan: teak, chip: teakChip },
  },
  walnut: {
    base: "#4e3a2d",
    hi: "#5f493a",
    lo: "#3c2b20",
    dark: true,
    wood: { scan: walnut, chip: walnutChip },
  },
  ebony: {
    base: "#2a2420",
    hi: "#362e2a",
    lo: "#1c1715",
    dark: true,
    wood: { scan: ebony, chip: ebonyChip },
  },
} satisfies Record<string, Desk>;

/** Follow the chassis tone: sets no variables of its own. */
const MATCH = "match";

export type KnobCap = typeof MATCH | KnobFinish;

/** Cap colours, over the knob colour's own cap. Unlike in KNOBS, charcoal is spelled out:
 *  it has to cover another colour. */
export const KNOB_CAPS = {
  [MATCH]: {},
  ...Object.fromEntries(Object.entries(POTS).map(([name, c]) => [name, capVars(c)])),
} as Record<KnobCap, Vars>;

/** Knob shapes, styled in Knob.vue by the root's `data-knob`. */
export const KNOB_STYLES = ["smooth", "fluted", "knurled", "spun", "bar"] as const;
export type KnobStyle = (typeof KNOB_STYLES)[number];

export type Backdrop = typeof MATCH | keyof typeof DESKS;

/** The backgrounds with a wood scan, which `woodScale` sizes. */
export const WOODS = Object.entries<Desk>(DESKS)
  .filter(([, c]) => c.wood)
  .map(([name]) => name as Backdrop);

/** Text and key rims on a light and a dark background. */
export const DESK_INK = {
  light: {
    "--canvas-ink": "#252422",
    "--canvas-ink-2": "#3b3933",
    "--canvas-muted": "#45433c",
    "--canvas-hot": "color-mix(in srgb, var(--hero-text) 65%, #252422)",
    "--canvas-engrave": "0 1px 0 rgba(255,255,255,0.35)",
    "--canvas-bed-dark": "rgba(70,66,54,0.55)",
    "--canvas-bed-light": "rgba(255,255,255,0.6)",
  },
  dark: {
    "--canvas-ink": "#f5f2e8",
    "--canvas-ink-2": "#dcd8cc",
    "--canvas-muted": "#cbc7ba",
    "--canvas-hot": "color-mix(in srgb, var(--hero-lit-hi) 45%, #fff)",
    "--canvas-engrave": "0 1px 0 rgba(0,0,0,0.5)",
    "--canvas-bed-dark": "rgba(0,0,0,0.6)",
    "--canvas-bed-light": "rgba(255,255,255,0.22)",
  },
} satisfies Record<string, Vars>;

/** Backgrounds as CSS variables, over the chassis tone's own canvas. */
export const BACKDROPS = {
  [MATCH]: {},
  ...Object.fromEntries(
    Object.entries<Desk>(DESKS).map(([name, c]) => [
      name,
      {
        "--bg-canvas": c.base,
        "--desk-hi": c.hi,
        "--desk-lo": c.lo,
        ...(c.wood && {
          "--desk-wood": `url("${c.wood.scan}")`,
          "--desk-tooth": "none",
          "--desk-light":
            "radial-gradient(130% 100% at 30% 12%, rgba(255,240,215,0.05), transparent 48%, rgba(0,0,0,0.22))",
        }),
        ...DESK_INK[c.dark ? "dark" : "light"],
      },
    ]),
  ),
} as Record<Backdrop, Vars>;

/** Button colours: lit edge, body, far edge, legend, small legend and the mark on a
 *  latched key, which has to differ from the legend on an unlatched one. */
const CAPS = {
  ivory: {
    ...PALETTE.ivory,
    label: "#5d5b55",
    on: "color-mix(in srgb, var(--hero-text) 80%, #252422)",
  },
  sand: {
    ...PALETTE.sand,
    label: "#4d4638",
    on: "color-mix(in srgb, var(--hero-text) 70%, #252422)",
  },
  silver: {
    ...PALETTE.silver,
    label: "#474a4f",
    on: "color-mix(in srgb, var(--hero-text) 70%, #252422)",
  },
  graphite: {
    ...PALETTE.graphite,
    label: "#c3bfb3",
    on: "color-mix(in srgb, var(--hero-lit-hi) 65%, #f2efe6)",
  },
  tangerine: { ...PALETTE.tangerine, label: PALETTE.tangerine.ink, on: "#3a1204" },
  ochre: { ...PALETTE.ochre, label: PALETTE.ochre.ink, on: "#8f2410" },
  olive: { ...PALETTE.olive, label: PALETTE.olive.ink, on: "#1f2208" },
  teal: { ...PALETTE.teal, label: PALETTE.teal.ink, on: "#ffd76a" },
  brick: { ...PALETTE.brick, label: PALETTE.brick.ink, on: "#ffd76a" },
  cobalt: { ...PALETTE.cobalt, label: PALETTE.cobalt.ink, on: "#ffd76a" },
  plum: { ...PALETTE.plum, label: PALETTE.plum.ink, on: "#ffd76a" },
};

export type KeyColor = typeof MATCH | keyof typeof CAPS;

/** Button colours as CSS variables. .hero and .second keys (tactile.css) keep their accent. */
export const KEYS = {
  [MATCH]: {},
  ...Object.fromEntries(
    Object.entries(CAPS).map(([name, c]) => [
      name,
      {
        "--key-hi": c.hi,
        "--key-base": c.base,
        "--key-shade": c.dark,
        "--key-dish-a": `color-mix(in srgb, ${c.base} 72%, ${c.dark})`,
        "--key-dish-b": c.hi,
        "--key-ink": c.ink,
        "--key-label": c.label,
        "--key-on": c.on,
        "--key-glint": `color-mix(in srgb, ${c.hi} 45%, rgba(255,255,255,0.8))`,
        "--key-edge": `color-mix(in srgb, ${c.dark} 45%, rgba(0,0,0,0.7))`,
        "--key-line": `color-mix(in srgb, ${c.dark} 60%, transparent)`,
        "--key-cast": `color-mix(in srgb, ${c.dark} 35%, rgba(0,0,0,0.65))`,
      },
    ]),
  ),
} as Record<KeyColor, Vars>;

/** CRT display colours: the lit phosphor and the unlit glass, a dark tint of it. Any can be
 *  the primary (traces, captions, the foot of the bars) or the secondary (peaks, some
 *  readouts, the top of the bars); the glass goes with the primary. */
const PHOSPHORS = {
  green: { lit: "#4ade6a", glass: "#0c140e" },
  amber: { lit: "#ffb000", glass: "#17110a" },
  red: { lit: "#ff5a4a", glass: "#170d0c" },
  violet: { lit: "#b58cff", glass: "#120e18" },
  blue: { lit: "#6ea0ff", glass: "#0c1018" },
  cyan: { lit: "#5cd6e8", glass: "#0b1416" },
  white: { lit: "#e4eaec", glass: "#121416" },
};

export type Crt = typeof MATCH | keyof typeof PHOSPHORS;

/** Primary display colour. "match" sets nothing: tactile.css's follows the hero accent. */
export const CRTS = {
  [MATCH]: {},
  ...Object.fromEntries(
    Object.entries(PHOSPHORS).map(([name, c]) => [
      name,
      { "--phosphor": c.lit, "--crt-bg": c.glass },
    ]),
  ),
} as Record<Crt, Vars>;
/** Secondary display colour. "match" follows the second accent. */
export const CRT_SECONDS = {
  [MATCH]: {},
  ...Object.fromEntries(
    Object.entries(PHOSPHORS).map(([name, c]) => [name, { "--phosphor-2": c.lit }]),
  ),
} as Record<Crt, Vars>;

export const GRAIN_BLENDS = ["multiply", "overlay", "soft-light", "screen"] as const;

export type Tone = keyof typeof TONES;
/** The metal chassis tones, in a row of their own in the picker. */
export const METALS: readonly Tone[] = ["copper", "brass", "silver", "slate"];
export type GrainBlend = (typeof GRAIN_BLENDS)[number];

/** Display colours for the pickers. "match" has none: it follows the chassis tone, or the
 *  accents for the CRTs. */
export const SWATCHES = {
  tone: {
    cream: "#e4e2da",
    putty: "#dbd4c4",
    sage: "#d9dccf",
    smoke: "#2f2e2b",
    copper: "#c68c6c",
    brass: "#c3a864",
    silver: "#b8bcc1",
    slate: "#4c5256",
  },
  backdrop: Object.fromEntries(
    Object.entries<Desk>(DESKS).map(([k, c]) => [
      k,
      c.wood ? `url("${c.wood.chip}") center / cover, ${c.base}` : c.base,
    ]),
  ) as Partial<Record<Backdrop, string>>,
  keys: Object.fromEntries(Object.entries(CAPS).map(([k, c]) => [k, c.base])) as Partial<
    Record<KeyColor, string>
  >,
  accent: Object.fromEntries(Object.entries(PALETTE).map(([k, c]) => [k, c.base])) as Record<
    Accent,
    string
  >,
  /** A lit dot on the dark glass. */
  crt: Object.fromEntries(
    Object.entries(PHOSPHORS).map(([k, c]) => [
      k,
      `radial-gradient(circle, ${c.lit} 26%, color-mix(in srgb, ${c.lit} 40%, ${c.glass}) 38%, ${c.glass} 68%)`,
    ]),
  ) as Partial<Record<Crt, string>>,
} satisfies {
  tone: Record<Tone, string>;
  backdrop: Partial<Record<Backdrop, string>>;
  keys: Partial<Record<KeyColor, string>>;
  accent: Record<Accent, string>;
  crt: Partial<Record<Crt, string>>;
};

export interface Theme {
  tone: Tone;
  /** Background behind the panels. */
  backdrop: Backdrop;
  /** Size of a wood background's texture: 1 is 1280px a tile. */
  woodScale: number;
  /** Colour of the general buttons. */
  keys: KeyColor;
  accent: Accent;
  /** Secondary accent. */
  second: Accent;
  /** Primary colour of the CRT displays. */
  crt: Crt;
  /** Secondary colour of the CRT displays. */
  crtSecond: Crt;
  /** Knob colourway. */
  knob: KnobFinish;
  /** Colour of the knobs' cap. */
  knobCap: KnobCap;
  /** Shape of the knobs. */
  knobStyle: KnobStyle;
  /** Film grain opacity. */
  grain: number;
  /** feTurbulence baseFrequency: lower is coarser. */
  grainSize: number;
  grainBlend: GrainBlend;
  /** Neumorphic depth multiplier. */
  relief: number;
  /** Corner radius multiplier. */
  radius: number;
  /** The buttons' own depth and corner radius multipliers. */
  keyRelief: number;
  keyRadius: number;
  /** Corner radius multiplier of the raised dish on a button; tactile.css keeps it inside the
   *  button's own corners. */
  keyDish: number;
}

export type NumberKey =
  | "woodScale"
  | "grain"
  | "grainSize"
  | "relief"
  | "radius"
  | "keyRelief"
  | "keyRadius"
  | "keyDish";

/** The theme on a new device, and after a factory reset. */
export const DEFAULTS: Theme = {
  tone: "smoke",
  backdrop: "ebony",
  woodScale: 1.15,
  keys: "silver",
  accent: "tangerine",
  second: "ochre",
  crt: MATCH,
  crtSecond: "white",
  knob: "onyx",
  knobCap: "silver",
  knobStyle: "spun",
  grain: 0.15,
  grainSize: 1.41,
  grainBlend: "multiply",
  relief: 1,
  radius: 1,
  keyRelief: 1,
  keyRadius: 1,
  keyDish: 1,
};

/** The first default theme. Stands in for what a stored theme lacks, so one saved before a
 *  setting existed keeps its look. */
export const ORIGINAL: Theme = {
  tone: "cream",
  backdrop: MATCH,
  woodScale: 1,
  keys: MATCH,
  accent: "tangerine",
  second: "ochre",
  crt: MATCH,
  crtSecond: MATCH,
  knob: "charcoal",
  knobCap: MATCH,
  knobStyle: "smooth",
  grain: 0.06,
  grainSize: 0.8,
  grainBlend: "multiply",
  relief: 1,
  radius: 1,
  keyRelief: 1,
  keyRadius: 1,
  keyDish: 1,
};

/** Knob ranges: [min, max, step]; knobs map 0..1 onto them. */
export const RANGES: Record<NumberKey, readonly [number, number, number]> = {
  // Coarse steps: these four are selector knobs (stopsOf).
  relief: [0, 2, 0.2],
  radius: [0, 1.6, 0.2],
  keyRelief: [0, 1.4, 0.2], // deeper, a key's shadow leaves its skirt
  keyRadius: [0.4, 3, 0.2], // the last is fully round (isFullyRound)
  keyDish: [0.4, 3, 0.2], // likewise
  grain: [0, 0.35, 0.01],
  woodScale: [0.4, 2, 0.01],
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

/** How many positions a knob has that stops at each of the key's steps. */
export function stopsOf(key: NumberKey) {
  const [min, max, step] = RANGES[key];
  return Math.round((max - min) / step) + 1;
}

/** Whether a button's keyRadius or keyDish is as round as it goes: circles and capsules,
 *  whatever the size. */
export function isFullyRound(v: number) {
  return v === RANGES.keyRadius[1];
}

/** A theme from stored JSON: the default one when missing or corrupt. Unknown or invalid
 *  fields in it fall back to the original theme's. */
export function parseTheme(json: string | null): Theme {
  let raw: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(json ?? "null");
    if (!parsed || typeof parsed !== "object") return { ...DEFAULTS };
    raw = parsed as Record<string, unknown>;
  } catch {
    return { ...DEFAULTS }; // corrupt
  }
  const pick = <T extends string>(v: unknown, options: readonly T[], fallback: T) =>
    options.includes(v as T) ? (v as T) : fallback;
  const num = (key: NumberKey, fallback = ORIGINAL[key]) => {
    const v = raw[key];
    const [min, max] = RANGES[key];
    return typeof v === "number" && v >= min && v <= max ? v : fallback;
  };
  const relief = num("relief");
  const radius = num("radius");
  const keyRadius = num("keyRadius", Math.max(radius, RANGES.keyRadius[0]));
  return {
    tone: pick(raw.tone, Object.keys(TONES) as Tone[], ORIGINAL.tone),
    backdrop: pick(raw.backdrop, Object.keys(BACKDROPS) as Backdrop[], ORIGINAL.backdrop),
    keys: pick(raw.keys, Object.keys(KEYS) as KeyColor[], ORIGINAL.keys),
    accent: pick(raw.accent, Object.keys(PALETTE) as Accent[], ORIGINAL.accent),
    second: pick(raw.second, Object.keys(PALETTE) as Accent[], ORIGINAL.second),
    crt: pick(raw.crt, Object.keys(CRTS) as Crt[], ORIGINAL.crt),
    crtSecond: pick(raw.crtSecond, Object.keys(CRT_SECONDS) as Crt[], ORIGINAL.crtSecond),
    knob: pick(raw.knob, Object.keys(POTS) as KnobFinish[], ORIGINAL.knob),
    knobCap: pick(raw.knobCap, Object.keys(KNOB_CAPS) as KnobCap[], ORIGINAL.knobCap),
    knobStyle: pick(raw.knobStyle, KNOB_STYLES, ORIGINAL.knobStyle),
    grainBlend: pick(raw.grainBlend, GRAIN_BLENDS, ORIGINAL.grainBlend),
    grain: num("grain"),
    woodScale: num("woodScale"),
    grainSize: num("grainSize"),
    relief,
    radius,
    // The buttons went by the chassis's before they had their own, which go less far.
    keyRelief: num("keyRelief", Math.min(relief, RANGES.keyRelief[1])),
    keyRadius,
    keyDish: num("keyDish", keyRadius), // one knob set both
  };
}

export function sameTheme(a: Theme, b: Theme) {
  return (Object.keys(DEFAULTS) as (keyof Theme)[]).every((k) => a[k] === b[k]);
}

/** The theme in a downloaded file, or undefined when it isn't one. Like a stored theme, it may
 *  lack (or have outdated) fields, but one without a tone and accent is some other JSON. */
export function importTheme(json: string): Theme | undefined {
  try {
    const raw: unknown = JSON.parse(json);
    if (!raw || typeof raw !== "object" || !("tone" in raw) || !("accent" in raw)) return undefined;
  } catch {
    return undefined;
  }
  return parseTheme(json);
}
/** File name for a theme the user called `name`: "Late night" is late-night.json. */
export function themeFileName(name: string) {
  const slug = name
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");
  return `${slug || "theme"}.json`;
}

/** Every variable a preset can set, cleared before the chosen ones go on. */
const PRESET_VARS = new Set(
  [TONES, BACKDROPS, KEYS, ACCENTS, SECONDS, CRTS, CRT_SECONDS, KNOBS, KNOB_CAPS].flatMap(
    (presets) => Object.values<Vars>(presets).flatMap((vars) => Object.keys(vars)),
  ),
);

/** The chosen presets' variables. The background and buttons come after the tone: they
 *  override the canvas and keys it brings. So does the knob's cap, after the knob. */
export function themeVars(t: Theme): Vars {
  return {
    ...TONES[t.tone],
    ...BACKDROPS[t.backdrop],
    ...KEYS[t.keys],
    ...ACCENTS[t.accent],
    ...SECONDS[t.second],
    ...CRTS[t.crt],
    ...CRT_SECONDS[t.crtSecond],
    ...KNOBS[t.knob],
    ...KNOB_CAPS[t.knobCap],
  };
}

/** Sets the theme's CSS variables on the root element. The grain texture (an SVG
 *  filter's baseFrequency) is bound in App.vue. */
export function applyTheme(t: Theme, root = document.documentElement) {
  for (const k of PRESET_VARS) root.style.removeProperty(k);
  for (const [k, v] of Object.entries(themeVars(t))) root.style.setProperty(k, v);
  root.style.setProperty("--wood-scale", String(t.woodScale));
  root.style.setProperty("--grain-opacity", String(t.grain));
  root.style.setProperty("--grain-blend", t.grainBlend);
  root.style.setProperty("--relief", String(t.relief));
  root.style.setProperty("--r", String(t.radius));
  root.style.setProperty("--key-relief", String(t.keyRelief));
  // Fully round: more than any key's half, so that CSS caps it there.
  const round = (v: number) => String(isFullyRound(v) ? 100 : v);
  root.style.setProperty("--key-round", round(t.keyRadius));
  root.style.setProperty("--dish-round", round(t.keyDish));
  root.dataset.knob = t.knobStyle;
  root.style.colorScheme = t.tone === "smoke" || t.tone === "slate" ? "dark" : "light";
  syncThemeColor(root);
}

/** Points the browser / installed-app chrome (status bar, Android's title bar) at the
 *  page canvas, so the bars around the app follow the background. */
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
