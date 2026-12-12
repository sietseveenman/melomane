import { describe, expect, it } from "vite-plus/test";
import { actionFor, type Focus, type KeyPress, NO_FOCUS } from "./keymap";

const press = (key: string, extra: Partial<KeyPress> = {}): KeyPress => ({
  key,
  shiftKey: false,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  repeat: false,
  ...extra,
});
const focus = (f: Partial<Focus>): Focus => ({ ...NO_FOCUS, ...f });

describe("actionFor", () => {
  it("maps the playback keys", () => {
    expect(actionFor(press(" "), NO_FOCUS)).toBe("toggle");
    expect(actionFor(press("k"), NO_FOCUS)).toBe("toggle");
    expect(actionFor(press("ArrowLeft"), NO_FOCUS)).toBe("seekBack");
    expect(actionFor(press("ArrowRight"), NO_FOCUS)).toBe("seekForward");
    expect(actionFor(press("ArrowLeft", { shiftKey: true }), NO_FOCUS)).toBe("previous");
    expect(actionFor(press("ArrowRight", { shiftKey: true }), NO_FOCUS)).toBe("next");
    expect(actionFor(press("p"), NO_FOCUS)).toBe("previous");
    expect(actionFor(press("n"), NO_FOCUS)).toBe("next");
    expect(actionFor(press("ArrowUp", { shiftKey: true }), NO_FOCUS)).toBe("volumeUp");
    expect(actionFor(press("ArrowDown", { shiftKey: true }), NO_FOCUS)).toBe("volumeDown");
    expect(actionFor(press("m"), NO_FOCUS)).toBe("mute");
    expect(actionFor(press("s"), NO_FOCUS)).toBe("shuffle");
    expect(actionFor(press("r"), NO_FOCUS)).toBe("repeat");
    expect(actionFor(press("x"), NO_FOCUS)).toBeUndefined();
  });

  it("reads letters with Shift or caps lock alike", () => {
    expect(actionFor(press("K", { shiftKey: true }), NO_FOCUS)).toBe("toggle");
    expect(actionFor(press("N"), NO_FOCUS)).toBe("next");
  });

  it("leaves plain up/down to scrolling, and Shift+Space too", () => {
    expect(actionFor(press("ArrowUp"), NO_FOCUS)).toBeUndefined();
    expect(actionFor(press("ArrowDown"), NO_FOCUS)).toBeUndefined();
    expect(actionFor(press(" ", { shiftKey: true }), NO_FOCUS)).toBeUndefined();
  });

  it("leaves browser and OS shortcuts alone", () => {
    for (const mod of ["ctrlKey", "metaKey", "altKey"] as const) {
      expect(actionFor(press("ArrowLeft", { [mod]: true }), NO_FOCUS)).toBeUndefined();
      expect(actionFor(press("k", { [mod]: true }), NO_FOCUS)).toBeUndefined();
    }
  });

  it("does nothing while typing, except Escape", () => {
    const typing = focus({ typing: true });
    expect(actionFor(press("k"), typing)).toBeUndefined();
    expect(actionFor(press(" "), typing)).toBeUndefined();
    expect(actionFor(press("ArrowLeft"), typing)).toBeUndefined();
    expect(actionFor(press("Escape"), typing)).toBe("close");
  });

  it("lets a focused button have Space, but not K", () => {
    const button = focus({ ownsSpace: true });
    expect(actionFor(press(" "), button)).toBeUndefined();
    expect(actionFor(press("k"), button)).toBe("toggle");
    expect(actionFor(press("ArrowRight"), button)).toBe("seekForward");
  });

  it("lets a focused knob or slider have all arrows", () => {
    const knob = focus({ ownsArrows: true });
    expect(actionFor(press("ArrowLeft"), knob)).toBeUndefined();
    expect(actionFor(press("ArrowUp", { shiftKey: true }), knob)).toBeUndefined();
    expect(actionFor(press("m"), knob)).toBe("mute");
    expect(actionFor(press(" "), knob)).toBe("toggle");
  });

  it("repeats seek and volume while held, nothing else", () => {
    const held = { repeat: true };
    expect(actionFor(press("ArrowRight", held), NO_FOCUS)).toBe("seekForward");
    expect(actionFor(press("ArrowUp", { ...held, shiftKey: true }), NO_FOCUS)).toBe("volumeUp");
    expect(actionFor(press(" ", held), NO_FOCUS)).toBeUndefined();
    expect(actionFor(press("ArrowRight", { ...held, shiftKey: true }), NO_FOCUS)).toBeUndefined();
    expect(actionFor(press("m", held), NO_FOCUS)).toBeUndefined();
  });
});
