<script setup lang="ts">
// Recessed slider. Shows `value` (0..1); while dragging it follows the
// pointer and emits `change` once on release, so seeking doesn't spam the audio element;
// `input` follows the drag, for live controls (volume). `vertical` runs bottom to top.
// Touch doesn't grab on contact: a finger that lands on the slider at the start of a
// scroll must not seek. The page may pan across the slider (touch-action in tactile.css),
// which cancels the pointer; the drag starts only once the finger moves along the slider,
// and a tap without movement still jumps to where it landed.
import { computed, ref } from "vue";

const {
  value,
  label,
  step = 0.02,
  vertical = false,
} = defineProps<{ value: number; label: string; step?: number; vertical?: boolean }>();
const emit = defineEmits<{ change: [value: number]; input: [value: number] }>();

const el = ref<HTMLElement>();
const dragging = ref<number>();
/** A touch that landed but hasn't moved along the slider yet: where it started. */
let pending: { x: number; y: number } | undefined;
/** How far (px) a touch moves along the slider before it counts as a drag. */
const SLOP = 6;
const shown = computed(() => dragging.value ?? value);

function at(e: PointerEvent) {
  const r = el.value!.getBoundingClientRect();
  const v = vertical ? (r.bottom - e.clientY) / r.height : (e.clientX - r.left) / r.width;
  return Math.min(1, Math.max(0, v));
}
function drag(v: number) {
  dragging.value = v;
  emit("input", v);
}
function down(e: PointerEvent) {
  el.value!.setPointerCapture(e.pointerId);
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
    <div class="groove"><div class="fill"></div></div>
    <div class="thumb"></div>
  </div>
</template>
