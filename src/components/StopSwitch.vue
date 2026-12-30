<script setup lang="ts" generic="T extends string">
// A horizontal slide switch with a stop per option: the Now page's vertical play-mode
// switch (NowView .vswitch) laid on its side, the active option named underneath. A click
// cycles to the next stop (wrapping), snapping with a click pitched by stop, like the
// showcase's MOD switch (src/feedback). `on` darkens the slot and lights the first (off) stop; `bare`
// leaves the label out (the stop is still named to screen readers).
import { computed } from "vue";
import { feedback } from "@/feedback";

const model = defineModel<T>({ required: true });
const { options, label, on, bare } = defineProps<{
  options: readonly { value: T; label: string; ariaLabel?: string }[];
  label: string;
  on?: boolean;
  bare?: boolean;
}>();

const index = computed(() =>
  Math.max(
    0,
    options.findIndex((o) => o.value === model.value),
  ),
);
const active = computed(() => options[index.value]!);

function cycle() {
  const next = (index.value + 1) % options.length;
  model.value = options[next]!.value;
  feedback.snap(0.9 + next * 0.15);
}
</script>

<template>
  <button
    type="button"
    class="stop-switch"
    data-sfx="off"
    :aria-label="`${label}: ${active.ariaLabel ?? active.label}`"
    :title="label"
    @click="cycle"
  >
    <span
      class="track slot"
      :class="{ 'is-on': on }"
      aria-hidden="true"
      :style="{ '--pos': index }"
    >
      <span v-for="(o, i) in options" :key="o.value" class="stop" :class="{ off: i === 0 }"></span>
    </span>
    <!-- Every label in one cell, only the active one shown: the widest keeps the width, so
         the track doesn't shift as the label changes. -->
    <span v-if="!bare" class="labels">
      <span v-for="(o, i) in options" :key="o.value" class="micro" :class="{ shown: i === index }">
        {{ o.label }}
      </span>
    </span>
  </button>
</template>

<style scoped>
/* The slot, its disc and detent dots are the kit's (.slot in tactile.css). */
.stop-switch {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 4px;
  background: none;
  border: 0;
  border-radius: 12px;
  color: inherit;
  font: inherit;
  cursor: pointer;
  flex-shrink: 0;
}
.labels {
  display: grid;
  justify-items: center;
}
.labels > * {
  grid-area: 1 / 1;
  visibility: hidden;
}
.labels > .shown {
  visibility: visible;
}
.stop-switch:focus-visible {
  outline: 2px solid var(--hero-mark);
  outline-offset: 2px;
}
/* As tall as the toggle switch (.switch: 28px, a 20px thumb). */
.track {
  --stop: 20px;
  display: flex;
  height: 28px;
  padding: 1px;
}
/* The thumb slides to stop --pos (set inline). */
.track::after {
  transform: translateX(calc(var(--stop) * var(--pos, 0)));
}
</style>
