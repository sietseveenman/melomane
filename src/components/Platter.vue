<script setup lang="ts">
// Jog platter with the album cover as its label. Spins while the record turns (html.is-spinning),
// unless `still` (it shows a record other than the one playing). The default slot replaces
// the cover (Favorites' heart).
import type { Id } from "@/api";
import Cover from "./Cover.vue";

defineProps<{ coverArt?: Id; still?: boolean }>();
</script>

<template>
  <div class="platter" :class="{ still }">
    <div class="marker"></div>
    <div class="disc-face">
      <div class="label">
        <slot><Cover :id="coverArt" :size="320" /></slot>
      </div>
    </div>
  </div>
</template>
