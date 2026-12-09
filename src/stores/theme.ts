// The theme, per device, persisted in localStorage and applied to <html> on change.
// Imported from main.ts so it applies before the first paint.

import { ref, watch } from "vue";
import { applyTheme, DEFAULTS, parseTheme, type Theme } from "@/theme/theme";

const KEY = "melomane.theme";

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

export function setTheme(patch: Partial<Theme>) {
  theme.value = { ...theme.value, ...patch };
}
export function resetTheme() {
  theme.value = { ...DEFAULTS };
}

export function useTheme() {
  return theme;
}
