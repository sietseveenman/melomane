<script setup lang="ts">
// Equaliser: presets, eight bands, balance and mono, beside the scope. The player bar's
// eq button opens it; Settings links here too.
import { computed } from "vue";
import PhosphorCover from "@/components/home/PhosphorCover.vue";
import Scope from "@/components/now/Scope.vue";
import Slider from "@/components/Slider.vue";
import { feedback } from "@/feedback";
import { EQ_BANDS, EQ_PRESETS, EQ_RANGE, eqPreset, snapBalance, snapGain } from "@/audio/equaliser";
import { usePlayer } from "@/stores/player";
import { useSettings } from "@/stores/settings";

const { equaliser, mono, balance } = useSettings();
const { current } = usePlayer();

const eqPresets = Object.keys(EQ_PRESETS);
const eqName = computed(() => eqPreset(equaliser.value.gains));
/** Slider position (0..1, bottom to top) for a gain, and back. */
const toSlider = (db: number) => (db + EQ_RANGE) / (2 * EQ_RANGE);
const fromSlider = (v: number) => snapGain(v * 2 * EQ_RANGE - EQ_RANGE);
const fmtHz = (hz: number) => (hz >= 1000 ? `${hz / 1000}k` : String(hz));
/** "+3.0", "−1.5", "0.0": always one decimal, so the columns don't jump. */
const fmtDb = (db: number) => `${db > 0 ? "+" : db < 0 ? "−" : ""}${Math.abs(db).toFixed(1)}`;
/** Moving a band or picking a preset switches the equaliser on. */
function setBand(i: number, v: number) {
  const gains = equaliser.value.gains.map((g, j) => (j === i ? fromSlider(v) : g));
  equaliser.value = { on: true, gains };
}
function pickEqPreset(name: string) {
  equaliser.value = { on: true, gains: EQ_PRESETS[name]! };
}
/** Balance as a slider position (0..1) and back; the middle is centred. */
const balanceSlider = computed(() => (balance.value + 1) / 2);
const setBalance = (v: number) => (balance.value = snapBalance(v * 2 - 1));
const balanceLabel = computed(() => {
  const b = balance.value;
  const pct = Math.round(Math.abs(b) * 100);
  return b === 0 ? "Centre" : `${b < 0 ? "L" : "R"} ${pct}%`;
});
function toggleEq(on: boolean) {
  equaliser.value = { ...equaliser.value, on };
  feedback.toggle(on);
}
</script>

<template>
  <div class="page">
    <div>
      <div class="micro">Sound</div>
      <h1 class="title-xl">Equaliser</h1>
    </div>

    <div class="eq-row">
      <div class="eq-controls">
        <div class="module">
          <label class="check">
            <span>
              <b>Equaliser</b>
              <span class="micro xs">Eight bands, ±12 dB.</span>
            </span>
            <input
              :checked="equaliser.on"
              type="checkbox"
              role="switch"
              class="switch"
              :class="{ 'is-on': equaliser.on }"
              @change="toggleEq(($event.target as HTMLInputElement).checked)"
            />
          </label>
          <div
            class="seg eq-presets"
            role="radiogroup"
            aria-label="Equaliser preset"
            :style="{ '--i': eqPresets.indexOf(eqName ?? ''), '--n': eqPresets.length }"
          >
            <i v-if="eqName" class="puck"></i>
            <button
              v-for="name in eqPresets"
              :key="name"
              role="radio"
              :aria-checked="eqName === name"
              :class="{ 'is-on': eqName === name }"
              @click="pickEqPreset(name)"
            >
              {{ name }}
            </button>
          </div>
          <div class="well eq-bands" :class="{ off: !equaliser.on }">
            <div v-for="(hz, i) in EQ_BANDS" :key="hz" class="eq-band">
              <span class="val">{{ fmtDb(equaliser.gains[i]!) }}</span>
              <Slider
                vertical
                :value="toSlider(equaliser.gains[i]!)"
                :label="`${fmtHz(hz)} Hz`"
                :step="1 / (2 * EQ_RANGE)"
                @input="setBand(i, $event)"
                @change="setBand(i, $event)"
              />
              <span class="micro">{{ fmtHz(hz) }}</span>
            </div>
          </div>
        </div>

        <div class="module">
          <span class="micro ink">Balance - {{ balanceLabel }}</span>
          <div class="well">
            <div class="balance">
              <span class="micro">L</span>
              <Slider
                label="Balance"
                :value="balanceSlider"
                :step="0.05"
                @input="setBalance"
                @change="setBalance"
              />
              <span class="micro">R</span>
            </div>
          </div>
          <label class="check">
            <span>
              <b>Mono</b>
              <span class="micro xs">Both channels in each ear, e.g. with one earbud.</span>
            </span>
            <input
              v-model="mono"
              type="checkbox"
              role="switch"
              class="switch"
              :class="{ 'is-on': mono }"
              @change="feedback.toggle(mono)"
            />
          </label>
        </div>

        <p class="micro xs note">
          Once the equaliser, balance or mono is used, music plays through the browser's audio
          engine until the app reloads; some phones then pause it with the screen locked.
        </p>
      </div>

      <Scope demo class="sample">
        <div class="sample-row">
          <span class="crt-num ph">A1</span>
          <PhosphorCover :id="current?.coverArt" :size="96" />
          <span class="txt">
            <b class="ellipsis">{{ current?.title ?? "Paduac" }}</b>
            <span class="s ellipsis">{{ current?.artist ?? "Side A / 180mm" }}</span>
          </span>
          <span class="when">
            <span class="crt-num ph">1:12 / 2:43</span>
            <span class="s ph2">Opus 160</span>
          </span>
        </div>
      </Scope>
    </div>
  </div>
</template>

<style scoped>
.check {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  cursor: pointer;
}
.check b {
  display: block;
  font-size: 13px;
}
.check .switch {
  appearance: none;
  margin: 0;
}
.check .switch:focus-visible {
  outline: 2px solid var(--hero);
  outline-offset: 2px;
}
.note {
  margin: 0;
}
.balance {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
  padding: 1ch 2ch;
}
/* Controls and the display, side by side when there's room. */
.eq-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 18px;
  align-items: start;
}
.eq-controls {
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-width: 0;
}
@container dev (min-width: 1000px) {
  .eq-row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
.eq-presets > button {
  padding: 8px 2px;
  font-size: 10px;
  letter-spacing: 0.04em;
}
.eq-presets .puck {
  left: calc(4px + var(--i) * (100% - 8px) / var(--n));
  width: calc((100% - 8px) / var(--n));
}
.eq-bands {
  display: grid;
  grid-template-columns: repeat(8, minmax(0, 1fr));
  gap: 4px;
  padding: 14px 8px;
  transition: opacity 0.2s;
}
/* Off: the bands stay movable (moving one switches it on), just dimmed. */
.eq-bands.off {
  opacity: 0.55;
}
.eq-band {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.eq-band .val {
  font: 700 10px var(--font-mono);
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}
/* ---- display ---- */
.sample :deep(.screen) {
  height: 240px;
}
/* The track at the top of the screen, as Now playing shows it. */
.sample-row {
  display: grid;
  grid-template-columns: 22px 44px minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
  border-bottom: 1px solid color-mix(in srgb, var(--phosphor) 25%, transparent);
}
.sample-row .txt {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.sample-row b {
  font-size: 14px;
}
.sample-row .s {
  font: 10px var(--font-mono);
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #8f8b80;
}
.sample-row .when {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
}
</style>
