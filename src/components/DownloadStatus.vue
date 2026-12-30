<script setup lang="ts">
// A song row's download status: a checkmark once it's on this device; while it's coming in,
// the bouncing arrow and a line drawn around the row. Goes inside a .track-pill.
import { computed, ref, useId, useTemplateRef, watch } from "vue";
import type { Id } from "@/api";
import { useDownloads } from "@/stores/downloads";
import DownloadIcon from "./DownloadIcon.vue";

const { id } = defineProps<{ id: Id }>();
const { downloadingId, isStored } = useDownloads();
const downloading = computed(() => downloadingId.value === id);

/** The song is in, but the line is still on its way round: it goes at the end of its cycle,
 * so a quick download gets a whole one too. */
const finishing = ref(false);
/** The line's gradient; unique, as two rows can have a line at once (one finishing). */
const gradient = useId();
const line = useTemplateRef<SVGRectElement>("line");
// Runs before the render that would remove the line. With reduced motion there's no
// animation to wait for.
watch(downloading, (now) => {
  finishing.value = !now && isStored(id) && !!line.value?.getAnimations().length;
});
</script>

<template>
  <svg
    v-if="downloading || (finishing && isStored(id))"
    class="draw-ring"
    aria-hidden="true"
    @animationiteration="finishing = false"
  >
    <linearGradient :id="gradient">
      <stop class="from" offset="0" />
      <stop class="to" offset="1" />
    </linearGradient>
    <rect
      ref="line"
      width="100%"
      height="100%"
      pathLength="100"
      :style="{ stroke: `url(#${gradient})` }"
    />
  </svg>
  <!-- One element for both states, so the icon can animate from one to the other. -->
  <span
    v-if="isStored(id) || downloading"
    class="dl"
    :title="isStored(id) ? 'Downloaded' : 'Downloading'"
  >
    <DownloadIcon :state="isStored(id) ? 'saved' : 'downloading'" :size="14" />
    <span class="sr-only">{{ isStored(id) ? "Downloaded" : "Downloading" }}</span>
  </span>
</template>

<style scoped>
.dl {
  position: relative; /* contains .sr-only */
  display: inline-flex;
  flex-shrink: 0;
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
</style>
