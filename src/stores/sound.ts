// The sound settings (equaliser, trim, mono, balance) at work on what plays, music and radio
// alike. They route the <audio> elements through Web Audio (src/audio/equaliser.ts), only once
// one is in use; from then on the elements stay routed, neutral when set back. The chain takes
// its elements once, so all of those it may shape are made here.

import { watch } from "vue";
import { FLAT, isNeutral, routeSound, type SoundChain } from "@/audio/equaliser";
import { useSettings } from "./settings";

/** In CORS mode, or Web Audio and the visualizer (src/audio/analyser.ts) get silence. */
function shapeable() {
  const audio = new Audio();
  audio.crossOrigin = "anonymous";
  return audio;
}

/** The player's two: the standby one preloads the next track (src/audio/player.ts). */
export const musicElements = [shapeable(), shapeable()] as const;
/** The radio's, for stations that allow CORS; it plays the others on one of its own. */
export const radioElement = shapeable();

const { equaliser, mono, balance, trim } = useSettings();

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
    chain ??= routeSound([...musicElements, radioElement]);
    chain?.set(sound);
  },
  { immediate: true },
);
