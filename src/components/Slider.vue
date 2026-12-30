<script setup lang="ts">
// Recessed slider. Shows `value` (0..1); while dragging it follows the
// pointer and emits `change` once on release, so seeking doesn't spam the audio element;
// `input` follows the drag, for live controls (volume). `vertical` runs bottom to top.
// Touch doesn't grab on contact: a finger that lands on the slider at the start of a
// scroll must not seek. The page may pan across the slider (touch-action in tactile.css),
// which cancels the pointer; the drag starts only once the finger moves along the slider,
// and a tap without movement still jumps to where it landed.
// The handle rubs along its slot and knocks at the ends (src/feedback).
import { computed, ref } from "vue";
import { feedback } from "@/feedback";

const {
  value,
  label,
  step = 0.02,
  vertical = false,
} = defineProps<{ value: number; label: string; step?: number; vertical?: boolean }>();
const emit = defineEmits<{ change: [value: number]; input: [value: number] }>();

const el = ref<HTMLElement>();
/** What the handle's middle travels: the slider less the room for the handle at its ends. */
const rail = ref<HTMLElement>();
const thumb = ref<HTMLElement>();
const dragging = ref<number>();
/** A touch that landed but hasn't moved along the slider yet: where it started. */
let pending: { x: number; y: number } | undefined;
/** How far (px) a touch moves along the slider before it counts as a drag. */
const SLOP = 6;
const shown = computed(() => dragging.value ?? value);

/** Where the handle was grabbed, off its middle (as a value): it mustn't jump to the pointer. */
let grab = 0;

function pointerAt(e: PointerEvent) {
  const r = rail.value!.getBoundingClientRect();
  return vertical ? (r.bottom - e.clientY) / r.height : (e.clientX - r.left) / r.width;
}
function at(e: PointerEvent) {
  return Math.min(1, Math.max(0, pointerAt(e) - grab));
}
function onHandle(e: PointerEvent) {
  const r = thumb.value!.getBoundingClientRect();
  return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
}
function drag(v: number) {
  const { offsetWidth, offsetHeight } = rail.value!;
  feedback.slide(shown.value, v, vertical ? offsetHeight : offsetWidth);
  dragging.value = v;
  emit("input", v);
}
function down(e: PointerEvent) {
  el.value!.setPointerCapture(e.pointerId);
  grab = onHandle(e) ? pointerAt(e) - shown.value : 0;
  if (e.pointerType === "touch") pending = { x: e.clientX, y: e.clientY };
  else drag(at(e));
}
function move(e: PointerEvent) {
  if (pending) {
    const along = vertical ? e.clientY - pending.y : e.clientX - pending.x;
    if (Math.abs(along) < SLOP) return;
    pending = undefined;
  }
  if (dragging.value !== undefined || e.pointerType === "touch") drag(at(e));
}
function up(e: PointerEvent) {
  if (pending) {
    // A tap: jump to where it landed.
    pending = undefined;
    drag(at(e));
  }
  if (dragging.value === undefined) return;
  emit("change", dragging.value);
  dragging.value = undefined;
}
function cancel() {
  pending = undefined;
  dragging.value = undefined;
}
function key(e: KeyboardEvent) {
  const d = { ArrowLeft: -step, ArrowDown: -step, ArrowRight: step, ArrowUp: step }[e.key];
  if (d === undefined) return;
  e.preventDefault();
  emit("change", Math.min(1, Math.max(0, value + d)));
}
</script>

<template>
  <div
    ref="el"
    class="slider"
    :class="{ vertical }"
    role="slider"
    :aria-orientation="vertical ? 'vertical' : undefined"
    tabindex="0"
    :aria-label="label"
    aria-valuemin="0"
    aria-valuemax="100"
    :aria-valuenow="Math.round(shown * 100)"
    :style="{ '--v': shown }"
    @pointerdown="down"
    @pointermove="move"
    @pointerup="up"
    @pointercancel="cancel"
    @keydown="key"
  >
    <div ref="rail" class="rail">
      <div class="groove"><div class="fill"></div></div>
      <div ref="thumb" class="thumb"></div>
    </div>
  </div>
</template>
