<script setup lang="ts">
// Merged track list page for albums, playlists, Favorites and Downloads. Your own playlists have an edit mode: rename, delete, remove and reorder
// songs. Favorites has a heart for a cover and tabs for songs and
// albums; the songs can always be dragged into order (online only). Downloads has every
// song on this device.
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import type { Album, AlbumWithSongs, PlaylistWithSongs, Song } from "@/api";
import DownloadIcon from "@/components/DownloadIcon.vue";
import FavoriteSwitch from "@/components/FavoriteSwitch.vue";
import Icon from "@/components/Icon.vue";
import Platter from "@/components/Platter.vue";
import Tile from "@/components/Tile.vue";
import TrackList from "@/components/TrackList.vue";
import { useApi } from "@/composables/useApi";
import { formatTime } from "@/format";
import type { QueueSource } from "@/queue";
import { addToQueue, playList, playNext } from "@/stores/playback";
import { usePlayer } from "@/stores/player";
import { confirmAction, promptText } from "@/stores/dialog";
import { shuffleDownloads, useDownloaded } from "@/stores/downloaded";
import { pin, removeDownload, unpin, useDownloads } from "@/stores/downloads";
import { moveFavorite, setFavorite, useFavorites } from "@/stores/favorites";
import { useNetwork } from "@/stores/network";
import {
  deletePlaylist,
  isOwnPlaylist,
  movePlaylistSong,
  removeFromPlaylist,
  renamePlaylist,
} from "@/stores/playlists";

const props = defineProps<{ kind: "album" | "playlist" | "favorites" | "downloads"; id: string }>();

/** What can be downloaded as a whole: Favorites can't (yet), Downloads already is. */
const pinKind = computed(() =>
  props.kind === "album" || props.kind === "playlist" ? props.kind : undefined,
);

// Raw responses are cached under the same keys as playback.getAlbum/getPlaylist,
// so "Play from" in the track menu doesn't refetch. Favorites and downloads come from their stores.
const raw = useApi<AlbumWithSongs | PlaylistWithSongs>(
  () => (pinKind.value ? `${pinKind.value}:${props.id}` : undefined),
  (c, signal) =>
    props.kind === "album" ? c.getAlbum(props.id, { signal }) : c.getPlaylist(props.id, { signal }),
);
const { error, loading } = raw;

interface Collection {
  title: string;
  by?: string;
  byLink?: string;
  coverArt?: string;
  year?: number;
  songs: Song[];
  editable: boolean;
  /** Favorites: the favorite albums. */
  albums?: Album[];
}

const favorites = useFavorites();
const { songs: downloaded } = useDownloaded();

// Favorites' tabs (?f=albums; songs by default).
const FAV_TABS = ["songs", "albums"] as const;
const route = useRoute();
const favTab = computed(() =>
  props.kind === "favorites" && route.query.f === "albums" ? "albums" : "songs",
);

/** The album, for its favorite switch: without its songs, which the favorites list
 * (and its offline copy) doesn't need. */
const album = computed<Album | undefined>(() => {
  if (props.kind !== "album" || !raw.data.value) return undefined;
  const { song: _song, ...entry } = raw.data.value as AlbumWithSongs;
  return entry;
});
const { online } = useNetwork();

const data = computed<Collection | undefined>(() => {
  if (props.kind === "favorites") {
    return {
      title: "Favorites",
      by: "Your favorite songs and albums",
      songs: favorites.songs.value,
      albums: favorites.albums.value,
      editable: false, // reordered in place, no edit mode
    };
  }
  if (props.kind === "downloads") {
    return {
      title: "Downloads",
      by: "Every song on this device",
      songs: downloaded.value,
      editable: false,
    };
  }
  const r = raw.data.value;
  if (!r) return undefined;
  if (props.kind === "playlist") {
    const p = r as PlaylistWithSongs;
    return {
      title: p.name,
      by: p.comment || (p.owner ? `Playlist by ${p.owner}` : "Playlist"),
      coverArt: p.coverArt,
      songs: p.entry ?? [],
      editable: isOwnPlaylist(p),
    };
  }
  const a = r as AlbumWithSongs;
  return {
    title: a.name,
    by: a.displayArtist ?? a.artist,
    byLink: a.artistId ? `/artist/${a.artistId}` : undefined,
    coverArt: a.coverArt,
    year: a.year,
    songs: a.song ?? [],
    editable: false,
  };
});

const source = computed<QueueSource>(() => ({
  kind: props.kind,
  id: props.id,
  name: data.value?.title ?? "",
}));
const seconds = computed(
  () => data.value?.songs.reduce((sum, s) => sum + (s.duration ?? 0), 0) ?? 0,
);
const pad2 = (n: number) => String(n).padStart(2, "0");

const { state, player } = usePlayer();
const isThisPlaying = computed(
  () => state.value.queue.source?.id === props.id && state.value.queue.source.kind === props.kind,
);
// Edit mode (own playlists).
const router = useRouter();
const editing = ref(false);
watch(
  () => props.id,
  () => (editing.value = false),
);
async function rename() {
  const name = await promptText({
    title: "Rename playlist",
    value: data.value?.title,
    confirm: "Rename",
  });
  if (name && name !== data.value?.title) await renamePlaylist(props.id, name);
}
async function remove() {
  const ok = await confirmAction({
    title: "Delete playlist",
    text: `Delete “${data.value?.title}”? This can't be undone.`,
    confirm: "Delete",
  });
  if (!ok) return;
  if (await deletePlaylist(props.id)) {
    void unpin("playlist", props.id);
    await router.replace({ name: "library", query: { f: "playlists" } });
  }
}

// Download (pin) the album or playlist to this device; personal devices only.
const downloads = useDownloads();
const canDownload = computed(() => downloads.enabled.value && pinKind.value !== undefined);
const pinned = computed(() => pinKind.value && downloads.pinOf(pinKind.value, props.id));
const pinState = computed(() => {
  const p = pinned.value;
  if (!p) return { label: "Download", done: false };
  const { done, total } = downloads.progress(p);
  return done < total ? { label: `${done}/${total}`, done: false } : { label: "Saved", done: true };
});
/** One of this page's songs is coming in right now (not queued behind another download, or offline). */
const downloading = computed(() => {
  const id = downloads.active.value?.id;
  return id !== undefined && !pinState.value.done && !!pinned.value?.songs.some((s) => s.id === id);
});
const downloadLabel = computed(() => {
  if (!pinned.value) return "Download";
  const { label, done } = pinState.value;
  if (done) return "Downloaded. Remove download";
  return `${downloading.value ? "Downloading" : "Waiting to download"}: ${label}. Remove download`;
});
const emptyText = computed(() => {
  if (props.kind === "favorites")
    return "No favorite songs yet. Flip the heart switch on any song.";
  if (props.kind !== "downloads") return "No tracks.";
  if (!downloads.enabled.value) return "Downloads aren't available on this device.";
  return downloads.pins.value.length
    ? "Nothing has finished downloading yet."
    : "Nothing downloaded yet. Use Download on an album or playlist, or in a song's menu.";
});
async function toggleDownload() {
  const d = data.value;
  const kind = pinKind.value;
  if (!d || !kind) return;
  if (!pinned.value) {
    await pin(kind, props.id, d.title, d.songs, d.coverArt);
    return;
  }
  await removeDownload(kind, props.id, d.title);
}

function removeSong(index: number) {
  if (props.kind === "downloads") return;
  if (props.kind !== "favorites") return void removeFromPlaylist(props.id, index);
  const song = data.value?.songs[index];
  if (song) setFavorite("song", song, false);
}
function moveSong(from: number, to: number) {
  if (props.kind === "favorites") moveFavorite(from, to);
  else if (props.kind === "playlist") void movePlaylistSong(props.id, from, to);
}

function play() {
  if (isThisPlaying.value) player.toggle();
  else if (data.value) playList(data.value.songs, 0, source.value);
}
</script>

<template>
  <div class="page">
    <p v-if="error" class="strip">
      <span class="micro hot">{{ error }}</span>
    </p>
    <p v-else-if="loading && !data" class="strip"><span class="micro">Loading…</span></p>

    <div v-if="data" class="tl">
      <div class="side">
        <div class="module jog-stage">
          <div class="plate-head">
            <span class="micro hot">{{
              kind === "album"
                ? "Album // side A+B"
                : kind === "playlist"
                  ? "Playlist // mix"
                  : kind === "favorites"
                    ? "Favorites // keepers"
                    : "Downloads // on board"
            }}</span>
            <FavoriteSwitch v-if="album" kind="album" :item="album" />
          </div>
          <div class="well jog-well">
            <Platter :cover-art="data.coverArt" :still="!isThisPlaying">
              <template v-if="kind === 'favorites'" #default>
                <span class="icon-label"><Icon name="heart" :size="40" /></span>
              </template>
              <template v-else-if="kind === 'downloads'" #default>
                <span class="icon-label"><Icon name="download" :size="40" /></span>
              </template>
            </Platter>
          </div>
          <div class="crt">
            <div class="crt-screen lines">
              <h1>{{ data.title }}</h1>
              <p>
                <RouterLink v-if="data.byLink" :to="data.byLink">{{ data.by }}</RouterLink>
                <template v-else>{{ data.by }}</template>
              </p>
            </div>
            <div class="crt-cells" :style="{ '--cells': data.year ? 3 : 2 }">
              <div v-if="data.year" class="crt-cell">
                <span class="micro xs">Year</span>
                <b class="ph2">{{ data.year }}</b>
              </div>
              <div class="crt-cell">
                <span class="micro xs">Tracks</span>
                <b class="ph">{{ pad2(data.songs.length) }}</b>
              </div>
              <div class="crt-cell">
                <span class="micro xs">Time</span>
                <b class="ph">{{ formatTime(seconds) }}</b>
              </div>
            </div>
          </div>
          <div class="actions keybed" :class="{ four: canDownload || kind === 'downloads' }">
            <!-- Same keys as the now-playing transport. -->
            <button class="tile hero" :disabled="!data.songs.length" @click="play">
              <span class="disc">
                <Icon :name="isThisPlaying && state.playing ? 'pause' : 'play'" :size="20" />
              </span>
              <span class="micro xs">{{ isThisPlaying && state.playing ? "Pause" : "Play" }}</span>
            </button>
            <button class="tile" :disabled="!data.songs.length" @click="playNext(data.songs)">
              <span class="disc"><Icon name="next" :size="17" /></span>
              <span class="micro xs">Play next</span>
            </button>
            <button class="tile" :disabled="!data.songs.length" @click="addToQueue(data.songs)">
              <span class="disc"><Icon name="queue" :size="17" /></span>
              <span class="micro xs">Add to Queue</span>
            </button>
            <button
              v-if="kind === 'downloads'"
              class="tile"
              :disabled="!data.songs.length"
              @click="shuffleDownloads"
            >
              <span class="disc"><Icon name="shuffle" :size="17" /></span>
              <span class="micro xs">Shuffle</span>
            </button>
            <button
              v-if="canDownload"
              class="tile"
              :class="{ 'is-on': pinned, 'is-downloading': downloading }"
              :disabled="!data.songs.length"
              :aria-pressed="!!pinned"
              :aria-label="downloadLabel"
              @click="toggleDownload"
            >
              <!-- Keyed: going to another album mustn't animate between their states. -->
              <span class="disc">
                <DownloadIcon
                  :key="`${kind}:${id}`"
                  :state="pinState.done ? 'saved' : downloading ? 'downloading' : 'idle'"
                  :size="17"
                />
              </span>
              <span class="micro xs">{{ pinState.label }}</span>
            </button>
          </div>
          <div v-if="data.editable" class="edit-bar">
            <template v-if="editing">
              <button class="pill sm" @click="rename">Rename</button>
              <button class="pill sm" @click="remove">Delete</button>
              <button class="pill sm is-on" @click="editing = false">Done</button>
            </template>
            <button v-else class="pill sm" @click="editing = true">Edit playlist</button>
          </div>
        </div>
      </div>
      <div class="module">
        <div class="plate-head">
          <!-- Favorites: songs or albums, like the library's filter (kept in the URL). -->
          <div v-if="kind === 'favorites'" class="chips" role="tablist">
            <button
              v-for="t in FAV_TABS"
              :key="t"
              class="pill sm"
              role="tab"
              :aria-selected="favTab === t"
              :class="{ 'is-on': favTab === t }"
              @click="router.replace({ query: t === 'songs' ? {} : { f: t } })"
            >
              {{ t === "songs" ? "Songs" : "Albums" }}
              <span class="count">{{
                t === "songs" ? data.songs.length : data.albums?.length
              }}</span>
            </button>
          </div>
          <span v-else class="micro ink">Tracks</span>
        </div>
        <template v-if="favTab === 'albums'">
          <div v-if="data.albums?.length" class="grid-albums">
            <Tile
              v-for="a in data.albums"
              :key="a.id"
              :to="`/album/${a.id}`"
              :cover="a.coverArt"
              :title="a.name"
              :sub="a.artist"
            />
          </div>
          <p v-else class="micro">
            No favorite albums yet. Flip the heart switch on an album's page.
          </p>
        </template>
        <template v-else>
          <TrackList
            v-if="data.songs.length"
            :songs="data.songs"
            :source="source"
            :covers="kind !== 'album'"
            :artist="kind === 'album' ? data.by : undefined"
            :editable="editing"
            :reorderable="kind === 'favorites' && online"
            @remove="removeSong"
            @move="moveSong"
          />
          <p v-else class="micro">{{ emptyText }}</p>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.tl {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 20px;
}
@container dev (min-width: 900px) {
  .tl {
    grid-template-columns: 400px minmax(0, 1fr);
    align-items: start;
    gap: 28px;
  }
  .side {
    position: sticky;
    top: 0;
  }
  .jog-stage .platter {
    --size: 220px;
  }
}
.side {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
/* The display: title and artist like the rows on the other CRTs, but wrapping. */
.lines {
  padding: 14px;
  overflow-wrap: anywhere;
}
.lines h1 {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  line-height: 1.2;
}
.lines p {
  margin: 4px 0 0;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #8f8b80;
}
.lines a:hover,
.lines a:focus-visible {
  color: var(--phosphor);
}
/* The last cell, the time, is never cut off. */
.crt-cells {
  grid-template-columns: repeat(calc(var(--cells) - 1), minmax(0, 1fr)) minmax(max-content, 1fr);
}
.crt-cell b {
  font-variant-numeric: tabular-nums;
}
.actions {
  grid-template-columns: repeat(3, 1fr);
}
.actions.four {
  grid-template-columns: repeat(4, 1fr);
}
.actions .tile {
  padding: 14px 13px;
}
.edit-bar {
  display: flex;
  gap: 8px;
  justify-content: center;
}
.pill .count {
  margin-left: 6px;
  opacity: 0.6;
  font-family: var(--font-mono);
  font-size: 0.85em;
}
/* Favorites' and Downloads' record label: a secondary-accent label with an outlined icon. */
.icon-label {
  width: 100%;
  height: 100%;
  display: grid;
  place-items: center;
  color: var(--second-ink);
  background: radial-gradient(circle at 35% 30%, var(--second), var(--second-dark));
}
.icon-label :deep(svg) {
  width: 42%;
  height: 42%;
  transform: translateY(-18%);
}
</style>
