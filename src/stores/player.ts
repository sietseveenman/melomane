// Thin reactive wrapper around the player engine (src/audio). One player per tab.

import { computed, shallowRef, watch } from "vue";
import type { Song } from "@/api";
import { createPlayer, describePlayback, requestParams, type Quality } from "@/audio";
import { tapAudio } from "@/audio/analyser";
import { FLAT, isNeutral, routeSound, type SoundChain } from "@/audio/equaliser";
import { replayGain as replayGainOf } from "@/audio/replaygain";
import { currentTrack } from "@/queue";
import { localUrl, storedSong } from "./downloads";
import { musicSession } from "./mediaSession";
import { useNetwork } from "./network";
import { useSession } from "./session";
import { useSettings } from "./settings";

const VOLUME_KEY = "melomane.volume";

const { client } = useSession();
const { turntable, streamQuality, cellularQuality, equaliser, replayGain, mono, balance, trim } =
  useSettings();
const { cellular } = useNetwork();
/** The stream quality for the connection we're on now. */
const streamQualityNow = computed(() =>
  cellular.value ? cellularQuality.value : streamQuality.value,
);
interface LoadInfo {
  quality: Quality;
  offline: boolean;
}
/**
 * How the current and the preloaded next track were loaded, by song id: the quality
 * (settings apply from the next track to load) and whether it plays from a download on
 * this device.
 */
const loadInfo = shallowRef(new Map<string, LoadInfo>());
function noteLoad(song: Song, info: LoadInfo) {
  // Keep only the current track and this one (the next, or the new current).
  const keep = currentTrack(player.state.queue)?.id;
  const map = new Map([...loadInfo.value].filter(([id]) => id === keep));
  map.set(song.id, info);
  loadInfo.value = map;
}

/** Object URLs of stored downloads given to the player; revoked once released. */
const objectUrls = new Set<string>();

function stream(song: Song) {
  const quality = streamQualityNow.value;
  noteLoad(song, { quality, offline: false });
  return client.value!.streamUrl(song.id, requestParams(quality));
}

/** A stored download when there is one, else a stream. */
function src(song: Song): string | Promise<string> {
  const record = storedSong(song.id);
  if (!record) return stream(song);
  noteLoad(song, { quality: record.quality, offline: true });
  return localUrl(song.id).then((url) => {
    if (!url) return stream(song); // the file went missing: stream instead
    objectUrls.add(url);
    return url;
  });
}

function release(url: string) {
  if (objectUrls.delete(url)) URL.revokeObjectURL(url);
}

/** Two elements: the standby one preloads the next track (src/audio/player.ts). */
const elements = [new Audio(), new Audio()] as const;
for (const audio of elements) {
  // Let the pitch bend with the speed, so the turntable ramp sounds like a record.
  audio.preservesPitch = false;
  // CORS mode (Navidrome sends the headers), so the now-playing scope can read the
  // audio (src/audio/analyser.ts).
  audio.crossOrigin = "anonymous";
}
elements[0].volume = Number(localStorage.getItem(VOLUME_KEY) ?? 1);

// EQ, trim, mono and balance route the elements through Web Audio only once one is in use
// (src/audio/equaliser.ts); from then on they stay routed, neutral when set back.
let chain: SoundChain | undefined;
watch(
  () => ({
    gains: equaliser.value.on ? equaliser.value.gains : FLAT,
    trim: trim.value,
    mono: mono.value,
    balance: balance.value,
  }),
  (sound) => {
    if (!chain && isNeutral(sound)) return;
    chain ??= routeSound(elements);
    chain?.set(sound);
  },
  { immediate: true },
);

const player = createPlayer<Song>({
  audio: elements[0],
  standby: elements[1],
  src,
  release,
  info: (song) => ({
    title: song.title,
    artist: song.artist,
    album: song.album,
    duration: song.duration,
    artworkUrl: song.coverArt ? client.value?.coverArtUrl(song.coverArt, 512) : undefined,
  }),
  mediaSession: musicSession?.session,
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
  const { quality, offline } = loadInfo.value.get(current.value.id) ?? {
    quality: streamQualityNow.value,
    offline: false,
  };
  const what = describePlayback(current.value, quality);
  return offline ? ["Offline", what].filter(Boolean).join(" · ") : what;
});
const progress = computed(() =>
  state.value.duration ? state.value.position / state.value.duration : 0,
);

/** The volume before muting, restored by the next toggleMute. */
let unmuted: number | undefined;
/** Mute (volume 0), or back to the volume before; true when muted now. */
export function toggleMute(): boolean {
  const v = player.state.volume;
  if (v > 0) {
    unmuted = v;
    player.setVolume(0);
    return true;
  }
  player.setVolume(unmuted || 1);
  unmuted = undefined;
  return false;
}

/** An analyser on the playing audio, for the now-playing scope; close it when done. */
export function tapPlayback() {
  return tapAudio(() => elements.find((el) => el === player.element) ?? elements[0]);
}

export function usePlayer() {
  return { player, state, current, progress, quality };
}
