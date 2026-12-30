<script setup lang="ts">
// Track menu: a numpad of icon keys under the song. Play next, add to queue, add to playlist;
// go to album/artist, download; and along the bottom play from its album (the wide key) or
// from a playlist that contains it. Every key keeps its place: one that doesn't apply is
// disabled. Keys that need a choice swap the numpad for a list. Bottom sheet on phones,
// popover on desktop.
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import type { Playlist } from "@/api";
import {
  addToQueue,
  playAlbum,
  playlistsContaining,
  playNext,
  playPlaylist,
} from "@/stores/playback";
import { useApi } from "@/composables/useApi";
import {
  addToPlaylist,
  isOwnPlaylist,
  promptNewPlaylist,
  refreshPlaylists,
} from "@/stores/playlists";
import { pin, removeDownload, unpin, useDownloads } from "@/stores/downloads";
import type { Pin } from "@/offline/pins";
import { closeTrackMenu, useTrackMenu } from "@/stores/trackMenu";
import Cover from "./Cover.vue";
import DownloadIcon from "./DownloadIcon.vue";
import Icon from "./Icon.vue";

const { state } = useTrackMenu();
const router = useRouter();
const route = useRoute();
const menu = ref<HTMLElement>();
const playlists = ref<Playlist[]>();

const song = computed(() => state.value?.song);
const downloads = useDownloads();
/** The song's own download, and downloaded albums and playlists it came with: each is
 * removable as a whole. */
const songPins = computed(() =>
  downloads.enabled.value
    ? downloads.pins.value.filter((p) => p.songs.some((s) => s.id === song.value?.id))
    : [],
);
const canDownload = computed(
  () => downloads.enabled.value && !!song.value && !downloads.isStored(song.value.id),
);
const downloadState = computed(() => {
  const id = song.value?.id;
  if (id === undefined) return "idle";
  if (downloads.isStored(id)) return "saved";
  return downloads.downloadingId.value === id ? "downloading" : "idle";
});
const downloadLabel = computed(() => {
  const [first, ...rest] = songPins.value;
  if (!first) return "Download";
  if (rest.length) return "Remove download…";
  return first.kind === "song" ? "Remove download" : `Remove downloaded ${first.kind}`;
});

/** The list shown instead of the numpad. */
const picking = ref<"add" | "play" | "downloads">();
const PICK_TITLES = {
  add: "Add to playlist",
  play: "Play from playlist",
  downloads: "Remove download",
};
/** Album link, unless we're already on that album's page. */
const albumLink = computed(() => {
  const id = song.value?.albumId;
  return id && route.path !== `/album/${id}` ? `/album/${id}` : undefined;
});

watch(song, async (s) => {
  playlists.value = undefined;
  picking.value = undefined;
  if (!s) return;
  try {
    const found = await playlistsContaining(s.id);
    if (song.value === s) playlists.value = found;
  } catch {
    if (song.value === s) playlists.value = [];
  }
});

// Desktop popover position, relative to the .device container and kept inside it.
const position = computed(() => {
  const s = state.value;
  const device = menu.value?.closest(".device")?.getBoundingClientRect();
  if (!s || !device) return {};
  return {
    "--mx": `${Math.max(8, Math.min(s.x - device.left - 260, device.width - 288))}px`,
    "--my": `${Math.max(8, Math.min(s.y - device.top, device.height - 368))}px`,
  };
});

function run(action: () => unknown) {
  // Start the action before closing: actions read `song`, which closing clears.
  void action();
  closeTrackMenu();
}
const go = (path: string) => run(() => router.push(path));

/** A song's own download goes right away; an album or playlist asks first. */
function removePin(p: Pin) {
  run(() => (p.kind === "song" ? unpin("song", p.id) : removeDownload(p.kind, p.id, p.name)));
}
function toggleDownload() {
  const s = song.value;
  const [first, ...rest] = songPins.value;
  if (!s) return;
  if (!first) run(() => pin("song", s.id, s.title, [s], s.coverArt));
  else if (rest.length) picking.value = "downloads";
  else removePin(first);
}

// Playlist picker: your own playlists, newest change first; ones that already have the
// song are marked (adding again is allowed: playlists can hold duplicates).
const all = useApi<Playlist[]>(
  () => (picking.value === "add" ? "playlists" : undefined),
  (c, signal) => c.getPlaylists({ signal }),
);
// The cached list may be stale (playlists made in another app or tab): refresh it.
watch(picking, (list) => list === "add" && void refreshPlaylists());
const own = computed(() =>
  (all.data.value ?? [])
    .filter(isOwnPlaylist)
    .sort((a, b) => (b.changed ?? "").localeCompare(a.changed ?? "")),
);
const contains = (id: string) => playlists.value?.some((p) => p.id === id);

async function newPlaylist() {
  const s = song.value;
  if (!s) return;
  closeTrackMenu();
  await promptNewPlaylist([s]);
}
</script>

<template>
  <div ref="menu" class="menu-scrim" :class="{ 'is-on': state }" @click.self="closeTrackMenu()">
    <div
      v-if="state"
      class="menu chassis"
      role="menu"
      :style="position"
      @keydown.esc="closeTrackMenu()"
    >
      <template v-if="song && picking">
        <div class="head">
          <button class="tile sm back" aria-label="Back" @click="picking = undefined">
            <Icon name="back" :size="16" />
          </button>
          <div class="head-text">
            <span class="micro xs">{{ PICK_TITLES[picking] }}</span>
            <b class="ellipsis">{{ song.title }}</b>
          </div>
        </div>
        <template v-if="picking === 'add'">
          <button class="item" role="menuitem" @click="newPlaylist">
            <Icon name="plus" :size="16" /> New playlist…
          </button>
          <div v-if="own.length" class="well from">
            <button
              v-for="p in own"
              :key="p.id"
              class="item"
              role="menuitem"
              @click="run(() => addToPlaylist(p.id, [song!]))"
            >
              <Cover :id="p.coverArt" :size="64" />
              <span class="grow ellipsis">{{ p.name }}</span>
              <span class="micro xs">{{ contains(p.id) ? "Has it" : `${p.songCount}` }}</span>
            </button>
          </div>
          <span v-else-if="all.loading.value" class="micro xs searching">Loading playlists…</span>
          <p v-if="all.error.value" class="micro hot searching">{{ all.error.value }}</p>
        </template>
        <template v-else-if="picking === 'play'">
          <div v-if="playlists?.length" class="well from">
            <button
              v-for="p in playlists"
              :key="p.id"
              class="item"
              role="menuitem"
              @click="run(() => playPlaylist(p.id, song!.id))"
            >
              <Cover :id="p.coverArt" :size="64" />
              <span class="grow ellipsis">{{ p.name }}</span>
            </button>
          </div>
          <span v-else class="micro xs searching">{{
            playlists ? "Not in any playlist." : "Looking in playlists…"
          }}</span>
        </template>
        <div v-else class="well from">
          <button
            v-for="p in songPins"
            :key="`${p.kind}:${p.id}`"
            class="item"
            role="menuitem"
            @click="removePin(p)"
          >
            <Cover :id="p.coverArt" :size="64" />
            <span class="grow ellipsis">{{ p.name }}</span>
            <span class="micro xs">{{ p.kind }}</span>
          </button>
        </div>
      </template>

      <template v-else-if="song">
        <div class="head">
          <Cover :id="song.coverArt" :size="96" class="head-cover" />
          <div class="head-text">
            <b class="ellipsis">{{ song.title }}</b>
            <span class="micro xs ellipsis">{{ song.artist }}</span>
          </div>
        </div>
        <div class="numpad keybed" role="none">
          <button
            class="tile"
            role="menuitem"
            title="Play next"
            aria-label="Play next"
            @click="run(() => playNext([song!]))"
          >
            <Icon name="next" :size="20" />
          </button>
          <button
            class="tile"
            role="menuitem"
            title="Add to queue"
            aria-label="Add to queue"
            @click="run(() => addToQueue([song!]))"
          >
            <Icon name="queue" :size="20" />
          </button>
          <button
            class="tile"
            role="menuitem"
            title="Add to playlist…"
            aria-label="Add to playlist…"
            @click="picking = 'add'"
          >
            <Icon name="playlistAdd" :size="20" />
          </button>
          <button
            class="tile"
            role="menuitem"
            title="Go to album"
            aria-label="Go to album"
            :disabled="!albumLink"
            @click="go(albumLink!)"
          >
            <Icon name="album" :size="20" />
          </button>
          <button
            class="tile"
            role="menuitem"
            title="Go to artist"
            aria-label="Go to artist"
            :disabled="!song.artistId"
            @click="go(`/artist/${song.artistId}`)"
          >
            <Icon name="user" :size="20" />
          </button>
          <button
            class="tile"
            :class="{ 'is-on': songPins.length, 'is-downloading': downloadState === 'downloading' }"
            role="menuitem"
            :title="downloadLabel"
            :aria-label="downloadLabel"
            :disabled="!songPins.length && !canDownload"
            @click="toggleDownload"
          >
            <DownloadIcon :state="downloadState" :size="20" />
          </button>
          <button
            class="tile hero wide"
            role="menuitem"
            title="Play from album"
            aria-label="Play from album"
            :disabled="!song.albumId"
            @click="run(() => playAlbum(song!.albumId!, song!.id))"
          >
            <Icon name="play" :size="20" />
          </button>
          <!-- Stays enabled while the playlists are looked up; the list says so. -->
          <button
            class="tile"
            role="menuitem"
            title="Play from playlist…"
            aria-label="Play from playlist…"
            :disabled="playlists?.length === 0"
            @click="picking = 'play'"
          >
            <Icon name="playlist" :size="20" />
          </button>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.menu-scrim {
  position: absolute;
  inset: 0;
  z-index: 30;
  /* The backdrop fades both ways; while it fades out, clicks already go through. */
  background: rgba(0, 0, 0, 0);
  backdrop-filter: blur(0);
  visibility: hidden;
  pointer-events: none;
  transition:
    background-color 0.2s ease,
    backdrop-filter 0.2s ease,
    visibility 0.2s;
}
.menu-scrim.is-on {
  background: rgba(0, 0, 0, 0.55);
  backdrop-filter: blur(2px);
  visibility: visible;
  pointer-events: auto;
}
@media (prefers-reduced-motion: reduce) {
  .menu-scrim {
    transition: none;
  }
}
.menu {
  position: absolute;
  left: 8px;
  right: 8px;
  bottom: 8px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: calc(100% - 16px);
  overflow-y: auto;
}
@container dev (min-width: 900px) {
  .menu {
    left: var(--mx);
    top: var(--my);
    right: auto;
    bottom: auto;
    width: 280px;
    max-height: 360px;
  }
}
.item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 9px 10px;
  border-radius: calc(10px * var(--r));
  font-size: 14px;
  font-weight: 550;
  cursor: pointer;
  border: 0;
  background: none;
  text-align: left;
  color: inherit;
  min-width: 0;
}
.item:hover,
.item:focus-visible {
  background: rgba(255, 255, 255, 0.45);
  box-shadow: var(--raise-sm);
}
.item .cover {
  width: 26px;
  border-radius: 5px;
}
.grow {
  flex: 1;
  min-width: 0;
}
.head {
  display: flex;
  gap: 12px;
  align-items: center;
  padding: 4px 6px 8px;
}
.head-cover {
  width: 44px;
}
.head-text {
  min-width: 0;
  display: flex;
  flex-direction: column;
}
/* Three columns; the bottom row starts with a double-width key, like a numpad's 0. */
.numpad {
  flex: none;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  grid-auto-rows: 76px;
}
.numpad .tile {
  padding: 0;
}
.numpad .wide {
  grid-column: span 2;
}
.from {
  padding: 6px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.back {
  width: 36px;
  height: 36px;
  padding: 0;
  flex: none;
}
.searching {
  padding: 6px 10px;
}
</style>
