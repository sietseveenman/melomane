<script setup lang="ts">
// Track menu: Play from (album + playlists that contain the song),
// play next, add to queue, add to playlist, go to album/artist. Bottom sheet on phones,
// popover on desktop. "Add to playlist…" swaps the menu for a picker of your playlists.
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
import { closeTrackMenu, useTrackMenu } from "@/stores/trackMenu";
import Cover from "./Cover.vue";
import Icon from "./Icon.vue";

const { state } = useTrackMenu();
const router = useRouter();
const route = useRoute();
const menu = ref<HTMLElement>();
const playlists = ref<Playlist[]>();

const song = computed(() => state.value?.song);
const downloads = useDownloads();
/** Download for a single song: only when it isn't stored yet, or was pinned on its own. */
const songPinned = computed(() => !!song.value && !!downloads.pinOf("song", song.value.id));
const canDownload = computed(
  () => downloads.enabled.value && !!song.value && !downloads.isStored(song.value.id),
);
/** Downloaded albums and playlists this song came with: removable as a whole. */
const collectionPins = computed(() =>
  downloads.enabled.value
    ? downloads.pins.value.filter(
        (p) => p.kind !== "song" && p.songs.some((s) => s.id === song.value?.id),
      )
    : [],
);
const picking = ref(false);
/** Album link, unless we're already on that album's page. */
const albumLink = computed(() => {
  const id = song.value?.albumId;
  return id && route.path !== `/album/${id}` ? `/album/${id}` : undefined;
});

watch(song, async (s) => {
  playlists.value = undefined;
  picking.value = false;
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
    "--mx": `${Math.max(8, Math.min(s.x - device.left - 300, device.width - 340))}px`,
    "--my": `${Math.max(8, Math.min(s.y - device.top, device.height - 440))}px`,
  };
});

function run(action: () => unknown) {
  // Start the action before closing: actions read `song`, which closing clears.
  void action();
  closeTrackMenu();
}
const go = (path: string) => run(() => router.push(path));

// Playlist picker: your own playlists, newest change first; ones that already have the
// song are marked (adding again is allowed: playlists can hold duplicates).
const all = useApi<Playlist[]>(
  () => (picking.value ? "playlists" : undefined),
  (c, signal) => c.getPlaylists({ signal }),
);
// The cached list may be stale (playlists made in another app or tab): refresh it.
watch(picking, (on) => on && void refreshPlaylists());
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
          <button class="tile sm back" aria-label="Back" @click="picking = false">
            <Icon name="back" :size="16" />
          </button>
          <div class="head-text">
            <span class="micro xs">Add to playlist</span>
            <b class="ellipsis">{{ song.title }}</b>
          </div>
        </div>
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

      <template v-else-if="song">
        <div class="head">
          <Cover :id="song.coverArt" :size="96" class="head-cover" />
          <div class="head-text">
            <b class="ellipsis">{{ song.title }}</b>
            <span class="micro xs ellipsis">{{ song.artist }}</span>
          </div>
        </div>
        <span class="micro label">Play from</span>
        <div class="well from">
          <button
            v-if="song.albumId"
            class="item"
            role="menuitem"
            @click="run(() => playAlbum(song!.albumId!, song!.id))"
          >
            <Cover :id="song.coverArt" :size="64" />
            <span class="grow ellipsis">{{ song.album }}</span>
            <span class="micro xs">Album</span>
          </button>
          <button
            v-for="p in playlists"
            :key="p.id"
            class="item"
            role="menuitem"
            @click="run(() => playPlaylist(p.id, song!.id))"
          >
            <Cover :id="p.coverArt" :size="64" />
            <span class="grow ellipsis">{{ p.name }}</span>
            <span class="micro xs">Playlist</span>
          </button>
          <span v-if="!playlists" class="micro xs searching">Looking in playlists…</span>
        </div>

        <button class="item" role="menuitem" @click="run(() => playNext([song!]))">
          <Icon name="next" :size="16" /> Play next
        </button>
        <button class="item" role="menuitem" @click="run(() => addToQueue([song!]))">
          <Icon name="queue" :size="16" /> Add to queue
        </button>
        <button class="item" role="menuitem" @click="picking = true">
          <Icon name="plus" :size="16" /> Add to playlist…
        </button>
        <button
          v-if="songPinned"
          class="item"
          role="menuitem"
          @click="run(() => unpin('song', song!.id))"
        >
          <Icon name="close" :size="16" /> Remove download
        </button>
        <button
          v-else-if="canDownload"
          class="item"
          role="menuitem"
          @click="run(() => pin('song', song!.id, song!.title, [song!], song!.coverArt))"
        >
          <Icon name="download" :size="16" /> Download
        </button>
        <button
          v-for="p in collectionPins"
          :key="`${p.kind}:${p.id}`"
          class="item"
          role="menuitem"
          @click="run(() => removeDownload(p.kind, p.id, p.name))"
        >
          <Icon name="close" :size="16" />
          <span class="grow ellipsis">Remove downloaded {{ p.kind }}</span>
          <span class="micro xs ellipsis pin-name">{{ p.name }}</span>
        </button>

        <template v-if="albumLink || song.artistId">
          <hr class="rule" />
          <button v-if="albumLink" class="item" role="menuitem" @click="go(albumLink)">
            <Icon name="library" :size="16" /> Go to album
          </button>
          <button
            v-if="song.artistId"
            class="item"
            role="menuitem"
            @click="go(`/artist/${song.artistId}`)"
          >
            <Icon name="user" :size="16" /> Go to artist
          </button>
        </template>
      </template>
    </div>
  </div>
</template>

<style scoped>
.pin-name {
  max-width: 45%;
}
.menu-scrim {
  position: absolute;
  inset: 0;
  z-index: 30;
  background: rgba(28, 27, 25, 0.25);
  display: none;
}
.menu-scrim.is-on {
  display: block;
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
    width: 320px;
    max-height: 440px;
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
.label {
  padding: 0 6px;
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
