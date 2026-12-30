<script setup lang="ts">
// The theme settings: a live preview, and a panel each for the chassis, background, buttons,
// accents, knobs and displays. Undo, redo, reset, and themes as files or
// copied text.
import { computed, ref } from "vue";
import Icon from "@/components/Icon.vue";
import Knob from "@/components/Knob.vue";
import Scope from "@/components/now/Scope.vue";
import Slider from "@/components/Slider.vue";
import StopSwitch from "@/components/StopSwitch.vue";
import { feedback } from "@/feedback";
import { closeDialog, promptText } from "@/stores/dialog";
import { useSettings } from "@/stores/settings";
import {
  redoTheme,
  resetTheme,
  setTheme,
  undoTheme,
  useTheme,
  useThemeHistory,
} from "@/stores/theme";
import { toast } from "@/stores/toast";
import {
  ACCENTS,
  BACKDROPS,
  CRTS,
  fromKnob,
  GRAIN_BLENDS,
  importTheme,
  isFullyRound,
  KEYS,
  KNOB_CAPS,
  KNOB_STYLES,
  KNOBS,
  METALS,
  NEUTRALS,
  stopsOf,
  SWATCHES,
  themeFileName,
  TONES,
  toKnob,
  WOODS,
  type NumberKey,
} from "@/theme/theme";

const { colorNames } = useSettings();

const theme = useTheme();
const { canUndo, canRedo } = useThemeHistory();
const tones = Object.keys(TONES) as (keyof typeof TONES)[];
const toneBeds = [tones.filter((t) => !METALS.includes(t)), METALS];
const accents = Object.keys(ACCENTS) as (keyof typeof ACCENTS)[];
const accentBeds = [accents.filter((a) => !NEUTRALS.includes(a)), NEUTRALS];
const backdrops = Object.keys(BACKDROPS) as (keyof typeof BACKDROPS)[];
const backdropBeds = [backdrops.filter((b) => !WOODS.includes(b)), WOODS];
const keyColors = Object.keys(KEYS) as (keyof typeof KEYS)[];
const crts = Object.keys(CRTS) as (keyof typeof CRTS)[];
/** A display colour, picked by a knob with a stop per colour. */
const crtKnob = (key: "crt" | "crtSecond") =>
  computed({
    get: () => crts.indexOf(theme.value[key]) / (crts.length - 1),
    set: (k: number) => setTheme({ [key]: crts[Math.round(k * (crts.length - 1))]! }),
  });
const crtKnobs = [
  { key: "crt", label: "Primary", match: "Match hero accent", model: crtKnob("crt") },
  {
    key: "crtSecond",
    label: "Secondary",
    match: "Match second accent",
    model: crtKnob("crtSecond"),
  },
] as const;
const pots = Object.keys(KNOBS) as (keyof typeof KNOBS)[];
const potCaps = Object.keys(KNOB_CAPS) as (keyof typeof KNOB_CAPS)[];
/** The knob and cap colours, each picked by a knob with a stop per colour. */
const potKnob = computed({
  get: () => pots.indexOf(theme.value.knob) / (pots.length - 1),
  set: (k: number) => setTheme({ knob: pots[Math.round(k * (pots.length - 1))]! }),
});
const potCapKnob = computed({
  get: () => potCaps.indexOf(theme.value.knobCap) / (potCaps.length - 1),
  set: (k: number) => setTheme({ knobCap: potCaps[Math.round(k * (potCaps.length - 1))]! }),
});
/** The preview module's pot: turnable, but it sets nothing. */
const potPreview = ref(0.62);
/** The preview module's other controls: they move, but set nothing either. */
const PREVIEW_SEG = ["Bars", "Wave", "Meter"];
const previewSeg = ref("Bars");
const previewSlider = ref(0.4);
const previewSwitch = ref(true);
const previewAlt = ref(true);
const PREVIEW_STOPS = ["off", "low", "high"].map((v) => ({
  value: v,
  label: v,
}));
const previewStop = ref("low");
/** v-model for a theme knob: 0..1 in, the key's range out. */
const knob = (key: NumberKey) =>
  computed({
    get: () => toKnob(key, theme.value[key]),
    set: (k: number) => setTheme({ [key]: fromKnob(key, k) }),
  });
const knobs = {
  relief: knob("relief"),
  radius: knob("radius"),
  woodScale: knob("woodScale"),
  grain: knob("grain"),
  grainSize: knob("grainSize"),
  keyRelief: knob("keyRelief"),
  keyRadius: knob("keyRadius"),
  keyDish: knob("keyDish"),
};
const times = (v: number) => `×${v.toFixed(2)}`;
const rounding = (v: number) => (isFullyRound(v) ? "Full" : times(v));
const percent = (v: number) => `${Math.round(v * 100)}%`;
const texture = (v: number) => (v < 0.6 ? "Coarse" : v < 1.1 ? "Medium" : "Fine");
function factory() {
  resetTheme();
  toast("THEME // FACTORY");
}
const themeJson = () => JSON.stringify(theme.value, null, 2);
async function copyTheme() {
  try {
    await navigator.clipboard.writeText(themeJson());
  } catch {
    toast("COULDN'T COPY"); // not allowed, or not over https
    return;
  }
  closeDialog();
  toast("THEME // COPIED");
}
async function downloadTheme() {
  const name = await promptText({
    title: "Download theme",
    text: "Name the file, or copy the theme to paste it somewhere else.",
    placeholder: "Late night",
    extra: { label: "Copy", run: copyTheme },
    confirm: "Download",
  });
  if (!name) return;
  const url = URL.createObjectURL(new Blob([themeJson()], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = themeFileName(name);
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000); // once the browser has read it
}
const themeFile = ref<HTMLInputElement>();
/** Paste a theme, or pick a file: that closes the dialog itself (uploadFile). */
async function uploadTheme() {
  const json = await promptText({
    title: "Upload theme",
    text: "Paste a copied theme, or choose a theme file.",
    placeholder: '{ "tone": "…", "accent": "…" }',
    multiline: true,
    check: (text) => (importTheme(text) ? undefined : "That's not a theme."),
    extra: { label: "Upload file", icon: "upload", run: () => themeFile.value?.click() },
    confirm: "Apply",
  });
  const pasted = json && importTheme(json);
  if (!pasted) return;
  setTheme(pasted);
  toast("THEME // PASTED");
}
async function uploadFile() {
  const input = themeFile.value!;
  const file = input.files?.[0];
  if (!file) return;
  const uploaded = importTheme(await file.text().catch(() => ""));
  input.value = ""; // so the same file can be picked again
  if (!uploaded) {
    toast("NOT A THEME FILE");
    return;
  }
  closeDialog();
  setTheme(uploaded);
  toast(`THEME // ${file.name.replace(/\.json$/i, "").toUpperCase()}`);
}
</script>

<template>
  <section class="theme" :class="{ nameless: !colorNames }" aria-labelledby="theme-title">
    <div class="theme-grid">
      <!-- The theme's title and actions, over a preview of it. -->
      <div class="module wide">
        <div class="plate-head theme-bar">
          <div>
            <div id="theme-title" class="micro ink">Theme</div>
            <div class="micro xs">These settings are stored on this device</div>
          </div>
          <label class="names" title="Show the names on the colour buttons">
            <span class="micro">Names</span>
            <input
              v-model="colorNames"
              type="checkbox"
              role="switch"
              class="switch"
              :class="{ 'is-on': colorNames }"
              aria-label="Colour names"
              @change="feedback.toggle(colorNames)"
            />
          </label>
          <div class="theme-keys keybed row">
            <button
              class="tile"
              title="Undo"
              aria-label="Undo theme change"
              :disabled="!canUndo"
              @click="undoTheme"
            >
              <Icon name="undo" :size="17" />
            </button>
            <button
              class="tile"
              title="Redo"
              aria-label="Redo theme change"
              :disabled="!canRedo"
              @click="redoTheme"
            >
              <Icon name="redo" :size="17" />
            </button>
            <button class="tile" title="Reset theme" aria-label="Reset theme" @click="factory">
              <Icon name="reset" :size="17" />
            </button>
            <button
              class="tile"
              title="Download theme"
              aria-label="Download theme"
              @click="downloadTheme"
            >
              <Icon name="download" :size="17" />
            </button>
            <button
              class="tile"
              title="Upload theme"
              aria-label="Upload theme"
              @click="uploadTheme"
            >
              <Icon name="upload" :size="17" />
            </button>
            <input
              ref="themeFile"
              type="file"
              accept=".json,application/json"
              hidden
              @change="uploadFile"
            />
          </div>
        </div>
        <hr class="theme-divide" />
        <div class="wide-body">
          <Scope demo minimal class="preview-scope" />
          <div class="preview-col">
            <div class="preview-keys">
              <div class="keybed">
                <button class="tile">
                  <span class="disc"><Icon name="prev" :size="17" /></span
                  ><span class="micro">Prev</span>
                </button>
                <button class="tile hero">
                  <span class="disc"><Icon name="play" :size="20" /></span
                  ><span class="micro">Play</span>
                </button>
                <button class="tile">
                  <span class="disc"><Icon name="next" :size="17" /></span
                  ><span class="micro">Next</span>
                </button>
              </div>
              <div class="preview-knob">
                <Knob v-model="potPreview" label="Knob preview" />
              </div>
            </div>
            <div class="chips">
              <button class="pill sm" @click="toast('TOAST // PREVIEW')">Toast</button>
              <button class="pill sm hero">Hero</button>
              <button class="pill sm second">Second</button>
              <button class="pill sm is-on">Pressed</button>
              <button class="pill sm mono">Mono</button>
              <button class="pill sm" disabled>Disabled</button>
            </div>
          </div>
          <div class="preview-col">
            <div
              class="seg preview-seg"
              role="radiogroup"
              aria-label="Segmented preview"
              :style="{ '--i': PREVIEW_SEG.indexOf(previewSeg) }"
            >
              <i class="puck"></i>
              <button
                v-for="o in PREVIEW_SEG"
                :key="o"
                role="radio"
                :aria-checked="previewSeg === o"
                :class="{ 'is-on': previewSeg === o }"
                @click="previewSeg = o"
              >
                {{ o }}
              </button>
            </div>
            <div>
              <Slider
                label="Slider preview"
                :value="previewSlider"
                @input="previewSlider = $event"
                @change="previewSlider = $event"
              />
            </div>
            <div class="well preview" aria-hidden="true">
              <span class="led" :class="{ on: previewSwitch }"></span>
              <div class="preview-toggles">
                <input
                  v-model="previewSwitch"
                  type="checkbox"
                  role="switch"
                  class="switch"
                  :class="{ 'is-on': previewSwitch }"
                  aria-label="Switch preview"
                  @change="feedback.toggle(previewSwitch)"
                />
                <input
                  v-model="previewAlt"
                  type="checkbox"
                  role="switch"
                  class="switch alt"
                  :class="{ 'is-on': previewAlt }"
                  aria-label="Second accent switch preview"
                  @change="feedback.toggle(previewAlt)"
                />
                <StopSwitch
                  v-model="previewStop"
                  label="Multistep switch preview"
                  bare
                  :options="PREVIEW_STOPS"
                  :on="previewStop !== 'off'"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="module">
        <div class="mod-head plate-head">
          <span class="micro">01 // Chassis</span
          ><span class="micro">Tone · relief · corners · grain</span>
        </div>
        <!-- Painted tones, then the metals in a row of their own. -->
        <div class="beds" role="radiogroup" aria-label="Chassis tone">
          <div v-for="(bed, i) in toneBeds" :key="i" class="swatches keybed four">
            <button
              v-for="t in bed"
              :key="t"
              role="radio"
              class="tile swatch"
              :title="colorNames ? undefined : t"
              :class="{ 'is-on': theme.tone === t }"
              :aria-checked="theme.tone === t"
              @click="setTheme({ tone: t })"
            >
              <span class="chip" :style="{ background: SWATCHES.tone[t] }"></span>
              <span class="micro">{{ t }}</span>
            </button>
          </div>
        </div>
        <div class="knob-row">
          <div class="well knob-unit">
            <span class="micro">Relief</span>
            <Knob
              v-model="knobs.relief.value"
              label="Relief"
              :stops="stopsOf('relief')"
              :valuetext="times(theme.relief)"
            />
            <span class="val">{{ times(theme.relief) }}</span>
          </div>
          <div class="well knob-unit">
            <span class="micro">Corners</span>
            <Knob
              v-model="knobs.radius.value"
              label="Corners"
              :stops="stopsOf('radius')"
              :valuetext="times(theme.radius)"
            />
            <span class="val">{{ times(theme.radius) }}</span>
          </div>
        </div>
        <div class="knob-row">
          <div class="well knob-unit">
            <span class="micro">Grain</span>
            <Knob v-model="knobs.grain.value" label="Grain amount" />
            <span class="val">{{ percent(theme.grain) }}</span>
          </div>
          <div class="well knob-unit">
            <span class="micro">Texture</span>
            <Knob v-model="knobs.grainSize.value" label="Grain texture" />
            <span class="val">{{ texture(theme.grainSize) }} {{ theme.grainSize.toFixed(2) }}</span>
          </div>
        </div>
        <div>
          <div class="micro group-label">Grain blend</div>
          <div
            class="seg blend"
            role="radiogroup"
            aria-label="Grain blend"
            :style="{ '--i': GRAIN_BLENDS.indexOf(theme.grainBlend) }"
          >
            <i class="puck"></i>
            <button
              v-for="b in GRAIN_BLENDS"
              :key="b"
              role="radio"
              :aria-checked="theme.grainBlend === b"
              :class="{ 'is-on': theme.grainBlend === b }"
              @click="setTheme({ grainBlend: b })"
            >
              {{ b === "soft-light" ? "soft" : b }}
            </button>
          </div>
        </div>
      </div>

      <div class="module">
        <div class="mod-head plate-head">
          <span class="micro">02 // Background</span><span class="micro">Behind the panels</span>
        </div>
        <!-- Plain colours, then the woods in a row of their own. -->
        <div class="beds" role="radiogroup" aria-label="Background colour">
          <div
            v-for="(bed, i) in backdropBeds"
            :key="i"
            class="swatches keybed"
            :class="i ? 'five' : 'four'"
          >
            <button
              v-for="b in bed"
              :key="b"
              role="radio"
              class="tile swatch"
              :title="colorNames ? undefined : b"
              :class="{ 'is-on': theme.backdrop === b }"
              :aria-checked="theme.backdrop === b"
              :aria-label="b === 'match' ? 'Match chassis' : undefined"
              @click="setTheme({ backdrop: b })"
            >
              <span
                class="chip"
                :class="{ match: b === 'match' }"
                :style="{ background: SWATCHES.backdrop[b] }"
              ></span>
              <span class="micro">{{ b }}</span>
            </button>
          </div>
        </div>
        <div v-if="WOODS.includes(theme.backdrop)" class="wood-scale">
          <div class="scale-head">
            <span class="micro">Wood scale</span>
            <span class="micro ink">{{ times(theme.woodScale) }}</span>
          </div>
          <Slider
            label="Wood scale"
            :value="knobs.woodScale.value"
            @input="knobs.woodScale.value = $event"
            @change="knobs.woodScale.value = $event"
          />
        </div>
      </div>

      <div class="module">
        <div class="mod-head plate-head">
          <span class="micro">03 // Buttons</span
          ><span class="micro">Colour · relief · corners</span>
        </div>
        <div class="swatches keybed four" role="radiogroup" aria-label="Button colour">
          <button
            v-for="k in keyColors"
            :key="k"
            role="radio"
            class="tile swatch"
            :title="colorNames ? undefined : k"
            :class="{ 'is-on': theme.keys === k }"
            :aria-checked="theme.keys === k"
            :aria-label="k === 'match' ? 'Match chassis' : undefined"
            @click="setTheme({ keys: k })"
          >
            <span
              class="chip"
              :class="{ match: k === 'match' }"
              :style="{ background: SWATCHES.keys[k] }"
            ></span>
            <span class="micro">{{ k }}</span>
          </button>
        </div>
        <div class="knob-row">
          <div class="well knob-unit">
            <span class="micro">Relief</span>
            <Knob
              v-model="knobs.keyRelief.value"
              label="Button relief"
              :stops="stopsOf('keyRelief')"
              :valuetext="times(theme.keyRelief)"
            />
            <span class="val">{{ times(theme.keyRelief) }}</span>
          </div>
        </div>
        <!-- The key's own corners, and those of its raised dish, which stay inside them. -->
        <div class="knob-row">
          <div class="well knob-unit">
            <span class="micro">Outer corners</span>
            <Knob
              v-model="knobs.keyRadius.value"
              label="Button outer corners"
              :stops="stopsOf('keyRadius')"
              :valuetext="rounding(theme.keyRadius)"
            />
            <span class="val">{{ rounding(theme.keyRadius) }}</span>
          </div>
          <div class="well knob-unit">
            <span class="micro">Inner corners</span>
            <Knob
              v-model="knobs.keyDish.value"
              label="Button inner corners"
              :stops="stopsOf('keyDish')"
              :valuetext="rounding(theme.keyDish)"
            />
            <span class="val">{{ rounding(theme.keyDish) }}</span>
          </div>
        </div>
      </div>

      <div class="module">
        <div class="mod-head plate-head">
          <span class="micro">04 // Hero accent</span
          ><span class="micro">Keys · sliders · LEDs</span>
        </div>
        <div class="beds" role="radiogroup" aria-label="Hero accent">
          <div
            v-for="(bed, i) in accentBeds"
            :key="i"
            class="swatches keybed"
            :class="i ? 'five' : 'four'"
          >
            <button
              v-for="a in bed"
              :key="a"
              role="radio"
              class="tile swatch"
              :title="colorNames ? undefined : a"
              :class="{ 'is-on hero': theme.accent === a }"
              :aria-checked="theme.accent === a"
              @click="setTheme({ accent: a })"
            >
              <span class="chip" :style="{ background: SWATCHES.accent[a] }"></span>
              <span class="micro">{{ a }}</span>
            </button>
          </div>
        </div>
      </div>

      <div class="module">
        <div class="mod-head plate-head">
          <span class="micro">05 // Second accent</span
          ><span class="micro">Favorites · fills · covers</span>
        </div>
        <div class="beds" role="radiogroup" aria-label="Second accent">
          <div
            v-for="(bed, i) in accentBeds"
            :key="i"
            class="swatches keybed"
            :class="i ? 'five' : 'four'"
          >
            <button
              v-for="a in bed"
              :key="a"
              role="radio"
              class="tile swatch"
              :title="colorNames ? undefined : a"
              :class="{ 'is-on second': theme.second === a }"
              :aria-checked="theme.second === a"
              @click="setTheme({ second: a })"
            >
              <span class="chip" :style="{ background: SWATCHES.accent[a] }"></span>
              <span class="micro">{{ a }}</span>
            </button>
          </div>
        </div>
      </div>

      <div class="module">
        <div class="mod-head plate-head">
          <span class="micro">06 // Knobs</span><span class="micro">Colour · cap · style</span>
        </div>
        <div class="knob-row pots">
          <div class="well knob-unit">
            <span class="micro">Colour</span>
            <Knob
              v-model="potKnob"
              class="lg"
              label="Knob colour"
              :stops="pots.length"
              :valuetext="theme.knob"
            />
            <span class="val">{{ theme.knob }}</span>
          </div>
          <div class="well knob-unit">
            <span class="micro">Cap</span>
            <Knob
              v-model="potCapKnob"
              class="lg"
              label="Knob cap colour"
              :stops="potCaps.length"
              :valuetext="theme.knobCap === 'match' ? 'Match knob' : theme.knobCap"
            />
            <span class="val">{{ theme.knobCap }}</span>
          </div>
        </div>
        <div>
          <div class="micro group-label">Style</div>
          <div
            class="seg blend styles"
            role="radiogroup"
            aria-label="Knob style"
            :style="{ '--i': KNOB_STYLES.indexOf(theme.knobStyle), '--n': KNOB_STYLES.length }"
          >
            <i class="puck"></i>
            <button
              v-for="s in KNOB_STYLES"
              :key="s"
              role="radio"
              :aria-checked="theme.knobStyle === s"
              :class="{ 'is-on': theme.knobStyle === s }"
              @click="setTheme({ knobStyle: s })"
            >
              {{ s }}
            </button>
          </div>
        </div>
      </div>

      <div class="module wide">
        <div class="mod-head plate-head">
          <span class="micro">07 // Displays</span><span class="micro">CRT screens</span>
        </div>
        <div class="wide-body">
          <!-- With two readouts: the level in the primary colour, the peak in the secondary. -->
          <Scope demo class="preview-scope display-scope" />
          <div class="knob-row pots">
            <div v-for="p in crtKnobs" :key="p.key" class="well knob-unit">
              <span class="micro">{{ p.label }}</span>
              <Knob
                v-model="p.model.value"
                class="lg"
                :label="`${p.label} display colour`"
                :stops="crts.length"
                :valuetext="theme[p.key] === 'match' ? p.match : theme[p.key]"
              />
              <span class="val lamp-val">
                <i
                  v-if="SWATCHES.crt[theme[p.key]]"
                  class="lamp"
                  :style="{ background: SWATCHES.crt[theme[p.key]] }"
                ></i>
                {{ theme[p.key] }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
/* Between the title row and the preview: a groove milled across the whole panel, its upper edge
   in shade and its lower edge lit, like the wells. */
.theme-divide {
  flex: none;
  width: auto;
  height: 4px;
  margin: 4px calc(-1 * var(--pad)) 8px;
  border: 0;
  background: linear-gradient(var(--slope-dark) 50%, var(--slope-light) 50%);
}
/* Undo, redo, reset, download, upload: a well of 48px keys, like the player bar's. */
.theme-keys {
  flex: none;
}
.theme-keys .tile {
  --skirt: 6px;
  --dish: 13px;
  --half: calc(50% + var(--skirt)); /* square: percentages of the dish are safe */
  width: 48px;
  height: 48px;
  padding: 0;
}
.names {
  flex: none;
  display: flex;
  align-items: center;
  gap: 12px;
  margin-right: 8px;
  cursor: pointer;
}
/* Phones: on a row of their own under the title and switch, as wide as fits square keys. */
@container dev (max-width: 639px) {
  .names {
    margin-right: 0;
  }
  .theme-bar {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto auto;
  }
  .theme-keys {
    grid-row: 2;
    grid-column: 1 / -1;
    grid-auto-columns: minmax(0, 72px);
    justify-content: center;
    justify-self: center;
    width: 100%;
    max-width: calc(5 * 72px + 6 * var(--bed-gap));
  }
  .theme-keys .tile {
    width: auto;
    height: auto;
    aspect-ratio: 1;
  }
}
.mod-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  margin-bottom: 6px;
}
.mod-head > :first-child {
  flex: none;
}
.mod-head > .micro:last-child {
  font-size: 9px;
  letter-spacing: 0;
  text-align: right;
}
.theme-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 18px;
}
.module .pill {
  align-self: start;
}
@container dev (min-width: 640px) {
  .theme-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@container dev (min-width: 1150px) {
  .theme-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
.swatches.four {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}
.swatches.five {
  grid-template-columns: repeat(5, minmax(0, 1fr));
}
.beds {
  display: grid;
  gap: 10px;
}
.scale-head {
  display: flex;
  justify-content: space-between;
  margin-bottom: 8px;
}
/* Square, unless a name needs more height (narrow keys). */
.swatch {
  --skirt: 5px;
  --half: calc(50% + var(--skirt));
  aspect-ratio: 1;
  padding: 13px 4px 12px;
  gap: 6px;
}
.swatch .chip {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.6);
  box-shadow:
    inset 0 -3px 6px rgba(0, 0, 0, 0.12),
    0 2px 4px rgba(0, 0, 0, 0.15);
}
/* "Match" has no color of its own: an empty ring. */
.swatch .chip.match {
  border: 2px dashed currentColor;
  box-shadow: none;
  opacity: 0.6;
}
.swatch .micro {
  font-size: 9px;
}
/* Names off: only for screen readers (and in the tooltip). The latched key's name was what lit
   up, so its colour gets a ring instead. */
.nameless .swatch .micro {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
.nameless .swatch {
  padding: 0;
}
.nameless .swatch .chip {
  width: 44%;
  height: auto;
  aspect-ratio: 1;
}
.nameless .swatch.is-on .chip {
  outline: 2px solid var(--key-on);
  outline-offset: 2px;
}
/* Narrow keys: room for "graphite". */
.five .swatch .micro {
  letter-spacing: 0;
}
/* Fills its module, which is as tall as the tallest in its row. */
.pots {
  flex: 1;
}
.pots .knob-unit {
  justify-content: center;
}
.pots .val {
  text-transform: capitalize;
}
.preview {
  padding: 14px;
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.preview .led {
  margin-inline: 5px;
}
/* Panels as wide as the page (theme and preview, displays): a display and its controls, which stack
   on phones, then go side by side. */
.wide {
  grid-column: 1 / -1;
}
.wide-body {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 14px;
}
.preview-col {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 14px;
  min-width: 0;
}
@container dev (min-width: 640px) {
  .wide-body {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 18px 24px;
  }
  .preview-scope {
    grid-column: 1 / -1;
  }
}
@container dev (min-width: 1150px) {
  .wide-body {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .preview-scope {
    grid-column: auto;
  }
}
/* Preview controls: they work, but change nothing. */
.preview-keys {
  display: grid;
  grid-template-columns: 3fr minmax(0, 1fr);
  gap: 10px;
  margin-block: 6px;
}
.preview-keys .keybed {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.preview-keys .tile {
  padding: 14px 4px;
  gap: 6px;
}
.preview-knob {
  display: flex;
  align-items: center;
  justify-content: center;
}
.preview-toggles {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.names .switch,
.preview-toggles .switch {
  appearance: none;
  margin: 0;
  cursor: pointer;
}
.names .switch:focus-visible,
.preview-toggles .switch:focus-visible {
  outline: 2px solid var(--hero-mark);
  outline-offset: 2px;
}
.preview-seg .puck {
  left: calc(4px + var(--i) * (100% - 8px) / 3);
  width: calc((100% - 8px) / 3);
}
/* The display, just the screen: shorter than on the equaliser page. */
.preview-scope :deep(.screen) {
  height: 140px;
}
/* The displays panel: its screen next to the two knobs, twice as wide on desktop. */
.display-scope {
  --cells: 2;
}
.display-scope :deep(.crt-cell:nth-child(n + 3)) {
  display: none;
}
@container dev (min-width: 640px) {
  .display-scope {
    grid-column: auto;
  }
}
@container dev (min-width: 1150px) {
  .display-scope {
    grid-column: span 2;
  }
}
/* The picked colour, lit, before its name. */
.lamp-val {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 16px;
}
.lamp {
  width: 16px;
  height: 16px;
  border-radius: 50%;
}
/* Side by side: as high as the controls next to it. */
@container dev (min-width: 1150px) {
  .preview-scope {
    display: flex;
    flex-direction: column;
  }
  .preview-scope :deep(.screen) {
    flex: 1;
    height: auto;
    min-height: 140px;
  }
}
/* The fill gradient: second accent into hero. */
.preview .fill-preview {
  flex: 1;
  min-width: 60px;
  height: 8px;
}
.group-label {
  margin-bottom: 8px;
}
.blend > button {
  padding: 8px 6px;
}
.blend .puck {
  left: calc(4px + var(--i) * (100% - 8px) / var(--n, 4));
  width: calc((100% - 8px) / var(--n, 4));
}
.styles > button {
  padding-inline: 2px;
  letter-spacing: 0;
}
</style>
