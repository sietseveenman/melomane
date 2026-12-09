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
    <p v-if="error" class="micro hot">{{ error }}</p>
    <p v-else-if="loading && !data" class="micro">Loading…</p>

    <template v-if="data">
      <div class="head">
        <Cover :id="data.coverArt" :size="300" class="avatar-cover" />
        <div>
          <div class="micro">Artist</div>
          <h1 class="title-xl">{{ data.name }}</h1>
          <div class="micro">
            {{ data.album?.length ?? 0 }} album{{ data.album?.length === 1 ? "" : "s" }}
          </div>
        </div>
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
    </template>
  </div>
</template>

<style scoped>
.head {
  display: flex;
  align-items: center;
  gap: 18px;
}
.avatar-cover {
  width: 96px;
  border-radius: 50%;
}
</style>
