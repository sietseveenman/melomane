// Tactile feedback for the controls. Components say
// what happened (a detent, a toggle, a snap, a key press); this decides how it's felt:
// a sound (device setting: off or a level, mid by default) and a haptic pulse (device
// setting: off, low or high; ./haptics.ts).

import { watch } from "vue";
import { useSettings } from "@/stores/settings";
import { buzz } from "./haptics";
import { SOUND_LEVELS } from "./levels";
import { play, setVolume, wake } from "./sfx";
import {
  crossesDetent,
  detentVoice,
  isKeyKind,
  keyVoice,
  type KeyKind,
  snapVoice,
  toggleVoice,
} from "./voices";

export { crossesDetent } from "./voices";

const { uiSounds, haptics } = useSettings();
const soundOn = () => uiSounds.value !== "off";

// Sync, so a click right after changing the level already plays at the new volume.
watch(uiSounds, (level) => setVolume(SOUND_LEVELS[level]), { immediate: true, flush: "sync" });

// Browsers only start audio from a user gesture; wake the clicks on the first one.
if (typeof document !== "undefined") {
  const onGesture = () => {
    if (soundOn()) wake();
  };
  document.addEventListener("pointerdown", onGesture, { capture: true, passive: true });
  document.addEventListener("keydown", onGesture, { capture: true, passive: true });
}

export const feedback = {
  /** A knob moved from `from` to `to` (0..1); clicks when it passes a detent. */
  knob(from: number, to: number) {
    if (!crossesDetent(from, to)) return;
    if (soundOn()) play(detentVoice(to));
    buzz("detent", haptics.value);
  },
  /** A toggle switch flipped to `on`. */
  toggle(on: boolean) {
    if (soundOn()) play(toggleVoice(on));
    buzz("toggle", haptics.value);
  },
  /** A slide switch snapped into a stop; `pitch` around 1 tells the stops apart. */
  snap(pitch = 1) {
    if (soundOn()) play(snapVoice(pitch));
    buzz("snap", haptics.value);
  },
  /** A button pressed. */
  key(kind: KeyKind = "standard") {
    if (soundOn()) play(keyVoice(kind));
    buzz("key", haptics.value);
  },
};

/** What counts as a button: real ones, and links and elements dressed as one. */
const KEYS = "button, a.pill, a.tile, [role='button']";

/**
 * Every button sounds like a key when clicked (a click covers Enter and Space too, and,
 * unlike pointerdown, not a touch that starts a scroll). One listener, in the capture
 * phase so buttons that stop their click's propagation still sound.
 *
 * - `data-sfx="off"` on a button or an ancestor: silent. For controls with a sound of their
 *   own (switches, the Now page's play modes); `role="switch"` is skipped anyway.
 * - `data-sfx="accent"` / `"transport"`: a lower key. Without it, `.hero` buttons sound
 *   as accent keys.
 */
export function installButtonSounds(root: Document | HTMLElement = document) {
  root.addEventListener(
    "click",
    (e) => {
      const el = (e.target as Element | null)?.closest<HTMLElement>(KEYS);
      if (!el || el.matches("[role='switch']")) return;
      const tagged = el.closest<HTMLElement>("[data-sfx]")?.dataset.sfx;
      if (tagged === "off") return;
      feedback.key(isKeyKind(tagged) ? tagged : el.matches(".hero") ? "accent" : "standard");
    },
    { capture: true, passive: true },
  );
}
