<script setup lang="ts">
// Rotary knob: drag vertically, scroll, or use arrow keys. 0..1.
// Clicks as it passes each detent (src/feedback). Double-click returns it to `rest`.
// With `onOff` it's a rotary switch: a quarter turn between two stops, flipped by a click too.
import { computed } from "vue";
import { feedback } from "@/feedback";

const model = defineModel<number>({ required: true });
const {
  label,
  stops,
  ticks,
  step,
  valuetext,
  centred = false,
  rest,
  onOff = false,
} = defineProps<{
  label: string;
  /** A selector switch: the knob rests only at this many (2 or more) evenly spaced positions,
   *  with a tick at each and an arrow key press or scroll notch between them. */
  stops?: number;
  /** Scale marks printed around the knob, spread over its 276° travel; 15, or one per stop. */
  ticks?: number;
  /** One arrow key press or scroll notch; 0.05, or one stop. */
  step?: number;
  /** The value as read out and in the tooltip; a percentage by default. */
  valuetext?: string;
  /** Two-sided around the middle (balance): marks the centre tick. Use an odd `ticks`. */
  centred?: boolean;
  /** Where a double-click puts the knob; none when unset. */
  rest?: number;
  /** A switch: 0 is off, 1 is on. */
  onOff?: boolean;
}>();
const positions = computed(() => (onOff ? 2 : stops));
const marks = computed(() => ticks ?? positions.value ?? 15);
const notch = computed(() => step ?? (positions.value ? 1 / (positions.value - 1) : 0.05));
const text = computed(
  () => valuetext ?? (onOff ? (model.value ? "On" : "Off") : `${Math.round(model.value * 100)}%`),
);
/** The knob's angle at `v`: 276° of travel, 90° for a switch, around straight up. */
const angle = (v: number) => (v - 0.5) * (onOff ? 90 : 276);
/** Dragging this far (px) turns it all the way. */
const reach = computed(() => (onOff ? 40 : 150));
/** Moved less than this (px), a press was a click. */
const CLICK_SLOP = 4;

const clamp = (v: number) => Math.min(1, Math.max(0, v));
function snap(v: number) {
  const n = positions.value;
  return n ? Math.round(v * (n - 1)) / (n - 1) : v;
}
let start: { y: number; v: number; dragged: boolean } | undefined;

function set(v: number) {
  const from = model.value;
  const to = snap(clamp(v));
  if (to === from) return;
  model.value = to;
  if (onOff) feedback.toggle(to > 0);
  else feedback.knob(from, to);
}
const flip = () => set(1 - model.value);

function down(e: PointerEvent) {
  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  start = { y: e.clientY, v: model.value, dragged: false };
}
function move(e: PointerEvent) {
  if (!start) return;
  const dy = start.y - e.clientY;
  start.dragged ||= Math.abs(dy) >= CLICK_SLOP;
  if (start.dragged) set(start.v + dy / reach.value);
}
function up() {
  if (onOff && start && !start.dragged) flip();
  start = undefined;
}
function wheel(e: WheelEvent) {
  if (onOff) return; // scrolling past it shouldn't switch anything
  e.preventDefault();
  set(model.value - Math.sign(e.deltaY) * notch.value);
}
function key(e: KeyboardEvent) {
  if (onOff && (e.key === "Enter" || e.key === " ")) {
    e.preventDefault();
    if (!e.repeat) flip();
    return;
  }
  const n = notch.value;
  const d = { ArrowDown: -n, ArrowLeft: -n, ArrowUp: n, ArrowRight: n }[e.key];
  if (d === undefined) return;
  e.preventDefault();
  set(model.value + d);
}
</script>

<template>
  <div
    class="knob"
    :class="{ 'on-off': onOff, stepped: positions }"
    :role="onOff ? 'switch' : 'slider'"
    tabindex="0"
    :aria-label="label"
    :aria-checked="onOff ? model > 0 : undefined"
    :aria-valuemin="onOff ? undefined : 0"
    :aria-valuemax="onOff ? undefined : 100"
    :aria-valuenow="onOff ? undefined : Math.round(model * 100)"
    :aria-valuetext="onOff ? undefined : text"
    :title="`${label} ${text}`"
    :style="{ '--a': `${angle(model)}deg` }"
    @pointerdown="down"
    @pointermove="move"
    @pointerup="up"
    @pointercancel="start = undefined"
    @wheel="wheel"
    @keydown="key"
    @dblclick="rest !== undefined && set(rest)"
  >
    <div class="ticks" aria-hidden="true">
      <span
        v-for="i in marks"
        :key="i"
        :class="{ mid: centred && i === (marks + 1) / 2 }"
        :style="{ '--t': `${angle((i - 1) / Math.max(1, marks - 1))}deg` }"
      ></span>
    </div>
    <div class="skirt">
      <div class="grip"></div>
      <div class="rotor"><div class="nub"></div></div>
      <div class="cap"></div>
    </div>
  </div>
</template>

<style scoped>
/* The smooth style; the theme's other shapes (KNOB_STYLES) are at the end.
   Two-piece molded pot: a sloping skirt with a raised, flat inner cap. Lit from
   the upper left like the keys and faders, so skirt and cap never rotate; only
   the rotor carrying the molded pointer nub turns. The colourway comes from the
   theme (--knob-*, see KNOBS in theme/theme.ts); the fallbacks are the charcoal
   pot. */
@property --a {
  syntax: "<angle>";
  inherits: true;
  initial-value: 0deg;
}
.knob {
  --size: 64px;
  --a: -138deg;
  --skirt-top: var(--knob-skirt-top, #3b3532);
  --skirt-base: var(--knob-skirt-base, #26211e);
  --skirt-edge: var(--knob-skirt-edge, #14100e);
  --skirt-hi: var(--knob-skirt-hi, rgba(255, 236, 216, 0.24));
  --skirt-lo: var(--knob-skirt-lo, rgba(0, 0, 0, 0.75));
  --cap-top: var(--knob-cap-top, #423b37);
  --cap-base: var(--knob-cap-base, #2a2421);
  --cap-hi: var(--knob-cap-hi, rgba(255, 236, 216, 0.34));
  --cap-lo: var(--knob-cap-lo, rgba(0, 0, 0, 0.75));
  --nub-bg: var(--knob-nub, #b8afa4);
  --nub-hi: var(--knob-nub-hi, rgba(255, 255, 255, 0.85));
  /* Where shadows fall, turned back by the knob's angle: for parts that turn, so the light
     stays put. */
  --x: calc(0.6 * cos(var(--a)) + 0.8 * sin(var(--a)));
  --y: calc(0.8 * cos(var(--a)) - 0.6 * sin(var(--a)));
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
  /* The slope: its upper left faces the light, its lower right is in shade. */
  background:
    radial-gradient(circle at 24% 20%, var(--skirt-hi), transparent 42%),
    linear-gradient(145deg, var(--skirt-top) 18%, var(--skirt-base) 50%, var(--skirt-edge) 82%);
  /* Rim, contact shadow, then the same long cast as the faders, longer because
     the pot stands taller. */
  --drop: calc(var(--size) * var(--lift));
  box-shadow:
    0 0 0 0.5px rgba(20, 14, 10, 0.55),
    1px 1.5px 1.5px rgba(30, 20, 12, 0.5),
    calc(0.05 * var(--drop)) calc(0.07 * var(--drop)) calc(0.07 * var(--drop)) var(--fader-cast),
    calc(0.18 * var(--drop)) calc(0.25 * var(--drop)) calc(0.17 * var(--drop)) var(--fader-cast),
    inset 0.75px 1px 0.75px var(--skirt-hi),
    inset -1px -1.5px 2.5px var(--skirt-lo);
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
    calc(1.6px * var(--x)) calc(1.6px * var(--y)) 1.5px rgba(20, 12, 6, 0.5),
    inset calc(0.8px * var(--x)) calc(0.8px * var(--y)) 0.5px var(--nub-hi);
}
.knob .cap {
  position: relative;
  width: 48%;
  height: 48%;
  border-radius: 50%;
  background: linear-gradient(145deg, var(--cap-top) 10%, var(--cap-base) 80%);
  box-shadow:
    0 0 0 0.5px rgba(20, 14, 10, 0.4),
    calc(0.02 * var(--drop)) calc(0.03 * var(--drop)) calc(0.03 * var(--drop)) rgba(20, 12, 6, 0.4),
    calc(0.05 * var(--drop)) calc(0.07 * var(--drop)) calc(0.08 * var(--drop)) rgba(20, 12, 6, 0.32),
    inset 0.75px 1px 0.5px var(--cap-hi),
    inset -0.5px -0.75px 0.75px var(--cap-lo);
  pointer-events: none;
}
.knob.on-off {
  cursor: pointer;
}
/* From stop to stop with a snap: slow off the detent, fast across, slow into the next. The
   angle itself moves, so all that depends on it (pointer, grip, shadows) turns as one. */
.knob.stepped {
  transition: --a 0.2s cubic-bezier(1, 0, 0.2, 1.23);
}
.knob.stepped :is(.rotor, .grip, .grip::before) {
  transition: none;
}
@media (prefers-reduced-motion: reduce) {
  .knob.stepped {
    transition: none;
  }
}
.knob.sm {
  --size: 40px;
}
.knob.lg {
  --size: 84px;
}
/* ---- knurled and spun: a wider cap, with the pointer inlaid in it ---- */
:root:is([data-knob="knurled"], [data-knob="spun"]) .knob .rotor {
  z-index: 1;
}
/* On the cap, so in the cap's own pointer colour. */
:root:is([data-knob="knurled"], [data-knob="spun"]) .knob .nub {
  top: 14%;
  height: 24%;
  width: 6%;
  background: var(--knob-cap-nub, #b8afa4);
  box-shadow: inset calc(0.6px * var(--x)) calc(0.6px * var(--y)) 0.5px rgba(0, 0, 0, 0.35);
}
/* ---- knurled: grooves cut in the side of the pot, which stays round ----
   The grip is a ring of grooves that turns with the knob. Each groove has a shaded and a lit
   wall. Which is which depends on where the groove is around the pot: ::before draws the half
   clockwise from the light, ::after the other half, mirrored. Their masks turn back against
   the rotation, so the light stays put. */
.knob .grip {
  --light: calc(-45deg - var(--a));
  display: none;
  position: absolute;
  inset: 0;
  border-radius: 50%;
  transform: rotate(var(--a));
  transition: transform 0.06s linear;
  pointer-events: none;
  background: repeating-conic-gradient(
    transparent 0 calc(var(--groove) * 0.25),
    rgba(0, 0, 0, var(--depth)) calc(var(--groove) * 0.5),
    transparent calc(var(--groove) * 0.75) var(--groove)
  );
}
.knob .grip::before,
.knob .grip::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: 50%;
}
.knob .grip::before {
  background: repeating-conic-gradient(
    transparent 0 calc(var(--groove) * 0.12),
    rgba(0, 0, 0, 0.5) calc(var(--groove) * 0.4),
    var(--skirt-hi) calc(var(--groove) * 0.66),
    transparent calc(var(--groove) * 0.88) var(--groove)
  );
  mask: conic-gradient(from var(--light), transparent, #000 25%, transparent 50%);
}
.knob .grip::after {
  background: repeating-conic-gradient(
    transparent 0 calc(var(--groove) * 0.12),
    var(--skirt-hi) calc(var(--groove) * 0.34),
    rgba(0, 0, 0, 0.5) calc(var(--groove) * 0.6),
    transparent calc(var(--groove) * 0.88) var(--groove)
  );
  mask: conic-gradient(from var(--light), transparent 50%, #000 75%, transparent);
}
/* Knurled: a fine, even grip around a wide, dished top. */
:root[data-knob="knurled"] .knob .grip {
  --groove: 6deg;
  --depth: 0.3;
  display: block;
}
:root[data-knob="knurled"] .knob .cap {
  width: 82%;
  height: 82%;
}
:root[data-knob="knurled"] .knob .nub {
  top: 17.5%;
  height: 22%;
}
/* The dish: lit on the side away from the light. */
:root[data-knob="knurled"] .knob .cap::after {
  content: "";
  position: absolute;
  inset: 7%;
  border-radius: 50%;
  background: linear-gradient(145deg, var(--cap-base) 15%, var(--cap-top) 90%);
  box-shadow:
    inset 0.5px 0.75px 1px rgba(0, 0, 0, 0.3),
    0.5px 0.75px 0.5px var(--cap-hi);
}
/* ---- spun and fluted: a flat metal top with a lathe's sheen ---- */
:root:is([data-knob="spun"], [data-knob="fluted"]) .knob .cap {
  --glare: color-mix(in srgb, var(--cap-top) 72%, #fff);
  --dim: color-mix(in srgb, var(--cap-base) 86%, #000);
  background:
    repeating-radial-gradient(
      circle,
      rgba(255, 255, 255, 0.05) 0 0.5px,
      rgba(0, 0, 0, 0.05) 1px 1.5px,
      rgba(255, 255, 255, 0.05) 2px
    ),
    conic-gradient(
      from -45deg,
      var(--glare),
      var(--cap-base) 11%,
      var(--dim) 24%,
      var(--cap-base) 38%,
      var(--cap-top) 50%,
      var(--cap-base) 62%,
      var(--dim) 76%,
      var(--cap-base) 89%,
      var(--glare)
    );
}
:root[data-knob="spun"] .knob .cap {
  width: 80%;
  height: 80%;
}
/* ---- fluted: a glossy Bakelite pot, with a scalloped collar between its skirt and cap ---- */
/* The gloss: a window's reflection on the upper left of the slope, and fainter ones around it. */
:root[data-knob="fluted"] .knob .skirt {
  background:
    conic-gradient(
      transparent 8deg,
      rgba(255, 255, 255, 0.16) 26deg,
      transparent 42deg 58deg,
      rgba(255, 255, 255, 0.1) 74deg 118deg,
      transparent 140deg 166deg,
      rgba(255, 255, 255, 0.09) 180deg,
      transparent 194deg 274deg,
      rgba(255, 255, 255, 0.24) 284deg,
      rgba(255, 255, 255, 0.46) 312deg,
      rgba(255, 255, 255, 0.24) 344deg,
      transparent 356deg
    ),
    linear-gradient(145deg, var(--skirt-top) 10%, var(--skirt-base) 45%, var(--skirt-edge) 85%);
}
/* The collar. Only its shape turns: the lit edge and the shadow are filters on the still parent,
   and the gradient turns back, so the light stays put. */
:root[data-knob="fluted"] .knob .grip {
  display: block;
  transform: none;
  background: none;
  filter: drop-shadow(-0.5px -0.6px 0.2px rgba(255, 255, 255, 0.42))
    drop-shadow(0.4px 0.5px 0.2px rgba(255, 255, 255, 0.14))
    drop-shadow(0 0 0.6px rgba(0, 0, 0, 0.75))
    drop-shadow(
      calc(0.02 * var(--drop)) calc(0.03 * var(--drop)) calc(0.02 * var(--drop)) rgba(0, 0, 0, 0.45)
    );
}
:root[data-knob="fluted"] .knob .grip::before {
  transform: rotate(var(--a));
  background: linear-gradient(
    calc(145deg - var(--a)),
    color-mix(in srgb, var(--skirt-top) 84%, #fff) 16%,
    var(--skirt-base) 46%,
    var(--skirt-edge) 84%
  );
  /* Eight blunt points, with a flute scooped out between each two. */
  mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Cpath d='M46.7 10.1A40 40 0 0 1 53.3 10.1Q55.6 10.2 56.8 12.2A10 10 0 0 0 71.9 18.5Q74.2 17.9 75.8 19.4A40 40 0 0 1 80.6 24.2Q82.1 25.8 81.5 28.1A10 10 0 0 0 87.8 43.2Q89.8 44.4 89.9 46.7A40 40 0 0 1 89.9 53.3Q89.8 55.6 87.8 56.8A10 10 0 0 0 81.5 71.9Q82.1 74.2 80.6 75.8A40 40 0 0 1 75.8 80.6Q74.2 82.1 71.9 81.5A10 10 0 0 0 56.8 87.8Q55.6 89.8 53.3 89.9A40 40 0 0 1 46.7 89.9Q44.4 89.8 43.2 87.8A10 10 0 0 0 28.1 81.5Q25.8 82.1 24.2 80.6A40 40 0 0 1 19.4 75.8Q17.9 74.2 18.5 71.9A10 10 0 0 0 12.2 56.8Q10.2 55.6 10.1 53.3A40 40 0 0 1 10.1 46.7Q10.2 44.4 12.2 43.2A10 10 0 0 0 18.5 28.1Q17.9 25.8 19.4 24.2A40 40 0 0 1 24.2 19.4Q25.8 17.9 28.1 18.5A10 10 0 0 0 43.2 12.2Q44.4 10.2 46.7 10.1Z'/%3E%3C/svg%3E")
    center / 100% 100% no-repeat;
}
:root[data-knob="fluted"] .knob:not(.stepped) .grip::before {
  transition: transform 0.06s linear;
}
:root[data-knob="fluted"] .knob .grip::after {
  display: none;
}
:root[data-knob="fluted"] .knob .cap {
  width: 51%;
  height: 51%;
}
/* A painted line from the cap to the rim, broken where it steps off the collar. */
:root[data-knob="fluted"] .knob .nub {
  top: 3%;
  width: 5%;
  height: 23%;
  border-radius: 1px;
  background: linear-gradient(
    var(--nub-bg) 27%,
    color-mix(in srgb, var(--nub-bg) 55%, #000) 31%,
    var(--nub-bg) 36%
  );
  box-shadow: none;
}
/* ---- bar: a flat disc with a raised bar across it to grip, and the cap as a dot on it ----
   A little smaller than the others. */
:root[data-knob="bar"] .knob .skirt {
  inset: 4.5%;
}
:root[data-knob="bar"] .knob .grip {
  display: block;
  inset: 1.5%;
  overflow: hidden;
  background: none;
}
/* The bar, its ends cut off by the disc. Of its two sloping sides, the one towards the light is
   lit and the other in shade. */
:root[data-knob="bar"] .knob .grip::before {
  --lit: max(0, var(--x));
  --shade: max(0, -1 * var(--x));
  --side: color-mix(in srgb, var(--skirt-edge) 82%, #000);
  inset: 0 33%;
  border-radius: 0;
  mask: none;
  background:
    linear-gradient(
      90deg,
      rgba(255, 255, 255, calc(0.1 + 0.3 * var(--lit))) 3%,
      transparent 5% 15%,
      rgba(255, 255, 255, calc(0.06 + 0.4 * var(--lit))) 17% 18.5%,
      transparent 20.5% 79.5%,
      rgba(255, 255, 255, calc(0.06 + 0.4 * var(--shade))) 81.5% 83%,
      transparent 85% 95%,
      rgba(255, 255, 255, calc(0.1 + 0.3 * var(--shade))) 97%
    ),
    linear-gradient(
      90deg,
      rgba(255, 255, 255, calc(0.2 * var(--lit))) 18%,
      transparent 18% 82%,
      rgba(255, 255, 255, calc(0.2 * var(--shade))) 82%
    ),
    linear-gradient(
      90deg,
      color-mix(in srgb, var(--side) calc(90% * var(--shade)), transparent) 18%,
      transparent 18% 82%,
      color-mix(in srgb, var(--side) calc(90% * var(--lit)), transparent) 82%
    ),
    color-mix(in srgb, var(--skirt-top) 92%, #fff);
  box-shadow:
    0 0 1px rgba(0, 0, 0, 0.6),
    calc(0.05 * var(--drop) * var(--x)) calc(0.05 * var(--drop) * var(--y)) calc(0.07 * var(--drop))
      rgba(0, 0, 0, 0.5);
}
:root[data-knob="bar"] .knob .grip::after {
  display: none;
}
:root[data-knob="bar"] .knob .cap {
  width: 17%;
  height: 17%;
}
:root[data-knob="bar"] .knob .nub {
  top: 3%;
  width: 4.5%;
  height: 29%;
  border-radius: 1px;
  box-shadow: none;
}
</style>
