<script setup lang="ts">
// Library + search. Filter, sort and query live in the
// URL, so back navigation and reloads keep them.
// The Downloaded switch limits everything to what's on this device, answered from the local
// catalog (the server doesn't know what's here). Offline it's on by itself.
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import type { Album, ArtistIndex, Playlist, SearchResult3, Song } from "@/api";
import { answer, onDevice } from "@/catalog";
import Cover from "@/components/Cover.vue";
import CrtCaret from "@/components/CrtCaret.vue";
import DownloadStatus from "@/components/DownloadStatus.vue";
import Icon from "@/components/Icon.vue";
import Tile from "@/components/Tile.vue";
import { useApi } from "@/composables/useApi";
import { formatTime } from "@/format";
import { feedback } from "@/feedback";
import { useCatalog } from "@/stores/catalog";
import { useDownloads } from "@/stores/downloads";
import { useNetwork } from "@/stores/network";
import { playAlbum, shuffleLibrary } from "@/stores/playback";
import { promptNewPlaylist } from "@/stores/playlists";
import { useSearchFocus } from "@/stores/searchFocus";
import { openTrackMenu } from "@/stores/trackMenu";

type Filter = "albums" | "artists" | "playlists";
const FILTERS: Filter[] = ["albums", "artists", "playlists"];

const route = useRoute();
const router = useRouter();
const { enabled: canDownload, pins, isStored } = useDownloads();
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

// Only what's on this device. ?dl=1 is the choice while online; offline it's on unless turned
// off there (?all=1), which reconnecting forgets.
const { online } = useNetwork();
const { catalog } = useCatalog();
const onlyDownloaded = computed({
  get: () => hasDownloads.value && (online.value ? route.query.dl === "1" : !route.query.all),
  set: (on) =>
    setQuery(online.value ? { dl: on ? "1" : undefined } : { all: on ? undefined : "1" }),
});
watch(online, (on) => on && route.query.all && setQuery({ all: undefined }));
const device = computed(() =>
  onlyDownloaded.value ? onDevice(catalog.value, isStored) : undefined,
);
/** With the switch on, the answer for a useApi key from what's on this device. */
const local = <T>(key: string) => device.value && (answer(device.value, key) as T | undefined);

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
  () =>
    filter.value === "albums" && !query.value && !onlyDownloaded.value
      ? `albums:${sort.value}`
      : undefined,
  (c, signal) =>
    allAlbums((offset) =>
      c.getAlbumList2(
        { type: sort.value === "newest" ? "newest" : "alphabeticalByName", size: 500, offset },
        { signal },
      ),
    ),
);
const artists = useApi<ArtistIndex[]>(
  () =>
    filter.value === "artists" && !query.value && !onlyDownloaded.value ? "artists" : undefined,
  (c, signal) => c.getArtists({ signal }),
);
const playlists = useApi<Playlist[]>(
  () => (onlyDownloaded.value ? undefined : "playlists"),
  (c, signal) => c.getPlaylists({ signal }),
);
const search = useApi(
  () => (query.value && !onlyDownloaded.value ? `search:${query.value}` : undefined),
  (c, signal) =>
    c.search3(query.value, { songCount: 12, albumCount: 30, artistCount: 20 }, { signal }),
);

const shownAlbums = computed(() =>
  device.value ? local<Album[]>(`albums:${sort.value}`) : albums.data.value,
);
const allArtists = computed(() => {
  const list = device.value ? local<ArtistIndex[]>("artists") : artists.data.value;
  return list?.flatMap((i) => i.artist ?? []) ?? [];
});
const sortedPlaylists = computed(() =>
  [...((device.value ? local<Playlist[]>("playlists") : playlists.data.value) ?? [])].sort((a, b) =>
    sort.value === "newest" ? b.created.localeCompare(a.created) : a.name.localeCompare(b.name),
  ),
);
const matchingPlaylists = computed(() => {
  const q = query.value.toLowerCase();
  return q ? sortedPlaylists.value.filter((p) => p.name.toLowerCase().includes(q)) : [];
});
const results = computed(() =>
  device.value && query.value
    ? local<Required<SearchResult3>>(`search:${query.value}`)
    : search.data.value,
);
/** How many songs of an album or playlist are here, when that's not all: "3 of 12". */
const partial = computed(() => {
  const out = new Map<string, string>();
  const note = (id: string, here: number, total: number) =>
    here < total && out.set(id, `${here} of ${total}`);
  for (const a of device.value?.albums ?? []) note(a.id, a.song?.length ?? 0, a.songCount);
  for (const p of device.value?.playlists ?? []) note(p.id, p.entry?.length ?? 0, p.songCount);
  return out;
});
const albumSub = (a: Album) => [partial.value.get(a.id), a.artist].filter(Boolean).join(" · ");
const playlistSub = (p: Playlist) => {
  const some = partial.value.get(p.id);
  return some ? `${some} tracks` : plural(p.songCount, "track");
};
/** The switch is on and leaves nothing to show. */
const emptyDevice = computed(() => {
  if (!device.value) return undefined;
  if (!catalog.value.syncedAt) return "The library hasn't synced to this device yet";
  const shown = { albums: shownAlbums, artists: allArtists, playlists: sortedPlaylists };
  if (query.value || shown[filter.value].value?.length) return undefined;
  return `No downloaded ${filter.value}`;
});
const error = computed(
  () => albums.error.value ?? artists.error.value ?? playlists.error.value ?? search.error.value,
);

const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;
/** The search display's second line: what's shown below it, or why there's nothing. */
const readout = computed(() => {
  if (error.value) return error.value;
  if (emptyDevice.value) return emptyDevice.value;
  if (query.value) {
    const r = results.value;
    if (!r) return "Searching…";
    const found = r.song.length + r.album.length + r.artist.length + matchingPlaylists.value.length;
    if (found) return plural(found, "match", "matches");
    return `No ${onlyDownloaded.value ? "downloaded " : ""}match for “${query.value}”`;
  }
  const list = { albums, artists, playlists }[filter.value];
  if (!device.value && !list.data.value) return "Loading…";
  const shown = { albums: shownAlbums, artists: allArtists, playlists: sortedPlaylists };
  return plural(shown[filter.value].value?.length ?? 0, filter.value.slice(0, -1));
});
function clearSearch() {
  input.value = "";
  searchInput.value?.focus();
}
async function newPlaylist() {
  const id = await promptNewPlaylist();
  if (id) await router.push(`/playlist/${id}`);
}
// A song search result plays from its album.
const playSong = (s: Song) => s.albumId && playAlbum(s.albumId, s.id);
</script>

<template>
  <div class="page">
    <div class="module deck">
      <!-- The search display: what you type, and below it what the library answers. -->
      <div class="crt">
        <div class="crt-screen search">
          <label class="prompt">
            <Icon name="search" :size="20" class="ph" />
            <input
              ref="searchInput"
              v-model="input"
              class="crt-input ph"
              type="search"
              placeholder="Search library"
              autocomplete="off"
              autocapitalize="off"
              spellcheck="false"
              enterkeyhint="search"
              aria-label="Search songs, albums, artists and playlists"
            />
            <CrtCaret :field="searchInput" :text="input" />
            <button v-if="input" type="button" class="crt-tab" @click="clearSearch">Clear</button>
          </label>
          <div class="readout">
            <span class="crt-num" :class="error ? 'ph2' : 'ph'" role="status">{{ readout }}</span>
            <span v-if="onlyDownloaded" class="micro xs">On this device</span>
          </div>
        </div>
      </div>
      <div class="chip-row">
        <div v-if="!query" class="chips" role="tablist">
          <button
            v-for="f in FILTERS"
            :key="f"
            class="pill sm"
            role="tab"
            :aria-selected="filter === f"
            :class="{ 'is-on': filter === f }"
            @click="setQuery({ f: f === 'albums' ? undefined : f })"
          >
            {{ f[0]!.toUpperCase() + f.slice(1) }}
          </button>
        </div>
        <div
          v-if="!query && filter !== 'artists'"
          class="seg sort"
          :style="{ '--i': sort === 'az' ? 0 : 1 }"
        >
          <i class="puck"></i>
          <button :class="{ 'is-on': sort === 'az' }" @click="setQuery({ sort: undefined })">
            A–Z
          </button>
          <button :class="{ 'is-on': sort === 'newest' }" @click="setQuery({ sort: 'newest' })">
            Newest
          </button>
        </div>
        <button class="pill sm" @click="shuffleLibrary">
          <Icon name="shuffle" :size="14" /> Shuffle all
        </button>
        <RouterLink v-if="hasDownloads" to="/downloads" class="pill sm">
          <Icon name="download" :size="14" /> Show downloads
        </RouterLink>
        <button v-if="!query && filter === 'playlists'" class="pill sm" @click="newPlaylist">
          <Icon name="plus" :size="14" /> New playlist
        </button>
        <label v-if="hasDownloads" class="only">
          <span class="micro">Downloaded only</span>
          <input
            v-model="onlyDownloaded"
            type="checkbox"
            role="switch"
            class="switch sm"
            :class="{ 'is-on': onlyDownloaded }"
            aria-label="Only show what's downloaded"
            @change="feedback.toggle(($event.target as HTMLInputElement).checked)"
          />
        </label>
      </div>

      <!-- Browse: on the console, which is their title and keys. -->
      <template v-if="!query">
        <div v-if="filter === 'albums'" class="grid-albums">
          <Tile
            v-for="a in shownAlbums"
            :key="a.id"
            :to="`/album/${a.id}`"
            :cover="a.coverArt"
            :title="a.name"
            :sub="albumSub(a)"
            :favorite="a"
          />
        </div>
        <div v-else-if="filter === 'artists'" class="grid-albums">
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
            :sub="playlistSub(p)"
          />
        </div>
      </template>
    </div>

    <!-- Search -->
    <template v-if="query && results">
      <section v-if="results.song.length" class="module">
        <div class="plate-head">
          <span class="micro ink">Songs</span><span class="micro">{{ results.song.length }}</span>
        </div>
        <div class="list result-songs">
          <div
            v-for="s in results.song"
            :key="s.id"
            class="track-pill"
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
      <section v-if="results.album.length" class="module">
        <div class="plate-head">
          <span class="micro ink">Albums</span><span class="micro">{{ results.album.length }}</span>
        </div>
        <div class="grid-albums">
          <Tile
            v-for="a in results.album"
            :key="a.id"
            :to="`/album/${a.id}`"
            :cover="a.coverArt"
            :title="a.name"
            :sub="albumSub(a)"
            :favorite="a"
          />
        </div>
      </section>
      <section v-if="results.artist.length" class="module">
        <div class="plate-head">
          <span class="micro ink">Artists</span
          ><span class="micro">{{ results.artist.length }}</span>
        </div>
        <div class="grid-albums">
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
      <section v-if="matchingPlaylists.length" class="module">
        <div class="plate-head">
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
            :sub="playlistSub(p)"
          />
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.search {
  display: flex;
  flex-direction: column;
}
.search:focus-within {
  border-color: var(--phosphor);
}
.prompt {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 56px;
  padding: 0 14px;
  cursor: text;
}
.prompt > :not(input) {
  flex: none;
}
.crt-input {
  flex: 1;
  min-width: 0;
  appearance: none;
}
/* Unlit: no glow of its own, so it stays sharp. */
.crt-input::placeholder {
  text-shadow: none;
}
/* The Clear key does this. */
.crt-input::-webkit-search-cancel-button {
  display: none;
}
.readout {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 12px;
  padding: 8px 14px 10px;
  border-top: 1px dashed color-mix(in srgb, var(--phosphor) 25%, transparent);
  text-transform: uppercase;
}
.readout > :first-child {
  min-width: 0;
  overflow-wrap: anywhere;
}
.readout > .micro {
  flex: none;
}
.chip-row {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
/* Puck under the active option: options are equal width (grid 1fr). */
.sort {
  min-width: 190px;
}
.only {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-left: auto;
  cursor: pointer;
}
.only .switch {
  appearance: none;
  margin: 0;
}
.only .switch:focus-visible {
  outline: 2px solid var(--hero-mark);
  outline-offset: 2px;
}
.sort .puck {
  left: calc(4px + var(--i) * (100% - 8px) / 2);
  width: calc((100% - 8px) / 2);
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
</style>
