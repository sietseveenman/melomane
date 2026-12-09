// Records plays into the local history (src/history) and exposes it to the views.
// Per user and per device: personal devices keep it in localStorage, public devices in
// sessionStorage, so it goes when the browser session does (like the credentials).

import { computed, shallowRef, watch } from "vue";
import type { Song } from "@/api";
import * as H from "@/history";
import { currentItem } from "@/queue";
import { usePlayer } from "./player";
import { useSession } from "./session";

const { session } = useSession();
const { state } = usePlayer();

const storage = computed(() => {
  const s = session.value;
  if (!s) return undefined;
  return {
    store: s.personal ? localStorage : sessionStorage,
    key: `melomane.history.${s.serverUrl}|${s.credentials.username}`,
  };
});

const history = shallowRef<H.History>([]);
watch(storage, (st) => (history.value = st ? H.parseHistory(st.store.getItem(st.key)) : []), {
  immediate: true,
});

function record(song: Song) {
  const st = storage.value;
  if (!st) return;
  history.value = H.addPlay(history.value, {
    songId: song.id,
    title: song.title,
    albumId: song.albumId,
    context: H.contextFor(song, state.value.queue.source),
    at: Date.now(),
  });
  try {
    st.store.setItem(st.key, JSON.stringify(history.value));
  } catch {
    // Storage full or unavailable: the history still works for this session.
  }
}

// One play per queue entry, once it has played long enough (seeking there counts too).
// Repeat-one restarts the same entry: count it again once it's back under the threshold.
let countedKey: number | undefined;
watch(
  () => {
    const s = state.value;
    const item = currentItem(s.queue);
    // Only while playing: a queue restored mid-track (another device) isn't a play yet.
    return { item, counts: !!item && s.playing && H.counts(s.position, s.duration) };
  },
  ({ item, counts }) => {
    if (!item) return;
    if (!counts) {
      if (countedKey === item.key && state.value.position < 1) countedKey = undefined;
      return;
    }
    if (countedKey === item.key) return;
    countedKey = item.key;
    record(item.track);
  },
);

export function useHistory() {
  return {
    history,
    recent: computed(() => H.recentSongs(history.value)),
    recentAlbumIds: () => H.recentAlbumIds(history.value),
  };
}
