<script setup lang="ts">
import { computed } from "vue";
import type { Id } from "@/api";
import { useSession } from "@/stores/session";

const { id, size = 160 } = defineProps<{ id?: Id; size?: number }>();
const { client } = useSession();
const src = computed(() => (id && client.value ? client.value.coverArtUrl(id, size) : undefined));
</script>

<template>
  <div class="cover">
    <!-- CORS mode, so the service worker can cache covers for offline use (src/pwa/sw.js). -->
    <img v-if="src" :src="src" alt="" loading="lazy" decoding="async" crossorigin="anonymous" />
  </div>
</template>

<style scoped>
.cover {
  background: linear-gradient(145deg, var(--second), var(--hero));
}
img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
</style>
