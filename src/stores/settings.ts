// Per-device preferences, persisted in localStorage.

import { ref, watch } from "vue";
import { isQuality, type Quality } from "@/audio";
import { parseEq, snapBalance, snapTrim, type EqSetting } from "@/audio/equaliser";
import { isReplayGainMode, type ReplayGainMode } from "@/audio/replaygain";
import { isVisualizer, type Visualizer } from "@/components/now/scope";
import { DEFAULT_SOUND_LEVEL, isSoundLevel, type SoundLevel } from "@/feedback/levels";
import { isHapticLevel, type HapticLevel } from "@/feedback/haptics";

const TURNTABLE_KEY = "melomane.turntable";
const UI_SOUNDS_KEY = "melomane.uiSounds";
const STREAM_QUALITY_KEY = "melomane.streamQuality";
const CELLULAR_QUALITY_KEY = "melomane.cellularQuality";
const DOWNLOAD_QUALITY_KEY = "melomane.downloadQuality";
const EQUALISER_KEY = "melomane.equaliser";
const REPLAY_GAIN_KEY = "melomane.replayGain";
const MONO_KEY = "melomane.mono";
const BALANCE_KEY = "melomane.balance";
const TRIM_KEY = "melomane.trim";
const KEEP_PLAYING_KEY = "melomane.keepPlaying";
const VISUALIZER_KEY = "melomane.visualizer";
const HAPTICS_KEY = "melomane.haptics";
const KEYBOARD_KEY = "melomane.keyboardShortcuts";
const COLOR_NAMES_KEY = "melomane.colorNames";

/** Play/pause spin up and down like a record player. On by default. */
const turntable = ref(localStorage.getItem(TURNTABLE_KEY) !== "off");
watch(turntable, (on) => localStorage.setItem(TURNTABLE_KEY, on ? "on" : "off"));

/** Knobs and switches click when used (src/feedback): off, or how loud. */
const storedSoundLevel = localStorage.getItem(UI_SOUNDS_KEY);
const uiSounds = ref<SoundLevel>(
  isSoundLevel(storedSoundLevel) ? storedSoundLevel : DEFAULT_SOUND_LEVEL,
);
watch(uiSounds, (level) => localStorage.setItem(UI_SOUNDS_KEY, level));

function storedQuality(key: string, fallback: Quality) {
  const stored = localStorage.getItem(key);
  const quality = ref<Quality>(isQuality(stored) ? stored : fallback);
  watch(quality, (q) => localStorage.setItem(key, q));
  return quality;
}

/** Quality of streamed songs; on Wi-Fi, or always where the browser can't tell the connection. */
const streamQuality = storedQuality(STREAM_QUALITY_KEY, "original");
/** Quality of streamed songs on mobile data (src/stores/network.ts); starts out as streamQuality. */
const cellularQuality = storedQuality(CELLULAR_QUALITY_KEY, streamQuality.value);
/** Quality of downloaded songs (used by downloads, step 10). */
const downloadQuality = storedQuality(DOWNLOAD_QUALITY_KEY, "original");

/** The equaliser (src/audio/equaliser.ts): on/off and the band gains. Replace, don't mutate. */
const equaliser = ref<EqSetting>(parseEq(localStorage.getItem(EQUALISER_KEY)));
watch(equaliser, (eq) => localStorage.setItem(EQUALISER_KEY, JSON.stringify(eq)));

/** Even loudness from the songs' ReplayGain data (src/audio/replaygain.ts). Off by default. */
const storedReplayGain = localStorage.getItem(REPLAY_GAIN_KEY);
const replayGain = ref<ReplayGainMode>(
  isReplayGainMode(storedReplayGain) ? storedReplayGain : "off",
);
watch(replayGain, (mode) => localStorage.setItem(REPLAY_GAIN_KEY, mode));

/** Both channels mixed into one, e.g. for a single earbud. */
const mono = ref(localStorage.getItem(MONO_KEY) === "on");
watch(mono, (on) => localStorage.setItem(MONO_KEY, on ? "on" : "off"));

/** Left/right balance, -1..1, 0 centred. */
const storedBalance = Number(localStorage.getItem(BALANCE_KEY));
const balance = ref(Number.isFinite(storedBalance) ? snapBalance(storedBalance) : 0);
watch(balance, (b) => localStorage.setItem(BALANCE_KEY, String(b)));

/** Level in front of the equaliser, dB, 0 untouched (src/audio/equaliser.ts). */
const storedTrim = Number(localStorage.getItem(TRIM_KEY));
const trim = ref(Number.isFinite(storedTrim) ? snapTrim(storedTrim) : 0);
watch(trim, (db) => localStorage.setItem(TRIM_KEY, String(db)));

/** At the end of the queue, add similar songs and play on (src/stores/autoplay.ts). */
const keepPlaying = ref(localStorage.getItem(KEEP_PLAYING_KEY) === "on");
watch(keepPlaying, (on) => localStorage.setItem(KEEP_PLAYING_KEY, on ? "on" : "off"));

/** How the CRT display draws the music (src/components/now/scope.ts). */
const storedVisualizer = localStorage.getItem(VISUALIZER_KEY);
const visualizer = ref<Visualizer>(isVisualizer(storedVisualizer) ? storedVisualizer : "bars");
watch(visualizer, (v) => localStorage.setItem(VISUALIZER_KEY, v));

/** Controls pulse when used (src/feedback/haptics.ts). Low by default. */
const storedHaptics = localStorage.getItem(HAPTICS_KEY);
const haptics = ref<HapticLevel>(isHapticLevel(storedHaptics) ? storedHaptics : "low");
watch(haptics, (level) => localStorage.setItem(HAPTICS_KEY, level));

/** Keyboard shortcuts for playback (src/keyboard/keymap.ts). On by default. */
const keyboardShortcuts = ref(localStorage.getItem(KEYBOARD_KEY) !== "off");
watch(keyboardShortcuts, (on) => localStorage.setItem(KEYBOARD_KEY, on ? "on" : "off"));

/** The theme editor's colour buttons carry their names (Settings). Off by default. */
const colorNames = ref(localStorage.getItem(COLOR_NAMES_KEY) === "on");
watch(colorNames, (on) => localStorage.setItem(COLOR_NAMES_KEY, on ? "on" : "off"));

export function useSettings() {
  return {
    turntable,
    uiSounds,
    streamQuality,
    cellularQuality,
    downloadQuality,
    equaliser,
    replayGain,
    mono,
    balance,
    trim,
    keepPlaying,
    visualizer,
    haptics,
    keyboardShortcuts,
    colorNames,
  };
}
