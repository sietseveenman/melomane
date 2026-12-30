// "Keep playing" (Now playing → Up next): when the last song in the queue starts and
// repeat is off, add similar songs, so the music doesn't stop. Similar songs come from
// the server (Navidrome needs an external agent such as Last.fm for these); without them,
// random songs of the same genre, then any random songs.
// A queue played from Downloads goes round instead: all downloads again, reshuffled. That
// needs no connection and streams nothing.

import { watch } from "vue";
import type { Song } from "@/api";
import { hasNext, reshuffled } from "@/queue";
import { useDownloaded } from "./downloaded";
import { useNetwork } from "./network";
import { usePlayer } from "./player";
import { useSession } from "./session";
import { useSettings } from "./settings";

const COUNT = 20;

const { player, state, current } = usePlayer();
const { client } = useSession();
const { online } = useNetwork();
const { keepPlaying } = useSettings();
const { songs: downloaded } = useDownloaded();

/** The queue item more songs were last fetched for: once per item. */
let fetchedFor: number | undefined;

/** Songs to follow `song`, none of them already in the queue. */
export async function moreLike(song: Song, inQueue: ReadonlySet<string>): Promise<Song[]> {
  const c = client.value;
  if (!c) return [];
  const fresh = (songs: Song[]) => songs.filter((s) => !inQueue.has(s.id) && s.id !== song.id);
  const attempts = [
    () => c.getSimilarSongs(song.id, COUNT),
    () => (song.genre ? c.getRandomSongs({ size: COUNT, genre: song.genre }) : []),
    () => c.getRandomSongs({ size: COUNT }),
  ];
  for (const attempt of attempts) {
    const songs = fresh(await Promise.resolve(attempt()).catch(() => []));
    if (songs.length) return songs;
  }
  return [];
}

watch(
  () => {
    const q = state.value.queue;
    const item = q.items[q.index];
    const possible = q.source?.kind === "downloads" || online.value;
    const due = keepPlaying.value && state.value.playing && possible && q.repeat === "off";
    return due && item !== undefined && !hasNext(q) ? item.key : undefined;
  },
  async (key) => {
    if (key === undefined || key === fetchedFor || !current.value) return;
    fetchedFor = key;
    if (state.value.queue.source?.kind === "downloads") {
      player.addToQueue(reshuffled(downloaded.value, current.value.id));
      return;
    }
    const inQueue = new Set(state.value.queue.items.map((i) => i.track.id));
    const songs = await moreLike(current.value, inQueue);
    // Only if it's still the end of the same queue.
    const q = state.value.queue;
    if (songs.length && q.items[q.index]?.key === key && !hasNext(q)) player.addToQueue(songs);
  },
  { immediate: true },
);
