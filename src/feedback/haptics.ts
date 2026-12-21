// Haptics for the controls (the Haptics setting: off, low or high). Android browsers
// have navigator.vibrate, with a duration per pulse. Safari has no vibrate; iOS 18 plays
// its system haptic when a `<input type="checkbox" switch>` toggles, so there a hidden
// one is clicked instead: one fixed tick, whatever the level.

export const HAPTIC_LEVELS = ["off", "low", "high"] as const;
export type HapticLevel = (typeof HAPTIC_LEVELS)[number];
export const isHapticLevel = (v: unknown): v is HapticLevel =>
  HAPTIC_LEVELS.includes(v as HapticLevel);

/** What happened, as the feedback module names it. */
export type HapticKind = "detent" | "toggle" | "snap" | "key";

/** Pulse length in ms per kind, at low and high. */
const PULSES: Record<HapticKind, readonly [low: number, high: number]> = {
  detent: [4, 8],
  snap: [8, 16],
  toggle: [10, 20],
  key: [6, 12],
};

export const pulseMs = (kind: HapticKind, level: HapticLevel) =>
  level === "off" ? 0 : PULSES[kind][level === "low" ? 0 : 1];

const canVibrate = () => typeof navigator !== "undefined" && "vibrate" in navigator;

let iosSwitch: HTMLLabelElement | undefined;
/** The hidden switch whose toggle iOS answers with a haptic tick. */
function tick() {
  if (typeof document === "undefined") return;
  if (!iosSwitch) {
    iosSwitch = document.createElement("label");
    iosSwitch.setAttribute("aria-hidden", "true");
    iosSwitch.style.cssText = "position:fixed;width:0;height:0;overflow:hidden;opacity:0";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.setAttribute("switch", "");
    input.tabIndex = -1;
    iosSwitch.append(input);
    document.body.append(iosSwitch);
  }
  iosSwitch.click();
}

/**
 * Whether this device can do haptics at all (vibrate, or possibly the iOS switch). Desktop
 * Chrome has navigator.vibrate too, with nothing to vibrate: only a touch screen counts.
 */
export const hapticsSupported = () =>
  typeof navigator !== "undefined" &&
  (/iPhone|iPad/.test(navigator.userAgent) ||
    (canVibrate() && matchMedia("(pointer: coarse)").matches));

export function buzz(kind: HapticKind, level: HapticLevel) {
  const ms = pulseMs(kind, level);
  if (!ms) return;
  if (canVibrate()) navigator.vibrate(ms);
  else tick();
}
