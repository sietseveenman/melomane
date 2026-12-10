<script setup lang="ts" generic="T extends string">
// A horizontal slide switch with a stop per option: the Now page's vertical play-mode
// switch (NowView .vswitch) laid on its side, the active option named underneath. A click
// cycles to the next stop (wrapping), snapping with a click pitched by stop, like the
// showcase's MOD switch (src/feedback). `on` fills the groove with the accent; `bare`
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
    :class="{ on }"
    :aria-label="`${label}: ${active.ariaLabel ?? active.label}`"
    :title="label"
    @click="cycle"
  >
    <span class="track" aria-hidden="true" :style="{ '--pos': index }">
      <span v-for="o in options" :key="o.value" class="stop"></span>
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
/* Groove, thumb and detent dots as NowView's .vswitch, turned horizontal. */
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
  outline: 2px solid var(--hero);
  outline-offset: 2px;
}
/* As tall as the toggle switch (.switch: 28px, a 20px thumb). */
.track {
  --stop: 20px;
  position: relative;
  display: flex;
  height: 28px;
  padding: 3px;
  border-radius: 999px;
  background: var(--groove);
  box-shadow: var(--inset-md);
  border: 1px solid var(--switch-edge);
  box-sizing: border-box;
  transition: background 0.2s ease;
}
.on .track {
  background: linear-gradient(90deg, var(--hero), var(--hero-dark));
  box-shadow:
    inset 2px 2px 5px rgba(0, 0, 0, 0.4),
    0 1px 0 rgba(255, 255, 255, 0.6);
}
/* The thumb slides to stop --pos (set inline). */
.track::after {
  content: "";
  position: absolute;
  top: 3px;
  left: 3px;
  width: var(--stop);
  height: var(--stop);
  border-radius: 50%;
  background: linear-gradient(145deg, #f6f4ef, #dfddd4);
  box-shadow: 2px 2px 5px rgba(45, 43, 38, 0.35);
  pointer-events: none;
  transform: translateX(calc(var(--stop) * var(--pos, 0)));
  transition: transform 0.2s var(--switch-ease);
}
.stop {
  position: relative;
  width: var(--stop);
  height: var(--stop);
}
/* A small detent dot marks each free stop. */
.stop::before {
  content: "";
  position: absolute;
  inset: 0;
  margin: auto;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: rgba(45, 43, 38, 0.25);
}
.on .stop::before {
  background: rgba(255, 255, 255, 0.45);
}
@media (prefers-reduced-motion: reduce) {
  .track::after {
    transition: none;
  }
}
</style>
