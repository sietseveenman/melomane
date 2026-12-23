<script setup lang="ts">
// Merged track list (album + playlist). Clicking a track plays the whole list from it.
// With `editable`, rows get a grip to drag-reorder and a remove key instead (playlist
// edit mode); the parent applies `move` and `remove`. Otherwise each row has a favorite
// switch. With `reorderable`, rows keep playing, the switch and the menu, and get a grip
// too (Favorites: always reorderable; turning a switch off emits `remove`, animated).
import { computed, ref, watch } from "vue";
import type { Song } from "@/api";
import { useListMotion } from "@/composables/useListMotion";
import { formatTime } from "@/format";
import type { QueueSource } from "@/queue";
import { playable, playList } from "@/stores/playback";
import { toast } from "@/stores/toast";
import { useDownloads } from "@/stores/downloads";
import { usePlayer } from "@/stores/player";
import { openTrackMenu } from "@/stores/trackMenu";
import Cover from "./Cover.vue";
import DownloadIcon from "./DownloadIcon.vue";
import FavoriteSwitch from "./FavoriteSwitch.vue";
import Icon from "./Icon.vue";

const {
  songs,
  source,
  covers = false,
  artist,
  editable = false,
  reorderable = false,
} = defineProps<{
  songs: readonly Song[];
  source: QueueSource;
  /** Show per-track covers and album names (playlists). */
  covers?: boolean;
  /** Album artist: a track's artist is shown only when it differs (compilations, features). */
  artist?: string;
  editable?: boolean;
  reorderable?: boolean;
}>();
const emit = defineEmits<{ move: [from: number, to: number]; remove: [index: number] }>();

const { state, current } = usePlayer();
const { active, isStored } = useDownloads();
/** The song coming in right now. A computed of its own: `active` changes with every chunk,
 * and the rows only need to know which song it is. */
const downloadingId = computed(() => {
  const id = active.value?.id;
  return id !== undefined && !isStored(id) ? id : undefined;
});
/** Rows have a grip: playlist edit mode, or a reorderable list. */
const sortable = computed(() => editable || reorderable);
const isCurrent = (s: Song) =>
  current.value?.id === s.id && state.value.queue.source?.id === source.id;

// Stable row keys: edits keep the song objects, so a key follows its row through
// removes and moves. A song in the list twice gets its occurrence number appended.
// Reorderable lists (Favorites) have each song once but rebuild song objects (the
// server's list is refetched, changes on top are new copies): key those by song id.
const ids = new WeakMap<Song, number>();
let nextId = 0;
const keys = computed(() => {
  if (reorderable) return songs.map((s) => s.id);
  const seen = new Map<number, number>();
  return songs.map((s) => {
    let id = ids.get(s);
    if (id === undefined) ids.set(s, (id = nextId++));
    const n = seen.get(id) ?? 0;
    seen.set(id, n + 1);
    return `${id}.${n}`;
  });
});

const list = ref<HTMLElement>();
const {
  drag,
  settle,
  leaving,
  rowStyle,
  dragStart,
  dragMove,
  dragEnd,
  dragCancel,
  removeWithMotion,
  animateChanges,
} = useListMotion(list, {
  keyAt: (i) => keys.value[i]!,
  move: (from, to) => emit("move", from, to),
});
// Songs added or removed while the list shows (a favorite from the player bar, another
// device) fade in or out; "pre": the rows are measured before they move.
watch(keys, animateChanges, { flush: "pre" });

function remove(key: string) {
  void removeWithMotion(key, () => {
    const index = keys.value.indexOf(key);
    if (index < 0) return false;
    emit("remove", index);
  });
}

function play(i: number) {
  if (editable) return;
  if (!playable(songs[i]!)) toast("Offline · this song isn't downloaded", 3000);
  else playList(songs, i, source);
}
</script>

<template>
  <div ref="list" class="list" :class="{ editing: editable, dragging: drag, settling: settle }">
    <div
      v-for="(song, i) in songs"
      :key="keys[i]"
      :data-index="i"
      :data-key="keys[i]"
      class="track-pill"
      :class="{
        'is-on': !editable && isCurrent(song),
        dragging: drag?.from === i,
        leaving: leaving.has(keys[i]!),
        unavailable: !editable && !playable(song),
        'is-downloading': song.id === downloadingId,
      }"
      :style="sortable ? rowStyle(keys[i]!, i) : undefined"
      :role="editable ? undefined : 'button'"
      :tabindex="editable ? undefined : 0"
      @click="play(i)"
      @keydown.enter.self="play(i)"
    >
      <svg v-if="song.id === downloadingId" class="draw-ring" aria-hidden="true">
        <rect width="100%" height="100%" pathLength="100" />
      </svg>
      <!-- .stop: a click at the end of a drag mustn't play the row. -->
      <span
        v-if="sortable"
        class="grip"
        aria-hidden="true"
        @click.stop
        @pointerdown="dragStart($event, i)"
        @pointermove="dragMove"
        @pointerup="dragEnd"
        @pointercancel="dragCancel"
      >
        <Icon name="grip" :size="16" />
      </span>
      <span v-else class="num">
        <span v-if="isCurrent(song)" class="led play on"></span>
        <template v-else>{{ String(i + 1).padStart(2, "0") }}</template>
      </span>
      <Cover v-if="covers" :id="song.coverArt" :size="80" />
      <span class="t">
        <b>{{ song.title }}</b>
        <span v-if="covers" class="micro xs ellipsis">{{ song.artist }} · {{ song.album }}</span>
        <span v-else-if="song.artist && song.artist !== artist" class="micro xs ellipsis">
          {{ song.artist }}
        </span>
      </span>
      <!-- One element for both states, so the icon can animate from one to the other. -->
      <span
        v-if="isStored(song.id) || song.id === downloadingId"
        class="dl"
        :title="isStored(song.id) ? 'Downloaded' : 'Downloading'"
      >
        <DownloadIcon :state="isStored(song.id) ? 'saved' : 'downloading'" :size="14" />
        <span class="sr-only">{{ isStored(song.id) ? "Downloaded" : "Downloading" }}</span>
      </span>
      <FavoriteSwitch
        v-if="!editable"
        kind="song"
        :item="song"
        small
        :removes="reorderable"
        @unfavorite="remove(keys[i]!)"
      />
      <span class="dur">{{ formatTime(song.duration ?? 0) }}</span>
      <button
        v-if="editable"
        class="more"
        :aria-label="`Remove ${song.title} from the playlist`"
        @click.stop="remove(keys[i]!)"
      >
        <Icon name="close" :size="14" />
      </button>
      <button
        v-else
        class="more"
        :aria-label="`More for ${song.title}`"
        @click.stop="openTrackMenu(song, $event)"
      >
        <Icon name="more" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.unavailable .t,
.unavailable .dur,
.unavailable .cover {
  opacity: 0.4;
}
.dl {
  position: relative; /* contains .sr-only */
  display: inline-flex;
  flex-shrink: 0;
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
.more {
  border: 0;
  background: none;
}
.t {
  min-width: 0;
}
.editing .track-pill {
  cursor: default;
}
.grip {
  color: var(--muted);
  cursor: grab;
  touch-action: none;
  display: flex;
  justify-content: flex-end;
  width: 22px;
  flex-shrink: 0;
}
.list.dragging .track-pill {
  transition: transform 0.18s ease;
}
.list .track-pill.dragging {
  position: relative;
  z-index: 2;
  transition: none;
  box-shadow: var(--raise-md);
}
.track-pill.leaving {
  opacity: 0;
  transform: scale(0.96);
  pointer-events: none;
}
.list.settling .track-pill {
  transition: none;
}
</style>
