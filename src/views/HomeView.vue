<script setup lang="ts">
// Home: your playlists and recently added albums.
import type { AlbumWithSongs, Playlist } from "@/api";
import Tile from "@/components/Tile.vue";
import { useRouter } from "vue-router";
import Icon from "@/components/Icon.vue";
import { useApi } from "@/composables/useApi";
import { shuffleLibrary } from "@/stores/playback";
import { promptNewPlaylist } from "@/stores/playlists";

const router = useRouter();
async function newPlaylist() {
  const id = await promptNewPlaylist();
  if (id) await router.push(`/playlist/${id}`);
}
const newest = useApi<AlbumWithSongs[]>(
  () => "home:newest",
  (c, signal) => c.getAlbumList2({ type: "newest", size: 18 }, { signal }),
);
const playlists = useApi<Playlist[]>(
  () => "playlists",
  (c, signal) => c.getPlaylists({ signal }),
);
</script>

<template>
  <div class="page">
    <div class="strip">
      <span class="micro ink">Whole library</span>
      <button class="pill sm" @click="shuffleLibrary">
        <Icon name="shuffle" :size="14" /> Play all (shuffled)
      </button>
    </div>

    <p v-if="newest.error.value" class="strip">
      <span class="micro hot">{{ newest.error.value }}</span>
    </p>

    <section v-if="playlists.data.value" class="module">
      <div class="plate-head">
        <span class="micro ink">
          {{ playlists.data.value.length ? "Your playlists" : "No playlists yet" }}
        </span>
        <span class="head-tools">
          <button class="pill sm" @click="newPlaylist"><Icon name="plus" :size="13" /> New</button>
          <RouterLink
            v-if="playlists.data.value.length"
            class="micro"
            :to="{ name: 'library', query: { f: 'playlists' } }"
          >
            All
          </RouterLink>
        </span>
      </div>
      <div v-if="playlists.data.value.length" class="grid-albums">
        <Tile
          v-for="p in playlists.data.value"
          :key="p.id"
          :to="`/playlist/${p.id}`"
          :cover="p.coverArt"
          :title="p.name"
          :sub="`${p.songCount} tracks`"
        />
      </div>
    </section>

    <section v-if="newest.data.value" class="module">
      <div class="plate-head">
        <span class="micro ink">Recently added</span>
        <RouterLink class="micro" :to="{ name: 'library', query: { sort: 'newest' } }">
          All
        </RouterLink>
      </div>
      <div class="grid-albums">
        <Tile
          v-for="a in newest.data.value"
          :key="a.id"
          :to="`/album/${a.id}`"
          :cover="a.coverArt"
          :title="a.name"
          :sub="a.artist"
          :favorite="a"
        />
      </div>
    </section>
  </div>
</template>

<style scoped>
.head-tools {
  display: flex;
  align-items: center;
  gap: 14px;
}
</style>
