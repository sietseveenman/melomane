// Thin reactive wrapper around the player engine (src/audio). One player per tab.

import { computed, shallowRef, watch } from "vue";
import type { Song } from "@/api";
import { createPlayer, describePlayback, requestParams, type Quality } from "@/audio";
import { tapAudio } from "@/audio/analyser";
import { FLAT, isNeutral, routeSound, type SoundChain } from "@/audio/equaliser";
import { replayGain as replayGainOf } from "@/audio/replaygain";
import { currentTrack } from "@/queue";
import { localUrl, storedSong } from "./downloads";
import { useSession } from "./session";
import { useSettings } from "./settings";

const VOLUME_KEY = "melomane.volume";

const { client } = useSession();
const { turntable, streamQuality, equaliser, replayGain, mono, balance } = useSettings();
/**
 * How the current track was loaded: its quality (settings apply from the next track),
 * and whether it plays from a download on this device.
 */
const loaded = shallowRef<{ quality: Quality; offline: boolean }>({
  quality: streamQuality.value,
  offline: false,
});
/** Object URL of the playing download; revoked when the next track loads. */
let objectUrl: string | undefined;
let srcToken = 0;

function stream(song: Song) {
  loaded.value = { quality: streamQuality.value, offline: false };
  return client.value!.streamUrl(song.id, requestParams(streamQuality.value));
}

/** A stored download when there is one, else a stream. */
function src(song: Song): string | Promise<string> {
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = undefined;
  const token = ++srcToken;
  const record = storedSong(song.id);
  if (!record) return stream(song);
  loaded.value = { quality: record.quality, offline: true };
  return localUrl(song.id).then((url) => {
    if (token !== srcToken) {
      // Another track loaded meanwhile; the player ignores this one.
      if (url) URL.revokeObjectURL(url);
      return url ?? "";
    }
    if (!url) return stream(song); // the file went missing: stream instead
    objectUrl = url;
    return url;
  });
}

const audio = new Audio();
audio.volume = Number(localStorage.getItem(VOLUME_KEY) ?? 1);
// Let the pitch bend with the speed, so the turntable ramp sounds like a record.
audio.preservesPitch = false;
// CORS mode (Navidrome sends the headers), so the now-playing scope can read the audio
// (src/audio/analyser.ts).
audio.crossOrigin = "anonymous";

// EQ, mono and balance route the element through Web Audio only once one is in use
// (src/audio/equaliser.ts); from then on it stays routed, neutral when set back.
let chain: SoundChain | undefined;
watch(
  () => ({
    gains: equaliser.value.on ? equaliser.value.gains : FLAT,
    mono: mono.value,
    balance: balance.value,
  }),
  (sound) => {
    if (!chain && isNeutral(sound)) return;
    chain ??= routeSound(audio);
    chain?.set(sound);
  },
  { immediate: true },
);

const player = createPlayer<Song>({
  audio,
  src,
  info: (song) => ({
    title: song.title,
    artist: song.artist,
    album: song.album,
    duration: song.duration,
    artworkUrl: song.coverArt ? client.value?.coverArtUrl(song.coverArt, 512) : undefined,
  }),
  mediaSession: "mediaSession" in navigator ? navigator.mediaSession : undefined,
  turntable: () => turntable.value,
  gain: (song) => replayGainOf(song.replayGain, replayGain.value),
});
watch(replayGain, () => player.refreshGain());

const state = shallowRef(player.state);
player.subscribe((s) => {
  if (s.volume !== state.value.volume) localStorage.setItem(VOLUME_KEY, String(s.volume));
  state.value = s;
});

// Logging out (or switching user) empties the queue.
watch(client, (now, before) => {
  if (now !== before) player.restore([], 0);
});

const current = computed(() => currentTrack(state.value.queue));
/** What's playing, e.g. "FLAC 16/44.1 → Opus 128" or "Offline · FLAC 24/96". */
const quality = computed(() => {
  if (!current.value) return "";
  const { quality, offline } = loaded.value;
  const what = describePlayback(current.value, quality);
  return offline ? ["Offline", what].filter(Boolean).join(" · ") : what;
});
const progress = computed(() =>
  state.value.duration ? state.value.position / state.value.duration : 0,
);

/** An analyser on the playing audio, for the now-playing scope; close it when done. */
export function tapPlayback() {
  return tapAudio(audio);
}

export function usePlayer() {
  return { player, state, current, progress, quality };
}
