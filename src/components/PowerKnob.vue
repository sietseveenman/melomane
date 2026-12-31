<script setup lang="ts">
// A rotary switch with Off and On printed at its two stops: the radio's power, on the Radio page
// and in the player bar, and a station's test.
import { computed } from "vue";
import Knob from "./Knob.vue";

const { label = "Power" } = defineProps<{ label?: string; small?: boolean }>();
const on = defineModel<boolean>({ required: true });
const turn = computed({
  get: () => (on.value ? 1 : 0),
  set: (v) => (on.value = v > 0),
});
</script>

<template>
  <span class="power-knob" :class="{ small }">
    <span class="micro xs legend" aria-hidden="true">Off</span>
    <Knob v-model="turn" :label="label" on-off :class="{ sm: small }" />
    <span class="micro xs legend" aria-hidden="true">On</span>
  </span>
</template>

<style scoped>
.power-knob {
  position: relative;
}
.legend {
  position: absolute;
  top: 0;
  left: -6px;
}
.legend:last-child {
  left: auto;
  right: -6px;
}
/* Beside the small knob: above it there's no room. */
.small {
  display: flex;
  align-items: center;
  gap: 2px;
}
.small .legend {
  position: static;
  align-self: flex-start;
  margin-top: 4px;
}
/* The smallest phones: the legend stays within the Radio page's recess. */
@container dev (max-width: 360px) {
  .legend {
    left: -4px;
  }
  .legend:last-child {
    right: -4px;
  }
}
</style>
