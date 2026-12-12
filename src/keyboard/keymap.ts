// Keyboard shortcuts: which key does what. Pure, so it's tested without a DOM; the
// installer (src/stores/keyboard.ts) runs the actions.
//
//   Space / K          play or pause (Space clicks a button focused by keyboard instead)
//   ← / →              seek 10 s back / forward
//   Shift+← / →, P / N previous / next track
//   Shift+↑ / ↓        volume ±5 % (plain arrows keep scrolling)
//   M                  mute, again to restore
//   S / R              shuffle on/off, cycle repeat
//   Escape             close the dialog, else the track menu (always, even when typing)

export type Action =
  | "toggle"
  | "seekBack"
  | "seekForward"
  | "previous"
  | "next"
  | "volumeUp"
  | "volumeDown"
  | "mute"
  | "shuffle"
  | "repeat"
  | "close";

/** One press of seek, in seconds. */
export const SEEK_STEP = 10;
/** One press of volume, 0..1 (the volume knob's own arrow-key step). */
export const VOLUME_STEP = 0.05;

/** Held down, these repeat; the others fire once per press. */
const REPEATS = new Set<Action>(["seekBack", "seekForward", "volumeUp", "volumeDown"]);

/** What has focus, as far as shortcuts care. */
export interface Focus {
  /** A text field or editable area: every key is typing. */
  typing: boolean;
  /** A slider, knob or radio group, which moves with the arrow keys. */
  ownsArrows: boolean;
  /** A button, switch or checkbox reached by keyboard, which Space activates. */
  ownsSpace: boolean;
}

export const NO_FOCUS: Focus = { typing: false, ownsArrows: false, ownsSpace: false };

export interface KeyPress {
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  repeat: boolean;
}

/** Non-text inputs: these don't take typing. */
const NOT_TEXT = new Set([
  "button",
  "checkbox",
  "color",
  "file",
  "image",
  "radio",
  "range",
  "reset",
  "submit",
]);

/** How the focused element (`document.activeElement`) handles keys. */
export function focusOf(el: Element | null): Focus {
  if (!el || el === el.ownerDocument?.body) return NO_FOCUS;
  const tag = el.tagName;
  const type = tag === "INPUT" ? (el.getAttribute("type") ?? "text").toLowerCase() : undefined;
  const typing =
    (type !== undefined && !NOT_TEXT.has(type)) ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    (el as HTMLElement).isContentEditable === true;
  const ownsArrows =
    type === "range" ||
    type === "radio" ||
    el.matches("[role='slider'], [role='radio'], [role='radiogroup'], [role='spinbutton']");
  // Only when reached by keyboard (:focus-visible): a button clicked with the mouse keeps
  // focus, and Space would click it again. Links aren't here: Space doesn't follow them.
  const ownsSpace =
    el.matches(
      "button, summary, input, [role='button'], [role='switch'], [role='checkbox'], [role='radio'], [role='menuitem']",
    ) && el.matches(":focus-visible");
  return { typing, ownsArrows, ownsSpace };
}

/** Keys that mean the same with or without Shift: letters, so P is P with caps lock on. */
const LETTERS: Record<string, Action> = {
  k: "toggle",
  p: "previous",
  n: "next",
  m: "mute",
  s: "shuffle",
  r: "repeat",
};

function lookup({ key, shiftKey }: KeyPress, focus: Focus): Action | undefined {
  if (key === " ") return shiftKey || focus.ownsSpace ? undefined : "toggle";
  if (key.startsWith("Arrow")) {
    if (focus.ownsArrows) return undefined;
    if (shiftKey) {
      return {
        ArrowLeft: "previous",
        ArrowRight: "next",
        ArrowUp: "volumeUp",
        ArrowDown: "volumeDown",
      }[key] as Action | undefined;
    }
    return { ArrowLeft: "seekBack", ArrowRight: "seekForward" }[key] as Action | undefined;
  }
  // e.key follows the keyboard layout: K is the key marked K, on AZERTY too.
  return LETTERS[key.toLowerCase()];
}

/**
 * The action for a key press, or undefined to leave it to the browser: anything with
 * Cmd/Ctrl/Alt (browser and OS shortcuts), typing, keys the focused control uses, and the
 * auto-repeat of keys that act once per press.
 */
export function actionFor(press: KeyPress, focus: Focus): Action | undefined {
  if (press.key === "Escape") return "close";
  if (press.ctrlKey || press.metaKey || press.altKey || focus.typing) return undefined;
  const action = lookup(press, focus);
  if (action && press.repeat && !REPEATS.has(action)) return undefined;
  return action;
}

/** The key list for Settings, in reading order. */
export const SHORTCUTS: readonly { keys: string[]; does: string }[] = [
  { keys: ["Space", "K"], does: "Play / pause" },
  { keys: ["←", "→"], does: `Back / forward ${SEEK_STEP} s` },
  { keys: ["Shift+←", "Shift+→", "P", "N"], does: "Previous / next song" },
  { keys: ["Shift+↑", "Shift+↓"], does: `Volume up / down ${VOLUME_STEP * 100}%` },
  { keys: ["M"], does: "Mute / unmute" },
  { keys: ["S"], does: "Shuffle on / off" },
  { keys: ["R"], does: "Repeat: off, all, one" },
  { keys: ["Esc"], does: "Close a dialog or menu" },
];
