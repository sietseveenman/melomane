<script setup lang="ts">
// The mini player's display while the radio is on: a small CRT with the visualizer, where the
// station's sound can be read, and optionally the signal beside it.
import { onBeforeUnmount, onMounted, ref } from "vue";
import { tapRadio, useRadio } from "@/stores/radio";
import ScopeView from "./now/ScopeView.vue";

defineProps<{ label?: boolean }>();

const { state, signal, visualized, searching } = useRadio();

// The mini player's two layouts are both in the page, one of them hidden: tap the audio only
// for the one on screen.
const root = ref<HTMLElement>();
const seen = ref(false);
const io = new IntersectionObserver(([e]) => (seen.value = !!e?.isIntersecting));
onMounted(() => io.observe(root.value!));
onBeforeUnmount(() => io.disconnect());
</script>

<template>
  <div ref="root" class="crt xs">
    <div class="crt-screen">
      <span v-if="label" class="micro signal" :class="state.status === 'live' ? 'ph2' : 'ph'">
        {{ signal }}
      </span>
      <ScopeView
        v-if="seen && visualized"
        :open="tapRadio"
        :playing="state.status === 'live'"
        :noise="searching"
        real
        compact
      />
    </div>
  </div>
</template>

<style scoped>
.crt {
  height: 54px;
}
.crt-screen {
  flex: 1;
  display: flex;
  align-items: center;
  min-height: 0;
  cursor: default;
}
.signal {
  flex: none;
  width: 9.5em; /* the longest signal, so the drawing beside it doesn't move */
  padding-left: 14px;
}
.crt-screen > .view {
  align-self: stretch;
}
</style>
