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

/** The button under `target` that should sound, or null. */
function soundingKey(target: EventTarget | null): HTMLElement | null {
  const el = (target as Element | null)?.closest?.<HTMLElement>(KEYS);
  if (!el || el.matches("[role='switch'], :disabled, [aria-disabled='true']")) return null;
  return el.closest<HTMLElement>("[data-sfx]")?.dataset.sfx === "off" ? null : el;
}

function pressKey(el: HTMLElement) {
  const tagged = el.closest<HTMLElement>("[data-sfx]")?.dataset.sfx;
  feedback.key(isKeyKind(tagged) ? tagged : el.matches(".hero") ? "accent" : "standard");
}

/**
 * Every button sounds like a key the moment it goes down, like a real key: on pointerdown
 * (primary button) or on Enter/Space keydown. A click without a press before it (a screen
 * reader, `el.click()`) still sounds, once. Listeners are in the capture phase so buttons
 * that stop propagation still sound.
 *
 * - `data-sfx="off"` on a button or an ancestor: silent. For controls with a sound of their
 *   own (switches, the Now page's play modes); `role="switch"` is skipped anyway.
 * - `data-sfx="accent"` / `"transport"`: a lower key. Without it, `.hero` buttons sound
 *   as accent keys.
 */
export function installButtonSounds(root: Document | HTMLElement = document) {
  const opts = { capture: true, passive: true } as const;
  /** The button that already sounded on its way down; its click stays silent. */
  let pressed: HTMLElement | null = null;

  const down = (el: HTMLElement | null) => {
    pressed = el;
    if (el) pressKey(el);
  };

  root.addEventListener(
    "pointerdown",
    (e: Event) => {
      if (!(e instanceof PointerEvent) || e.button !== 0) return;
      down(soundingKey(e.target));
    },
    opts,
  );
  root.addEventListener(
    "keydown",
    (e: Event) => {
      if (!(e instanceof KeyboardEvent) || e.repeat || (e.key !== "Enter" && e.key !== " ")) return;
      down(soundingKey(e.target));
    },
    opts,
  );
  root.addEventListener(
    "click",
    (e) => {
      const el = soundingKey(e.target);
      const already = el !== null && el === pressed;
      pressed = null;
      if (el && !already) pressKey(el);
    },
    opts,
  );
}
