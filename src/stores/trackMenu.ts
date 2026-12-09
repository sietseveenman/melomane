// The track menu (one at a time), opened from a song's "more" button.

import { shallowRef } from "vue";
import type { Song } from "@/api";

export interface MenuState {
  song: Song;
  /** Bottom-right of the button that opened it, for placing the menu on desktop. */
  x: number;
  y: number;
}

const state = shallowRef<MenuState>();

export function openTrackMenu(song: Song, e: Event) {
  // Anchor to the button, not the pointer: keyboard activation has no pointer position.
  const r = (e.currentTarget as Element).getBoundingClientRect();
  state.value = { song, x: r.right, y: r.bottom };
}

export function closeTrackMenu() {
  state.value = undefined;
}

export function useTrackMenu() {
  return { state };
}
