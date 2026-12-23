<script setup lang="ts">
// A song row's download status: a checkmark once it's on this device; while it's coming in,
// the bouncing arrow and a line drawn around the row. Goes inside a .track-pill, which needs
// `is-downloading` for the line.
import type { Id } from "@/api";
import { useDownloads } from "@/stores/downloads";
import DownloadIcon from "./DownloadIcon.vue";

defineProps<{ id: Id }>();
const { downloadingId, isStored } = useDownloads();
</script>

<template>
  <svg v-if="id === downloadingId" class="draw-ring" aria-hidden="true">
    <rect width="100%" height="100%" pathLength="100" />
  </svg>
  <!-- One element for both states, so the icon can animate from one to the other. -->
  <span
    v-if="isStored(id) || id === downloadingId"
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
