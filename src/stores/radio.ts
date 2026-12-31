// The radio: which station is tuned, and playing it (src/radio). One source plays at a time:
// starting a station pauses the player, whose queue stays as it is, and playing music stops
// the station. Volume is shared with the player.
//
// Whichever played last is the current source, playing or not: it has the player bar and
// the play key (`active`).
//
// The tuned station is remembered per user: on personal devices in localStorage, on public
// ones in sessionStorage. It's kept whole, so it can play before the list has loaded.

import { computed, ref, shallowRef, watch } from "vue";
import type { RadioStation } from "@/api";
import { canTap, tapAudio } from "@/audio/analyser";
import { feedback } from "@/feedback";
import { fetchTitle, songTitle } from "@/radio/icy";
import { createRadio, isOn, SIGNAL } from "@/radio/radio";
import { createTitles } from "@/radio/titles";
import { musicSession, radioSession } from "./mediaSession";
import { useNetwork } from "./network";
import { usePlayer } from "./player";
import { useSession } from "./session";
import { radioElement } from "./sound";

/** Turning the dial past a station faster than this doesn't connect to it (ms). */
const SETTLE_MS = 400;

const { session, client } = useSession();
const { player, state: playerState } = usePlayer();

const radio = createRadio<RadioStation>({
  audio: radioElement,
  plainAudio: new Audio(),
  securePage: location.protocol === "https:",
});
const state = shallowRef(radio.state);
radio.subscribe((s) => (state.value = s));

const station = computed(() => state.value.station);
/** The user wants sound from the radio; true while it connects too. */
const on = computed(() => isOn(state.value.status));

const signal = computed(() => SIGNAL[state.value.status]);

/** The visualizer shows the real sound or isn't there: not every browser and station allows it. */
const tappable = canTap();
const visualized = computed(() => tappable && !state.value.plain);
/** The equaliser and the other sound settings can't get at this station (stores/sound.ts). */
const bypassed = computed(() => state.value.plain);

watch(
  () => playerState.value.volume,
  (v) => radio.setVolume(v),
  { immediate: true },
);
window.addEventListener("online", () => radio.retryNow());

/** Looking for the signal: static on the display, and a quiet hiss as loud as the radio is set. */
const searching = computed(() => state.value.status === "connecting");
watch(
  () => (searching.value ? playerState.value.volume : 0),
  (level) => feedback.hiss(level),
);

// --- The song title ---------------------------------------------------------------------

const { cellular } = useNetwork();
/** As the station sends it, usually "Artist - Title"; few stations let the app read it. */
const streamTitle = ref<string>();
const titles = createTitles({
  read: fetchTitle,
  onTitle: (title) => (streamTitle.value = title),
  // 16 to 64 kB each time, which adds up on mobile data.
  interval: () => (cellular.value ? 60_000 : 30_000),
});
watch(
  () =>
    [
      on.value ? station.value?.streamUrl : undefined,
      state.value.status === "live" && !state.value.plain,
    ] as const,
  ([url, readable]) => titles.follow(url, readable),
);
const song = computed(() => songTitle(streamTitle.value, station.value?.name ?? ""));

// --- One source at a time ------------------------------------------------------------

/** The radio played last, so it's the current source, also while it's switched off. */
const active = ref(false);

/** Back to the queue: the player is the current source again, paused. */
function leave() {
  radio.stop();
  active.value = false;
  musicSession?.activate();
}

watch(
  on,
  (isOnNow) => {
    if (!isOnNow) return;
    active.value = true;
    if (playerState.value.playing) player.pause();
    radioSession?.activate();
  },
  { flush: "sync" },
);
watch(
  () => playerState.value.playing,
  (playing) => {
    if (playing) leave();
  },
  { flush: "sync" },
);

// --- Lock screen and media keys --------------------------------------------------------

if (radioSession) {
  const { session: media } = radioSession;
  const actions: [MediaSessionAction, () => void][] = [
    ["play", () => radio.play()],
    ["pause", () => radio.stop()],
    ["stop", () => radio.stop()],
  ];
  for (const [action, run] of actions) {
    try {
      media.setActionHandler(action, run);
    } catch {
      // Action not supported by this browser.
    }
  }
  watch(
    [station, song],
    ([s, title]) => {
      const art = s?.coverArt && client.value?.coverArtUrl(s.coverArt, 512);
      media.metadata = s
        ? new MediaMetadata({
            title: title ?? s.name,
            artist: title ? s.name : "Radio",
            artwork: art ? [{ src: art, sizes: "512x512" }] : [],
          })
        : null;
    },
    { immediate: true },
  );
  watch(on, (v) => (media.playbackState = v ? "playing" : "paused"), { immediate: true });
}

// --- The last station --------------------------------------------------------------------

const storage = computed(() => {
  const s = session.value;
  if (!s) return undefined;
  return {
    store: s.personal ? localStorage : sessionStorage,
    key: `melomane.radio.${s.serverUrl}|${s.credentials.username}`,
  };
});

function readLast(): RadioStation | undefined {
  const st = storage.value;
  try {
    const last = JSON.parse(st?.store.getItem(st.key) ?? "null") as RadioStation | null;
    return last?.id && last.name && last.streamUrl ? last : undefined;
  } catch {
    return undefined;
  }
}

// Log in (or open the app): tuned to the last station, off. Logging out stops the radio.
watch(
  storage,
  () => {
    leave();
    radio.tune(readLast());
  },
  { immediate: true },
);

function tune(to: RadioStation, settleMs = 0) {
  radio.tune(to, settleMs);
  const st = storage.value;
  try {
    st?.store.setItem(st.key, JSON.stringify(to));
  } catch {
    // Storage full or unavailable: still tuned for this session.
  }
}

/** An analyser on the radio's audio, for the visualizer; close it when done. */
export function tapRadio() {
  return tapAudio(() => radioElement);
}

export function useRadio() {
  return {
    state,
    station,
    on,
    searching,
    signal,
    song,
    visualized,
    bypassed,
    active: computed(() => active.value && !!station.value),
    leave,
    /** Turn the dial to a station: switches while playing, else only selects it. */
    dial: (to: RadioStation) => tune(to, SETTLE_MS),
    /** Play this station; stops when it's the one playing. */
    toggleStation(to: RadioStation) {
      if (on.value && station.value?.id === to.id) return radio.stop();
      tune(to);
      radio.play();
    },
    /** On or off; set it to switch. */
    powered: computed({
      get: () => on.value,
      set: (to) => (to ? radio.play() : radio.stop()),
    }),
    toggle: () => (on.value ? radio.stop() : radio.play()),
    /** Fit the tuned station to the server's list: its new details, or the first one when it's gone. */
    syncStations(list: readonly RadioStation[]) {
      const now = station.value;
      const same = now && list.find((s) => s.id === now.id);
      if (same) tune(same);
      else if (!on.value) {
        if (list[0]) tune(list[0]);
        else radio.tune(undefined);
      }
    },
  };
}
