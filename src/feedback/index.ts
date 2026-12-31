// Tactile feedback for the controls. Components say
// what happened (a detent, a toggle, a snap, a key press); this decides how it's felt:
// a sound (device setting: off or a level, mid by default) and a haptic pulse (device
// setting: off, low or high; ./haptics.ts).

import { watch } from "vue";
import { useSettings } from "@/stores/settings";
import { buzz } from "./haptics";
import { SOUND_LEVELS } from "./levels";
import { hiss, play, rub, setVolume, wake } from "./sfx";
import {
  crossesDetent,
  detentVoice,
  endStopVoice,
  isKeyKind,
  keyUpVoice,
  keyVoice,
  type KeyKind,
  reachesEnd,
  rubVoice,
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

/** When a slider last moved, for its speed. */
let slidAt = 0;
/** The longest a move counts as taking (ms): moving on after a pause isn't slow. */
const SLIDE_GAP_MS = 32;

export const feedback = {
  /** A knob moved from `from` to `to` (0..1); clicks when it passes a detent. */
  knob(from: number, to: number) {
    if (!crossesDetent(from, to)) return;
    if (soundOn()) play(detentVoice(to));
    buzz("detent", haptics.value);
  },
  /**
   * A slider's handle dragged from `from` to `to` (0..1) along `length` px: rubs, louder
   * the faster it goes, and knocks when it reaches an end. Only the knock is felt.
   */
  slide(from: number, to: number, length: number) {
    const px = Math.abs(to - from) * length;
    if (px < 0.01) return; // held still, or against an end
    const now = performance.now();
    const speed = px / Math.min(SLIDE_GAP_MS, Math.max(1, now - slidAt));
    slidAt = now;
    if (soundOn()) rub(rubVoice(speed));
    if (!reachesEnd(from, to)) return;
    if (soundOn()) play(endStopVoice(speed));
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
  /** The radio searches for a signal: hisses at `level` (0..1) until it's set to 0. */
  hiss(level: number) {
    hiss(soundOn() ? level : 0);
  },
  /** A button pressed. */
  key(kind: KeyKind = "standard") {
    if (soundOn()) play(keyVoice(kind));
    buzz("key", haptics.value);
  },
  /** A button released, springing back up: quieter than the press, and no buzz. */
  keyUp(kind: KeyKind = "standard") {
    if (soundOn()) play(keyUpVoice(kind));
  },
};

/** What counts as a button: real ones, and links and elements dressed as one. */
const KEYS = "button, a.pill, a.tile, [role='button']";

/** A button that stays down (latched) shows it with `.is-on`. */
const LATCHED = ".is-on";

/** The button under `target` that should sound, or null: not a switch, not disabled. */
function soundingKey(target: EventTarget | null): HTMLElement | null {
  const el = (target as Element | null)?.closest?.<HTMLElement>(KEYS);
  if (!el || el.matches("[role='switch'], :disabled, [aria-disabled='true']")) return null;
  return el.closest<HTMLElement>("[data-sfx]")?.dataset.sfx === "off" ? null : el;
}

function keyKind(el: HTMLElement): KeyKind {
  const tagged = el.closest<HTMLElement>("[data-sfx]")?.dataset.sfx;
  return isKeyKind(tagged) ? tagged : el.matches(".hero") ? "accent" : "standard";
}

/** Longest to wait for a navigation before deciding whether a key stayed down. */
const SETTLE_MS = 150;

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

export interface ButtonSoundOptions {
  /**
   * Resolves once whatever the press set off has shown on screen: a router navigation,
   * whose links only get `.is-on` once the (lazy) view has loaded.
   */
  settled?: () => Promise<void>;
}

/**
 * Every button sounds like a key: a press the moment it goes down, on pointerdown (primary
 * button) or Enter/Space keydown, and a quieter one when it comes back up (pointerup or
 * keyup). A button already down (`.is-on`) has no travel left, so its press is silent; it
 * sounds only if the press releases it. A button down after its press (it has `.is-on` once
 * the press has taken effect) makes no up sound. A click without a press before it (a screen reader,
 * `el.click()`) sounds once, as a press. Listeners are in the capture phase so buttons
 * that stop propagation still sound.
 *
 * - `data-sfx="off"` on a button or an ancestor: silent. For controls with a sound of their
 *   own (switches, the Now page's play modes); `role="switch"` is skipped anyway.
 * - `data-sfx="accent"` / `"transport"`: a lower key. Without it, `.hero` buttons sound
 *   as accent keys.
 */
export function installButtonSounds(
  root: Document | HTMLElement = document,
  { settled = () => Promise.resolve() }: ButtonSoundOptions = {},
) {
  const opts = { capture: true, passive: true } as const;
  /** The button held down right now (sounded on its way down; its click stays silent). */
  let held: HTMLElement | null = null;
  /** The button whose press already sounded, until its click arrives. */
  let pressed: HTMLElement | null = null;

  const down = (el: HTMLElement | null) => {
    held = pressed = el;
    if (el && !el.matches(LATCHED)) feedback.key(keyKind(el));
  };

  const up = async () => {
    const el = held;
    held = null;
    if (!el) return;
    const kind = keyKind(el);
    // Let the click (same task as pointerup) run, Vue render, and any navigation land.
    await nextFrame();
    await Promise.race([settled(), new Promise((r) => setTimeout(r, SETTLE_MS))]);
    await nextFrame();
    if (!el.matches(LATCHED)) feedback.keyUp(kind);
  };

  root.addEventListener(
    "pointerdown",
    (e: Event) => {
      if (!(e instanceof PointerEvent) || e.button !== 0) return;
      down(soundingKey(e.target));
    },
    opts,
  );
  // Cancelled too: a touch that turns into a scroll still lets the key come back up.
  for (const type of ["pointerup", "pointercancel"]) {
    root.addEventListener(type, () => void up(), opts);
  }
  root.addEventListener(
    "keydown",
    (e: Event) => {
      if (!(e instanceof KeyboardEvent) || e.repeat || (e.key !== "Enter" && e.key !== " ")) return;
      down(soundingKey(e.target));
    },
    opts,
  );
  root.addEventListener(
    "keyup",
    (e: Event) => {
      if (e instanceof KeyboardEvent && (e.key === "Enter" || e.key === " ")) void up();
    },
    opts,
  );
  root.addEventListener(
    "click",
    (e) => {
      const el = soundingKey(e.target);
      const already = el !== null && el === pressed;
      pressed = null;
      if (el && !already && !el.matches(LATCHED)) feedback.key(keyKind(el));
    },
    opts,
  );
}
