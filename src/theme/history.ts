// Undo history of the theme: the themes before and after the current one, which itself lives in
// stores/theme.ts. Pure; the store keeps it in sessionStorage.

import { parseTheme, sameTheme, type Theme } from "./theme";

export interface ThemeHistory {
  /** Oldest first: undo takes the last. */
  past: Theme[];
  /** Undone, furthest first: redo takes the last. */
  future: Theme[];
}

export const EMPTY: ThemeHistory = { past: [], future: [] };
/** Steps kept to undo. */
export const LIMIT = 100;

/** The history after changing `from` into something else, which drops what was undone. */
export function record(h: ThemeHistory, from: Theme): ThemeHistory {
  return { past: [...h.past, from].slice(-LIMIT), future: [] };
}

/** One step back from `current`: the theme to show and the history then; none at the start. */
export function undo(h: ThemeHistory, current: Theme) {
  const theme = h.past.at(-1);
  if (!theme) return undefined;
  return { theme, history: { past: h.past.slice(0, -1), future: [...h.future, current] } };
}

/** One step forward again; none when nothing is undone. */
export function redo(h: ThemeHistory, current: Theme) {
  const theme = h.future.at(-1);
  if (!theme) return undefined;
  return { theme, history: { past: [...h.past, current], future: h.future.slice(0, -1) } };
}

/** Drops the last step when it leads back to `current` (a knob turned and returned). */
export function dropIdle(h: ThemeHistory, current: Theme): ThemeHistory {
  const last = h.past.at(-1);
  return last && sameTheme(last, current) ? { ...h, past: h.past.slice(0, -1) } : h;
}

/** A history from stored JSON; empty when missing or corrupt. */
export function parseHistory(json: string | null): ThemeHistory {
  try {
    const raw = JSON.parse(json ?? "{}") as Partial<Record<keyof ThemeHistory, unknown>> | null;
    const themes = (v: unknown) =>
      Array.isArray(v) ? v.slice(-LIMIT).map((t) => parseTheme(JSON.stringify(t))) : [];
    return { past: themes(raw?.past), future: themes(raw?.future) };
  } catch {
    return EMPTY;
  }
}
