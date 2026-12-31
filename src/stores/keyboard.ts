// Keyboard shortcuts (src/keyboard/keymap.ts) run on the player. A shortcut feels like
// its on-screen button: the same press (the turntable spins), the key's click on the way
// down and up, and the button shows pressed while the key is held (`pressedKey`).
// Shuffle, repeat and mute say what they did in a toast.

import { readonly, ref } from "vue";
import { feedback } from "@/feedback";
import { actionFor, focusOf, SEEK_STEP, VOLUME_STEP, type Action } from "@/keyboard/keymap";
import { hasNext, hasPrevious } from "@/queue";
import { closeDialog, useDialog } from "./dialog";
import { toggleMute, usePlayer } from "./player";
import { toast } from "./toast";
import { useRadio } from "./radio";
import { closeTrackMenu } from "./trackMenu";

/** The actions that have a button to show pressed. */
export type ButtonAction = Extract<Action, "toggle" | "previous" | "next" | "shuffle" | "repeat">;
const BUTTONS = new Set<Action>(["toggle", "previous", "next", "shuffle", "repeat"]);

const pressed = ref<ButtonAction>();
/** The key holding `pressed` down, by e.code (stays the same when Shift comes up first). */
let heldCode: string | undefined;

const { player, state, current } = usePlayer();
const radio = useRadio();
const dialog = useDialog();

const REPEAT_NAMES = { off: "Repeat off", all: "Repeat all", one: "Repeat one" } as const;

/** Volume `from` moved `steps` knob steps, on the knob's own grid. */
function stepVolume(from: number, steps: number) {
  const to = Math.round(from / VOLUME_STEP + steps) * VOLUME_STEP;
  return Math.min(1, Math.max(0, Number(to.toFixed(2))));
}

/** Runs `action`; false when no key went down for it (nothing loaded, a disabled button, the radio's knob). */
function run(action: Exclude<Action, "close">): boolean {
  if (action === "volumeUp" || action === "volumeDown") {
    const from = state.value.volume;
    const to = stepVolume(from, action === "volumeUp" ? 1 : -1);
    if (to === from) return false;
    player.setVolume(to);
    feedback.knob(from, to);
    return true;
  }
  if (action === "mute") {
    const muted = toggleMute();
    feedback.toggle(!muted);
    toast(muted ? "Muted" : `Volume ${Math.round(state.value.volume * 100)}%`);
    return true;
  }
  // A station only goes on and off, with a knob: its click, and no key to show pressed.
  if (radio.active.value) {
    if (action === "toggle") {
      radio.toggle();
      feedback.toggle(radio.on.value);
    }
    return false;
  }
  // The rest act on what's playing, like the transport (which only shows with a song).
  if (!current.value) return false;
  const queue = state.value.queue;
  switch (action) {
    case "toggle":
      player.toggle();
      return true;
    case "seekBack":
    case "seekForward":
      player.seek(state.value.position + (action === "seekBack" ? -SEEK_STEP : SEEK_STEP));
      return true;
    case "previous":
      // The Previous button's rule: at the first song it still restarts it, once past 1 s.
      if (!hasPrevious(queue) && state.value.position < 1) return false;
      player.previous();
      return true;
    case "next":
      if (!hasNext(queue)) return false;
      player.next();
      return true;
    case "shuffle":
      player.setShuffle(!queue.shuffle);
      toast(queue.shuffle ? "Shuffle off" : "Shuffle on");
      return true;
    case "repeat":
      player.cycleRepeat();
      toast(REPEAT_NAMES[player.state.queue.repeat]);
      return true;
  }
}

function release() {
  if (!pressed.value) return;
  feedback.keyUp("transport");
  pressed.value = undefined;
  heldCode = undefined;
}

export interface ShortcutOptions {
  /** Whether shortcuts work now: logged in, the setting on, no dialog or menu open. */
  active: () => boolean;
}

/** Listens on `window`. Escape (closing the dialog, else the track menu) always works. */
export function installKeyboardShortcuts({ active }: ShortcutOptions) {
  window.addEventListener("keydown", (e) => {
    if (e.isComposing) return;
    const action = actionFor(e, focusOf(document.activeElement));
    if (!action) return;
    if (action === "close") {
      // The dialog sits on top: Escape closes only it.
      if (dialog.state.value) closeDialog();
      else closeTrackMenu();
      return;
    }
    // A focused control handled it already.
    if (e.defaultPrevented || !active()) return;
    // Ours now, even when it does nothing: no page scroll for Space or the arrows.
    e.preventDefault();
    if (BUTTONS.has(action)) {
      release(); // another key still down: let it up first
      if (!run(action)) return;
      feedback.key("transport");
      pressed.value = action as ButtonAction;
      heldCode = e.code;
    } else {
      run(action);
    }
  });
  window.addEventListener("keyup", (e) => {
    if (e.code === heldCode) release();
  });
  // A key let go in another window never sends its keyup here.
  window.addEventListener("blur", release);
}

/** The button a held shortcut key presses, for showing it down (`.is-pressed`). */
export function usePressedKey() {
  return readonly(pressed);
}
