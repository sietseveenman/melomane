// The theme, per device, persisted in localStorage and applied to <html> on change.
// Its undo history lasts as long as the browser session (sessionStorage).
// Imported from main.ts so it applies before the first paint.

import { computed, ref, shallowRef, watch } from "vue";
import { applyTheme, DEFAULTS, parseTheme, RANGES, sameTheme, type Theme } from "@/theme/theme";
import { dropIdle, parseHistory, record, redo, undo, type ThemeHistory } from "@/theme/history";

const KEY = "melomane.theme";
const HISTORY_KEY = "melomane.themeHistory";

const theme = ref<Theme>(parseTheme(localStorage.getItem(KEY)));
applyTheme(theme.value);
watch(
  theme,
  (t) => {
    applyTheme(t);
    localStorage.setItem(KEY, JSON.stringify(t));
  },
  { deep: true },
);

const history = shallowRef(parseHistory(sessionStorage.getItem(HISTORY_KEY)));
watch(history, (h) => sessionStorage.setItem(HISTORY_KEY, JSON.stringify(h)));

/** Set by a knob or slider, which passes many values in one turn: together they're one step. */
const TURNED = new Set([...Object.keys(RANGES), "knob", "knobCap", "crt", "crtSecond"]);
/** A turn ends when its control rests this long (ms). */
const REST = 1000;
let turn: { key: string; at: number } | undefined;

export function setTheme(patch: Partial<Theme>) {
  const from = theme.value;
  const to = { ...from, ...patch };
  if (sameTheme(from, to)) return;
  const keys = Object.keys(patch);
  const key = keys.length === 1 && TURNED.has(keys[0]!) ? keys[0] : undefined;
  const now = Date.now();
  const turning = key !== undefined && turn?.key === key && now - turn.at < REST;
  turn = key === undefined ? undefined : { key, at: now };
  theme.value = to;
  if (!turning) {
    history.value = record(history.value, from);
    return;
  }
  const left = dropIdle(history.value, to);
  if (left !== history.value) {
    history.value = left;
    turn = undefined; // back where it began: turning on is a new step
  }
}
export function resetTheme() {
  setTheme(DEFAULTS);
}

function step(to: { theme: Theme; history: ThemeHistory } | undefined) {
  if (!to) return;
  turn = undefined;
  theme.value = to.theme;
  history.value = to.history;
}
export const undoTheme = () => step(undo(history.value, theme.value));
export const redoTheme = () => step(redo(history.value, theme.value));

export function useTheme() {
  return theme;
}
export function useThemeHistory() {
  return {
    canUndo: computed(() => history.value.past.length > 0),
    canRedo: computed(() => history.value.future.length > 0),
  };
}
