<script setup lang="ts">
// Rotary knob: drag vertically, scroll, or use arrow keys. 0..1.
// Clicks as it passes each detent (src/feedback). Double-click returns it to `rest`.
import { computed } from "vue";
import { feedback } from "@/feedback";

const model = defineModel<number>({ required: true });
const {
  label,
  ticks = 15,
  step = 0.05,
  valuetext,
  centred = false,
  rest,
} = defineProps<{
  label: string;
  /** Scale marks printed around the knob, spread over its 276° travel. */
  ticks?: number;
  /** One arrow key press or scroll notch. */
  step?: number;
  /** The value as read out and in the tooltip; a percentage by default. */
  valuetext?: string;
  /** Two-sided around the middle (balance): marks the centre tick. Use an odd `ticks`. */
  centred?: boolean;
  /** Where a double-click puts the knob; none when unset. */
  rest?: number;
}>();
const text = computed(() => valuetext ?? `${Math.round(model.value * 100)}%`);

const clamp = (v: number) => Math.min(1, Math.max(0, v));
let start: { y: number; v: number } | undefined;

function set(v: number) {
  const from = model.value;
  const to = clamp(v);
  if (to === from) return;
  model.value = to;
  feedback.knob(from, to);
}

function down(e: PointerEvent) {
  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  start = { y: e.clientY, v: model.value };
}
function move(e: PointerEvent) {
  if (start) set(start.v + (start.y - e.clientY) / 150);
}
function wheel(e: WheelEvent) {
  set(model.value - Math.sign(e.deltaY) * step);
}
function key(e: KeyboardEvent) {
  const d = { ArrowDown: -step, ArrowLeft: -step, ArrowUp: step, ArrowRight: step }[e.key];
  if (d === undefined) return;
  e.preventDefault();
  set(model.value + d);
}
</script>

<template>
  <div
    class="knob"
    role="slider"
    tabindex="0"
    :aria-label="label"
    aria-valuemin="0"
    aria-valuemax="100"
    :aria-valuenow="Math.round(model * 100)"
    :aria-valuetext="text"
    :title="`${label} ${text}`"
    :style="{ '--a': `${-138 + model * 276}deg` }"
    @pointerdown="down"
    @pointermove="move"
    @pointerup="start = undefined"
    @pointercancel="start = undefined"
    @wheel.prevent="wheel"
    @keydown="key"
    @dblclick="rest !== undefined && set(rest)"
  >
    <div class="ticks" aria-hidden="true">
      <span
        v-for="i in ticks"
        :key="i"
        :class="{ mid: centred && i === (ticks + 1) / 2 }"
        :style="{ '--t': `${-138 + ((i - 1) * 276) / Math.max(1, ticks - 1)}deg` }"
      ></span>
    </div>
    <div class="skirt">
      <div class="rotor"><div class="nub"></div></div>
      <div class="cap"></div>
    </div>
  </div>
</template>

<style scoped>
/* Two-piece molded pot: a skirt with a raised inner cap. Skirt and cap never
   rotate (light comes from a fixed direction); only the rotor carrying the
   molded pointer nub turns. The colourway comes from the theme (--knob-*, see
   KNOBS in theme/theme.ts); the fallbacks are the charcoal pot. */
.knob {
  --size: 64px;
  --a: -138deg;
  --skirt-top: var(--knob-skirt-top, #32353a);
  --skirt-base: var(--knob-skirt-base, #1f2125);
  --skirt-edge: var(--knob-skirt-edge, #121316);
  --skirt-hi: var(--knob-skirt-hi, rgba(255, 255, 255, 0.22));
  --skirt-lo: var(--knob-skirt-lo, rgba(0, 0, 0, 0.75));
  --cap-top: var(--knob-cap-top, #3a3d42);
  --cap-base: var(--knob-cap-base, #202226);
  --cap-hi: var(--knob-cap-hi, rgba(255, 255, 255, 0.28));
  --nub-bg: var(--knob-nub, #adb0b6);
  --nub-hi: var(--knob-nub-hi, rgba(255, 255, 255, 0.85));
  /* Scale ticks printed on the panel around the skirt. */
  --tick-gap: max(3.5px, calc(var(--size) * 0.07));
  --tick-len: calc(var(--size) * 0.1);
  --tick-reach: calc(var(--tick-gap) + var(--tick-len));
  /* Room for the ticks; the bottom stays clear (the scale ends at ±138°). */
  margin: var(--tick-reach) var(--tick-reach) 0;
  width: var(--size);
  height: var(--size);
  border-radius: 50%;
  position: relative;
  cursor: ns-resize;
  touch-action: none;
  flex-shrink: 0;
}
/* Pressing squeezes the pot, not the ticks printed around it. */
.knob .skirt {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: radial-gradient(
    circle at 38% 30%,
    var(--skirt-top),
    var(--skirt-base) 72%,
    var(--skirt-edge) 100%
  );
  box-shadow:
    calc(3px * var(--relief)) calc(9px * var(--relief)) calc(13px * var(--relief))
      rgba(0, 0, 0, 0.32),
    calc(1px * var(--relief)) calc(3px * var(--relief)) calc(5px * var(--relief))
      rgba(0, 0, 0, 0.24),
    inset 0 1.5px 1px var(--skirt-hi),
    inset 0 -2px 3px var(--skirt-lo);
  transition: transform 0.08s ease;
}
.knob:active .skirt {
  transform: scale(0.985);
}
.knob .ticks {
  translate: transform3d(0, 0, 0);
  position: absolute;
  inset: calc(-1 * var(--tick-reach));
  pointer-events: none;
}
.knob .ticks span {
  --w: max(1.5px, calc(var(--size) * 0.03));
  position: absolute;
  top: 0;
  left: calc(50% - var(--w) / 2);
  width: var(--w);
  height: var(--tick-len);
  border-radius: var(--w);
  background: var(--muted);
  opacity: 0.3;
  transform-origin: 50% calc(var(--size) / 2 + var(--tick-reach));
  transform: rotate(var(--t));
}
.knob .ticks span.mid {
  opacity: 0.75;
}
.knob .rotor {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  transform: rotate(var(--a));
  transition: transform 0.06s linear;
  pointer-events: none;
}
.knob .nub {
  position: absolute;
  top: 10%;
  left: 50%;
  transform: translateX(-50%);
  width: 8%;
  height: 19%;
  border-radius: 10px;
  background: var(--nub-bg);
  box-shadow:
    1px 2px 3px rgba(0, 0, 0, 0.36),
    inset 0 1px 0.5px var(--nub-hi);
}
.knob .cap {
  position: relative;
  width: 48%;
  height: 48%;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, var(--cap-top), var(--cap-base) 78%);
  box-shadow:
    calc(2px * var(--relief)) calc(5px * var(--relief)) calc(7px * var(--relief)) rgba(0, 0, 0, 0.3),
    0 1px 2px rgba(0, 0, 0, 0.24),
    inset 0 1.2px 1px var(--cap-hi),
    inset 0 -1.2px 1.5px var(--skirt-lo);
  pointer-events: none;
}
.knob.sm {
  --size: 40px;
}
.knob.lg {
  --size: 84px;
}
</style>
