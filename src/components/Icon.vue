<script setup lang="ts">
// Icon set. Stroked unless listed in FILLED.
const PATHS = {
  play: '<polygon points="6 4 20 12 6 20 6 4"/>',
  pause:
    '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
  prev: '<polygon points="19 20 9 12 19 4 19 20"/><line x1="5" y1="19" x2="5" y2="5"/>',
  next: '<polygon points="5 4 15 12 5 20 5 4"/><line x1="19" y1="5" x2="19" y2="19"/>',
  shuffle:
    '<polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/>',
  repeat:
    '<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
  // Repeat variants for the Now page's three-way switch: crossed out when off, a "1" inside for one.
  repeatOff:
    '<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/><line x1="4" y1="3" x2="20" y2="21"/>',
  repeatOne:
    '<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/><polyline points="10.5 10.5 12 9.5 12 14.5"/>',
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-4v6H4a1 1 0 0 1-1-1z"/>',
  library:
    '<line x1="5" y1="4" x2="5" y2="20"/><line x1="10" y1="4" x2="10" y2="20"/><path d="M14.5 4.5l4.5 15"/>',
  more: '<circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/>',
  queue:
    '<line x1="4" y1="6" x2="16" y2="6"/><line x1="4" y1="12" x2="12" y2="12"/><line x1="4" y1="18" x2="10" y2="18"/><polygon points="16 13 21 16 16 19 16 13" fill="currentColor"/>',
  // Lists like the queue's, with a note (a playlist) or a plus (add to one).
  playlist:
    '<line x1="4" y1="6" x2="13" y2="6"/><line x1="4" y1="12" x2="11" y2="12"/><line x1="4" y1="18" x2="9" y2="18"/><path d="M17.5 17.5V5.5l3.5 2"/><circle cx="15.3" cy="17.5" r="2.2" fill="currentColor"/>',
  playlistAdd:
    '<line x1="4" y1="6" x2="16" y2="6"/><line x1="4" y1="12" x2="11" y2="12"/><line x1="4" y1="18" x2="10" y2="18"/><line x1="17.5" y1="12.5" x2="17.5" y2="19.5"/><line x1="14" y1="16" x2="21" y2="16"/>',
  album: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.4"/>',
  down: '<polyline points="6 9 12 15 18 9"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  pencil:
    '<path d="M4 20l1.2-4.8L16.4 4a2 2 0 0 1 2.8 0l.8.8a2 2 0 0 1 0 2.8L8.8 18.8z"/><line x1="14" y1="6.4" x2="17.6" y2="10"/>',
  close: '<line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/>',
  grip: '<circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/>',
  // An aerial on a set, with a speaker and a tuning dial.
  radio:
    '<rect x="3" y="9" width="18" height="12" rx="2"/><line x1="6" y1="9" x2="17" y2="3"/><circle cx="8.5" cy="15" r="2.2"/><line x1="14.5" y1="13" x2="17.5" y2="13"/><line x1="14.5" y1="17" x2="17.5" y2="17"/>',
  search: '<circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.2" y2="16.2"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff:
    '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><line x1="4" y1="3" x2="20" y2="21"/>',
  back: '<polyline points="15 6 9 12 15 18"/>',
  forward: '<polyline points="9 6 15 12 9 18"/>',
  settings:
    '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1" fill="currentColor"/><circle cx="15" cy="15" r="1" fill="currentColor"/><circle cx="15" cy="9" r="1" fill="currentColor"/><circle cx="9" cy="15" r="1" fill="currentColor"/>',
  download:
    '<line x1="12" y1="4" x2="12" y2="15"/><polyline points="7 10 12 15 17 10"/><line x1="5" y1="20" x2="19" y2="20"/>',
  upload:
    '<line x1="12" y1="15" x2="12" y2="4"/><polyline points="7 9 12 4 17 9"/><line x1="5" y1="20" x2="19" y2="20"/>',
  undo: '<polyline points="9 14 4 9 9 4"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  redo: '<polyline points="15 14 20 9 15 4"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
  // Back to the factory settings: a full turn, where undo is a U-turn.
  reset:
    '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><polyline points="3 3 3 8 8 8"/>',
  heart:
    '<path d="M12 8C13.1 4.9 14.6 3 16.5 3A5.5 5.5 0 0 1 22 8.5c0 2.3-1.5 4-3 5.5l-7 7-7-7C3.5 12.5 2 10.8 2 8.5A5.5 5.5 0 0 1 7.5 3c1.9 0 3.4 1.9 4.5 5Z"/>',
  // Volume: one to three arcs around the speaker (centre 13,12), by level.
  vol1: '<polygon points="4 9 8 9 13 5 13 19 8 15 4 15 4 9" fill="currentColor"/><path d="M15.83 9.17a4 4 0 0 1 0 5.66"/>',
  vol2: '<polygon points="4 9 8 9 13 5 13 19 8 15 4 15 4 9" fill="currentColor"/><path d="M15.83 9.17a4 4 0 0 1 0 5.66"/><path d="M17.95 7.05a7 7 0 0 1 0 9.9"/>',
  vol3: '<polygon points="4 9 8 9 13 5 13 19 8 15 4 15 4 9" fill="currentColor"/><path d="M15.83 9.17a4 4 0 0 1 0 5.66"/><path d="M17.95 7.05a7 7 0 0 1 0 9.9"/><path d="M20.07 4.93a10 10 0 0 1 0 14.14"/>',
  // Equaliser: three faders.
  eq: '<line x1="6" y1="4" x2="6" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/><line x1="18" y1="4" x2="18" y2="20"/><circle cx="6" cy="14" r="2.2" fill="currentColor"/><circle cx="12" cy="8" r="2.2" fill="currentColor"/><circle cx="18" cy="16" r="2.2" fill="currentColor"/>',
  mute: '<polygon points="4 9 8 9 13 5 13 19 8 15 4 15 4 9" fill="currentColor"/><line x1="16" y1="9.5" x2="21" y2="14.5"/><line x1="21" y1="9.5" x2="16" y2="14.5"/>',
} as const;
const FILLED = new Set(["play", "pause", "more", "grip"]);

export type IconName = keyof typeof PATHS;

const { name, size = 18 } = defineProps<{ name: IconName; size?: number }>();
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    aria-hidden="true"
    v-bind="
      FILLED.has(name)
        ? { fill: 'currentColor' }
        : {
            fill: 'none',
            stroke: 'currentColor',
            'stroke-width': 2.2,
            'stroke-linecap': 'round',
            'stroke-linejoin': 'round',
          }
    "
    v-html="PATHS[name]"
  />
</template>
