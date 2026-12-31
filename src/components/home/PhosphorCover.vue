<script setup lang="ts">
// A cover as the CRT shows it: phosphor duotone; true colour while its .crt-row is
// hovered or focused, unless `mono`.
import Cover from "@/components/Cover.vue";

defineProps<{ id?: string; size?: number; round?: boolean; mono?: boolean }>();
</script>

<template>
  <div class="ph-cover" :class="{ round, mono }">
    <Cover :id="id" :size="size ?? 120" />
  </div>
</template>

<style scoped>
.ph-cover {
  position: relative;
  aspect-ratio: 1;
  overflow: hidden;
  border-radius: calc(4px * var(--r));
  background: var(--phosphor);
  flex: none;
}
.ph-cover.round {
  border-radius: 50%;
}
.ph-cover :deep(.cover) {
  width: 100%;
  height: 100%;
  background: none;
}
.ph-cover :deep(img) {
  filter: grayscale(1) contrast(1.25) brightness(0.95);
  mix-blend-mode: multiply;
  transition:
    filter 0.2s ease,
    mix-blend-mode 0.2s;
}
/* scanlines over the picture */
.ph-cover::after {
  content: "";
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: repeating-linear-gradient(0deg, rgba(0, 0, 0, 0.22) 0 1px, transparent 1px 3px);
}
:global(.crt-row:hover) .ph-cover:not(.mono) :deep(img),
:global(.crt-row:focus-visible) .ph-cover:not(.mono) :deep(img) {
  filter: none;
  mix-blend-mode: normal;
}
</style>
