<script setup lang="ts">
// Library + search. Filter, sort and query live in the
// URL, so back navigation and reloads keep them.
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import type { Album, ArtistIndex, Playlist, Song } from "@/api";
import Cover from "@/components/Cover.vue";
import DownloadStatus from "@/components/DownloadStatus.vue";
import Icon from "@/components/Icon.vue";
import Tile from "@/components/Tile.vue";
import { useApi } from "@/composables/useApi";
import { formatTime } from "@/format";
import { useDownloads } from "@/stores/downloads";
import { playAlbum, shuffleLibrary } from "@/stores/playback";
import { promptNewPlaylist } from "@/stores/playlists";
import { useSearchFocus } from "@/stores/searchFocus";
import { openTrackMenu } from "@/stores/trackMenu";

type Filter = "albums" | "artists" | "playlists";
const FILTERS: Filter[] = ["albums", "artists", "playlists"];

const route = useRoute();
const router = useRouter();
const { enabled: canDownload, pins, downloadingId } = useDownloads();
const hasDownloads = computed(() => canDownload.value && pins.value.length > 0);
const searchInput = ref<HTMLInputElement>();
useSearchFocus(searchInput);

const filter = computed<Filter>(() =>
  FILTERS.includes(route.query.f as Filter) ? (route.query.f as Filter) : "albums",
);
const sort = computed(() => (route.query.sort === "newest" ? "newest" : "az"));
const query = computed(() => (typeof route.query.q === "string" ? route.query.q : ""));

function setQuery(patch: Record<string, string | undefined>) {
  void router.replace({ query: { ...route.query, ...patch } });
}

// Debounce typing into the URL (and so into search requests).
const input = ref(query.value);
watch(query, (q) => (input.value = q));
let timer: ReturnType<typeof setTimeout> | undefined;
watch(input, (q) => {
  clearTimeout(timer);
  timer = setTimeout(() => setQuery({ q: q.trim() || undefined }), 250);
});

// Album lists: up to 500 per request; a family library fits in one or two pages.
async function allAlbums(load: (offset: number) => Promise<Album[]>): Promise<Album[]> {
  const out: Album[] = [];
  for (let offset = 0; ; offset += 500) {
    const page = await load(offset);
    out.push(...page);
    if (page.length < 500) return out;
  }
}

const albums = useApi<Album[]>(
  () => (filter.value === "albums" && !query.value ? `albums:${sort.value}` : undefined),
  (c, signal) =>
    allAlbums((offset) =>
      c.getAlbumList2(
        { type: sort.value === "newest" ? "newest" : "alphabeticalByName", size: 500, offset },
        { signal },
      ),
    ),
);
const artists = useApi<ArtistIndex[]>(
  () => (filter.value === "artists" && !query.value ? "artists" : undefined),
  (c, signal) => c.getArtists({ signal }),
);
const playlists = useApi<Playlist[]>(
  () => "playlists",
  (c, signal) => c.getPlaylists({ signal }),
);
const search = useApi(
  () => (query.value ? `search:${query.value}` : undefined),
  (c, signal) =>
    c.search3(query.value, { songCount: 12, albumCount: 30, artistCount: 20 }, { signal }),
);

const allArtists = computed(() => artists.data.value?.flatMap((i) => i.artist ?? []) ?? []);
const sortedPlaylists = computed(() =>
  [...(playlists.data.value ?? [])].sort((a, b) =>
    sort.value === "newest" ? b.created.localeCompare(a.created) : a.name.localeCompare(b.name),
  ),
);
const matchingPlaylists = computed(() => {
  const q = query.value.toLowerCase();
  return q ? sortedPlaylists.value.filter((p) => p.name.toLowerCase().includes(q)) : [];
});
const results = computed(() => search.data.value);
const noResults = computed(
  () =>
    results.value &&
    !results.value.song.length &&
    !results.value.album.length &&
    !results.value.artist.length &&
    !matchingPlaylists.value.length,
);
const error = computed(
  () => albums.error.value ?? artists.error.value ?? playlists.error.value ?? search.error.value,
);

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
async function newPlaylist() {
  const id = await promptNewPlaylist();
  if (id) await router.push(`/playlist/${id}`);
}
// A song search result plays from its album.
const playSong = (s: Song) => s.albumId && playAlbum(s.albumId, s.id);
</script>

<template>
  <div class="page">
    <div class="lib-head">
      <div class="title-row">
        <div>
          <div class="micro">Search your library</div>
          <h1 class="title-xl">Library</h1>
        </div>
        <div class="chips head-actions">
          <RouterLink v-if="hasDownloads" to="/downloads" class="pill">
            <Icon name="download" :size="14" /> Downloads
          </RouterLink>
          <button class="pill" @click="shuffleLibrary">
            <Icon name="shuffle" :size="14" /> Shuffle all
          </button>
        </div>
      </div>
      <label class="field lg">
        <Icon name="search" :size="17" />
        <input
          ref="searchInput"
          v-model="input"
          type="search"
          placeholder="Songs, albums, artists, playlists"
          autocomplete="off"
          aria-label="Search the library"
        />
      </label>
      <div v-if="!query" class="chip-row">
        <div class="chips" role="tablist">
          <button
            v-for="f in FILTERS"
            :key="f"
            class="pill"
            role="tab"
            :aria-selected="filter === f"
            :class="{ 'is-on': filter === f }"
            @click="setQuery({ f: f === 'albums' ? undefined : f })"
          >
            {{ f[0]!.toUpperCase() + f.slice(1) }}
          </button>
        </div>
        <button v-if="filter === 'playlists'" class="pill new" @click="newPlaylist">
          <Icon name="plus" :size="14" /> New playlist
        </button>
        <div v-if="filter !== 'artists'" class="seg sort" :style="{ '--i': sort === 'az' ? 0 : 1 }">
          <i class="puck"></i>
          <button :class="{ 'is-on': sort === 'az' }" @click="setQuery({ sort: undefined })">
            A–Z
          </button>
          <button :class="{ 'is-on': sort === 'newest' }" @click="setQuery({ sort: 'newest' })">
            Newest
          </button>
        </div>
      </div>
    </div>

    <p v-if="error" class="micro hot">{{ error }}</p>

    <!-- Browse -->
    <template v-if="!query">
      <div v-if="filter === 'albums'" class="grid-albums">
        <Tile
          v-for="a in albums.data.value"
          :key="a.id"
          :to="`/album/${a.id}`"
          :cover="a.coverArt"
          :title="a.name"
          :sub="a.artist"
          :favorite="a"
        />
      </div>
      <div v-else-if="filter === 'artists'" class="artist-grid">
        <Tile
          v-for="a in allArtists"
          :key="a.id"
          :to="`/artist/${a.id}`"
          :cover="a.coverArt"
          :title="a.name"
          :sub="a.albumCount === undefined ? undefined : plural(a.albumCount, 'album')"
          round
        />
      </div>
      <div v-else class="grid-albums">
        <Tile
          v-for="p in sortedPlaylists"
          :key="p.id"
          :to="`/playlist/${p.id}`"
          :cover="p.coverArt"
          :title="p.name"
          :sub="plural(p.songCount, 'track')"
        />
      </div>
    </template>

    <!-- Search -->
    <template v-else-if="results">
      <section v-if="results.song.length" class="group">
        <div class="section-head">
          <span class="micro ink">Songs</span><span class="micro">{{ results.song.length }}</span>
        </div>
        <div class="result-songs">
          <div
            v-for="s in results.song"
            :key="s.id"
            class="track-pill"
            :class="{ 'is-downloading': s.id === downloadingId }"
            role="button"
            tabindex="0"
            @click="playSong(s)"
            @keydown.enter.self="playSong(s)"
          >
            <Cover :id="s.coverArt" :size="80" />
            <span class="t">
              <b class="ellipsis">{{ s.title }}</b>
              <span class="micro xs ellipsis">{{ s.artist }} · from {{ s.album }}</span>
            </span>
            <DownloadStatus :id="s.id" />
            <span class="dur">{{ formatTime(s.duration ?? 0) }}</span>
            <button
              class="more"
              :aria-label="`More for ${s.title}`"
              @click.stop="openTrackMenu(s, $event)"
            >
              <Icon name="more" />
            </button>
          </div>
        </div>
      </section>
      <section v-if="results.album.length" class="group">
        <div class="section-head">
          <span class="micro ink">Albums</span><span class="micro">{{ results.album.length }}</span>
        </div>
        <div class="grid-albums">
          <Tile
            v-for="a in results.album"
            :key="a.id"
            :to="`/album/${a.id}`"
            :cover="a.coverArt"
            :title="a.name"
            :sub="a.artist"
            :favorite="a"
          />
        </div>
      </section>
      <section v-if="results.artist.length" class="group">
        <div class="section-head">
          <span class="micro ink">Artists</span
          ><span class="micro">{{ results.artist.length }}</span>
        </div>
        <div class="artist-grid">
          <Tile
            v-for="a in results.artist"
            :key="a.id"
            :to="`/artist/${a.id}`"
            :cover="a.coverArt"
            :title="a.name"
            round
          />
        </div>
      </section>
      <section v-if="matchingPlaylists.length" class="group">
        <div class="section-head">
          <span class="micro ink">Playlists</span>
          <span class="micro">{{ matchingPlaylists.length }}</span>
        </div>
        <div class="grid-albums">
          <Tile
            v-for="p in matchingPlaylists"
            :key="p.id"
            :to="`/playlist/${p.id}`"
            :cover="p.coverArt"
            :title="p.name"
            :sub="plural(p.songCount, 'track')"
          />
        </div>
      </section>
      <div v-if="noResults" class="well empty">
        <span class="micro">No match for “{{ query }}”</span>
      </div>
    </template>
  </div>
</template>

<style scoped>
.lib-head {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.title-row {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 14px;
}
.head-actions {
  justify-content: flex-end;
}
.field input {
  flex: 1;
  min-width: 0;
}
.chip-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
/* Puck under the active option: options are equal width (grid 1fr). */
.sort {
  min-width: 190px;
}
.new {
  margin-left: auto;
}
.sort .puck {
  left: calc(4px + var(--i) * (100% - 8px) / 2);
  width: calc((100% - 8px) / 2);
}
.group + .group {
  margin-top: 26px;
}
.artist-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: 16px;
}
.result-songs {
  display: grid;
  gap: 10px;
}
@container dev (min-width: 900px) {
  .result-songs {
    grid-template-columns: 1fr 1fr;
  }
}
.result-songs .cover {
  width: 40px;
  border-radius: 6px;
}
.t {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
}
.more {
  border: 0;
  background: none;
}
.empty {
  padding: 28px;
  text-align: center;
}
</style>
