<script setup lang="ts">
// Equaliser: presets, eight bands, balance, trim, volume and mono, beside the scope. For music and
// radio alike, except stations that don't allow it. Now playing, Radio and Settings link here.
import { computed } from "vue";
import PhosphorCover from "@/components/home/PhosphorCover.vue";
import Icon from "@/components/Icon.vue";
import Knob from "@/components/Knob.vue";
import Scope from "@/components/now/Scope.vue";
import Slider from "@/components/Slider.vue";
import Ticker from "@/components/Ticker.vue";
import { feedback } from "@/feedback";
import {
  EQ_BANDS,
  EQ_PRESETS,
  EQ_RANGE,
  eqPreset,
  snapBalance,
  snapGain,
  snapTrim,
  TRIM_RANGE,
} from "@/audio/equaliser";
import { hostOf } from "@/radio/radio";
import { usePlayer } from "@/stores/player";
import { useRadio } from "@/stores/radio";
import { useSettings } from "@/stores/settings";

const { equaliser, mono, balance, trim } = useSettings();
const { player, state, current } = usePlayer();
const { active: radioActive, station, signal, song, visualized, bypassed } = useRadio();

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
/** Balance as a knob position (0..1); the middle is centred. */
const balanceKnob = computed({
  get: () => (balance.value + 1) / 2,
  set: (v) => (balance.value = snapBalance(v * 2 - 1)),
});
const balanceLabel = computed(() => {
  const b = balance.value;
  const pct = Math.round(Math.abs(b) * 100);
  return b === 0 ? "Centre" : `${b < 0 ? "L" : "R"} ${pct}%`;
});
/** Trim as a knob position (0..1); the middle is 0 dB. */
const trimKnob = computed({
  get: () => (trim.value + TRIM_RANGE) / (2 * TRIM_RANGE),
  set: (v) => (trim.value = snapTrim(v * 2 * TRIM_RANGE - TRIM_RANGE)),
});
const trimLabel = computed(() => `${fmtDb(trim.value)} dB`);
/** The player's volume, as the player bar's knob sets it. */
const volume = computed({
  get: () => state.value.volume,
  set: (v) => player.setVolume(v),
});
const volumeLabel = computed(() => `${Math.round(volume.value * 100)}%`);
function toggleEq(on: boolean) {
  equaliser.value = { ...equaliser.value, on };
  feedback.toggle(on);
}
</script>

<template>
  <div class="page">
    <div class="eq-row">
      <div class="eq-controls">
        <div class="module">
          <label class="check plate-head">
            <span>
              <b>Equaliser</b>
              <span v-if="radioActive && bypassed" class="micro xs bypassed" role="status">
                Not on {{ station?.name }}: it doesn't let apps read its sound.
              </span>
              <span v-else class="micro xs">Eight bands, ±12 dB.</span>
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
          <div class="eq-bands" :class="{ off: !equaliser.on }">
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
              <span v-if="i < EQ_BANDS.length - 1" class="scale" aria-hidden="true"></span>
            </div>
          </div>

          <div class="knob-row">
            <div class="well knob-unit">
              <span class="micro">Trim</span>
              <Knob
                v-model="trimKnob"
                label="Trim"
                :ticks="13"
                :step="1 / (4 * TRIM_RANGE)"
                :valuetext="trimLabel"
                :rest="0.5"
                centred
              />
              <span class="val">{{ trimLabel }}</span>
            </div>
            <div class="well knob-unit">
              <span class="micro">Balance</span>
              <div class="balance">
                <span class="micro">L</span>
                <Knob
                  v-model="balanceKnob"
                  label="Balance"
                  :ticks="21"
                  :step="0.025"
                  :valuetext="balanceLabel"
                  :rest="0.5"
                  centred
                />
                <span class="micro">R</span>
              </div>
              <span class="val">{{ balanceLabel }}</span>
            </div>
            <div class="well knob-unit">
              <span class="micro">Volume</span>
              <Knob v-model="volume" label="Volume" :valuetext="volumeLabel" />
              <span class="val">{{ volumeLabel }}</span>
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

          <p class="micro xs note">
            Trim sets the level going into the equaliser; above 0 dB a limiter keeps peaks from
            clipping. Once the equaliser, trim, balance or mono is used, sound plays through the
            browser's audio engine until the app reloads; some phones then pause it with the screen
            locked.
          </p>
        </div>
      </div>

      <div class="module deck">
        <!-- The station, or the playing track. -->
        <Scope v-if="radioActive && station" :key="String(visualized)" radio class="sample">
          <div class="sample-row">
            <span class="crt-num ph">RX</span>
            <PhosphorCover v-if="station.coverArt" :id="station.coverArt" :size="96" mono />
            <span v-else class="no-cover ph"><Icon name="radio" :size="20" /></span>
            <span class="txt">
              <b class="ellipsis">{{ station.name }}</b>
              <Ticker class="s" :text="song ?? hostOf(station)" />
            </span>
          </div>
          <template #cell>
            <div class="crt-cell">
              <span class="micro xs">Signal</span>
              <b class="ph">{{ signal }}</b>
            </div>
          </template>
        </Scope>
        <Scope v-else demo class="sample">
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
  outline: 2px solid var(--hero-mark);
  outline-offset: 2px;
}
.note {
  padding-top: 14px;
  border-top: 1px solid var(--rule);
  line-height: 1.6;
}
/* L and R in the corners below the balance scale's ends, taking no width of their own. */
.balance {
  position: relative;
}
.balance > .micro {
  position: absolute;
  bottom: 0;
  line-height: 1;
}
.balance > .micro:first-child {
  left: 0;
}
.balance > .micro:last-child {
  right: 0;
}
/* Three knobs across a phone: smaller pots. */
@container dev (max-width: 480px) {
  .knob-row :deep(.knob) {
    --size: 48px;
  }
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
}
/* Off: the bands stay movable (moving one switches it on); their color and labels dim, the
   handles stay solid. */
.eq-bands.off .val,
.eq-bands.off .micro {
  opacity: 0.5;
}
.eq-bands.off :deep(.fill) {
  opacity: 0.3;
}
.eq-bands.off :deep(.thumb) {
  --line: #b9a68f;
}
.eq-band {
  --label: 14px; /* line height of the value and frequency around the slider */
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.eq-band .val,
.eq-band .micro {
  line-height: var(--label);
}
/* The scale printed between two bands, along the handles' travel: 13 ticks over ±12 dB, so
   2 dB apart, the ends and the middle longer. */
.eq-band .scale {
  --tick: color-mix(in srgb, var(--ink) 38%, transparent);
  --inset: calc(var(--label) + 8px + 1px + 28px * 0.68 + 3px); /* to the end of the travel */
  position: absolute;
  top: calc(var(--inset) - 0.75px);
  bottom: calc(var(--inset) - 0.75px);
  right: -6px; /* centred on the 4px gap */
  width: 8px;
  background:
    linear-gradient(var(--tick) 0 0) top / 100% 1.5px no-repeat,
    linear-gradient(var(--tick) 0 0) center / 100% 1.5px no-repeat,
    linear-gradient(var(--tick) 0 0) bottom / 100% 1.5px no-repeat,
    repeating-linear-gradient(
        180deg,
        var(--tick) 0 1.5px,
        transparent 1.5px calc((100% - 1.5px) / 12)
      )
      center / 4px 100% no-repeat;
}
/* No room between the slots. */
@container dev (max-width: 350px) {
  .eq-band .scale {
    display: none;
  }
}
.eq-band .val {
  font: 700 10px / var(--label) var(--font-mono);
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
.no-cover {
  display: grid;
  place-items: center;
  aspect-ratio: 1;
  border: 1px solid color-mix(in srgb, var(--phosphor) 35%, transparent);
  border-radius: calc(4px * var(--r));
}
.bypassed {
  color: var(--ink);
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
