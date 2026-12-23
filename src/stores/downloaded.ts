// The songs on this device as one collection (the Downloads page), and playing them.
// Apart from the downloads store because it also needs the catalog, which imports that.

import { computed } from "vue";
import type { Song } from "@/api";
import { downloadedSongs } from "@/offline";
import { type QueueSource, shuffled } from "@/queue";
import { useCatalog } from "./catalog";
import { useDownloads } from "./downloads";
import { playList } from "./playback";

const { enabled, pins, stored } = useDownloads();
const { catalog } = useCatalog();

export const DOWNLOADS_SOURCE: QueueSource = {
  kind: "downloads",
  id: "downloads",
  name: "Downloads",
};

const catalogSongs = computed(
  () => new Map(catalog.value.albums.flatMap((a) => (a.song ?? []).map((s) => [s.id, s] as const))),
);

/** Every fully downloaded song. Pins keep only a few fields: the catalog's copy is used
 * when it has one. */
const songs = computed<Song[]>(() =>
  enabled.value
    ? downloadedSongs(pins.value, stored.value).map((s) => catalogSongs.value.get(s.id) ?? s)
    : [],
);

/** Replace the queue with every downloaded song, in random order. */
export function shuffleDownloads() {
  if (songs.value.length) playList(shuffled(songs.value), 0, DOWNLOADS_SOURCE);
}

export function useDownloaded() {
  return { songs };
}
