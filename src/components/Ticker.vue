<script setup lang="ts">
// A line of text that runs to its end and back when it doesn't fit, like a car radio's display.
// With less motion asked for, it ends in an ellipsis instead.
import { onBeforeUnmount, onMounted, ref, watch } from "vue";

const { text } = defineProps<{ text: string }>();

/** How fast it runs (px/s). */
const SPEED = 30;

const root = ref<HTMLElement>();
const line = ref<HTMLElement>();
/** How much doesn't fit (px). */
const over = ref(0);
function measure() {
  if (root.value && line.value) over.value = line.value.scrollWidth - root.value.clientWidth;
}
const sizes = new ResizeObserver(measure);
onMounted(() => sizes.observe(root.value!));
onBeforeUnmount(() => sizes.disconnect());
watch(() => text, measure, { flush: "post" });
</script>

<template>
  <span ref="root" class="ticker" :title="text">
    <span
      ref="line"
      class="line"
      :class="{ runs: over > 1 }"
      :style="{ '--over': `${-over}px`, '--time': `${over / SPEED + 4}s` }"
      >{{ text }}</span
    >
  </span>
</template>

<style scoped>
.ticker {
  display: block;
  min-width: 0;
  overflow: hidden;
}
.line {
  display: block;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
@media (prefers-reduced-motion: no-preference) {
  .line.runs {
    overflow: visible;
    animation: run var(--time) linear infinite alternate;
  }
}
/* It rests at both ends; alternating doubles that. */
@keyframes run {
  0%,
  15% {
    transform: none;
  }
  85%,
  100% {
    transform: translateX(var(--over));
  }
}
</style>
