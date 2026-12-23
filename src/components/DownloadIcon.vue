<script setup lang="ts">
// Download status: an arrow above a tray line. The arrow bounces while downloading; once
// saved it's drawn out into the tray and a checkmark is drawn on the line in its place (and
// back, when a download is removed). These are transitions, so only a change of state
// animates: an icon that appears already saved just shows its checkmark.
export type DownloadState = "idle" | "downloading" | "saved";

const { state, size = 18 } = defineProps<{ state: DownloadState; size?: number }>();
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2.2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    :class="state"
  >
    <g class="arrow">
      <path pathLength="1" d="M12 4V15" />
      <path pathLength="1" d="M7 10L12 15L17 10" />
    </g>
    <path class="check" pathLength="1" d="M6 9.5L10.5 14L18 5" />
    <path d="M5 20H19" />
  </svg>
</template>

<style scoped>
/* One dash as long as the path (pathLength 1). Shifted a bit further than its length it's
   hidden entirely, round caps included. */
.arrow path,
.check {
  stroke-dasharray: 1.1 3;
}
/* Leaving is quick and immediate; what replaces it waits for that. */
.arrow path {
  stroke-dashoffset: 0;
  transition: stroke-dashoffset 0.25s ease-out 0.18s;
}
.check {
  stroke-dashoffset: 1.3;
  transition: stroke-dashoffset 0.2s ease-in;
}
.saved .arrow path {
  stroke-dashoffset: -1.3;
  transition: stroke-dashoffset 0.2s ease-in;
}
.saved .check {
  stroke-dashoffset: 0;
  transition: stroke-dashoffset 0.4s ease-out 0.18s;
}
@keyframes download-bounce {
  from {
    transform: translateY(-2px);
  }
  to {
    transform: translateY(2px);
  }
}
@media (prefers-reduced-motion: no-preference) {
  .downloading .arrow {
    animation: download-bounce 0.45s ease-in-out infinite alternate;
  }
}
@media (prefers-reduced-motion: reduce) {
  .arrow path,
  .check,
  .saved .arrow path,
  .saved .check {
    transition: none;
  }
}
</style>
