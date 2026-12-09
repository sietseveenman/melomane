<script setup lang="ts">
// Recessed slider. Shows `value` (0..1); while dragging it follows the
// pointer and emits `change` once on release, so seeking doesn't spam the audio element;
// `input` follows the drag, for live controls (volume). `vertical` runs bottom to top.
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
  drag(at(e));
}
function move(e: PointerEvent) {
  if (dragging.value !== undefined) drag(at(e));
}
function up() {
  if (dragging.value === undefined) return;
  emit("change", dragging.value);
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
    @pointercancel="dragging = undefined"
    @keydown="key"
  >
    <div class="groove"><div class="fill"></div></div>
    <div class="thumb"></div>
  </div>
</template>
