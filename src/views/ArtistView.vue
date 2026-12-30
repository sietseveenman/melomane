<script setup lang="ts">
// Artist page: name and albums. (Not mocked; built from the library kit.)
import type { ArtistWithAlbums } from "@/api";
import Cover from "@/components/Cover.vue";
import Tile from "@/components/Tile.vue";
import { useApi } from "@/composables/useApi";

const props = defineProps<{ id: string }>();

const { data, error, loading } = useApi<ArtistWithAlbums>(
  () => `artist:${props.id}`,
  (c, signal) => c.getArtist(props.id, { signal }),
);
</script>

<template>
  <div class="page">
    <p v-if="error" class="strip">
      <span class="micro hot">{{ error }}</span>
    </p>
    <p v-else-if="loading && !data" class="strip"><span class="micro">Loading…</span></p>

    <template v-if="data">
      <div class="module">
        <div class="plate-head">
          <span class="micro hot">Artist</span>
          <span class="micro">
            {{ data.album?.length ?? 0 }} album{{ data.album?.length === 1 ? "" : "s" }}
          </span>
        </div>
        <div class="head">
          <Cover :id="data.coverArt" :size="300" class="avatar-cover" />
          <h1 class="title-xl">{{ data.name }}</h1>
        </div>
        <div class="grid-albums">
          <Tile
            v-for="a in [...(data.album ?? [])].sort((x, y) => (y.year ?? 0) - (x.year ?? 0))"
            :key="a.id"
            :to="`/album/${a.id}`"
            :cover="a.coverArt"
            :title="a.name"
            :sub="a.year ? String(a.year) : undefined"
          />
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.head {
  display: flex;
  align-items: center;
  gap: 18px;
}
.head h1 {
  min-width: 0;
  overflow-wrap: anywhere;
}
.avatar-cover {
  width: 96px;
  border-radius: 50%;
}
</style>
