<script setup lang="ts">
// Favorite toggle: the kit's switch, with a heart on its puck.
// The icon stays an outline; the switch's position and colour say whether it's on.
//
// With `removes` (a list of favorites, where turning one off takes its row away), turning
// it off flips the switch first and emits `unfavorite` once the puck has slid over; the
// parent then removes the row and the favorite.
//
// With `vertical` it stands upright and the puck slides up to turn on, like a wall switch.
import { computed, ref } from "vue";
import type { Album, Song } from "@/api";
import { feedback } from "@/feedback";
import type { FavoriteKind } from "@/favorites";
import { isFavorite, toggleFavorite } from "@/stores/favorites";
import Icon from "./Icon.vue";

const { kind, item, small, removes, vertical } = defineProps<{
  kind: FavoriteKind;
  item: Song | Album;
  small?: boolean;
  removes?: boolean;
  vertical?: boolean;
}>();
const emit = defineEmits<{ unfavorite: [] }>();

/** The puck's slide (.puck transition below). */
const SLIDE_MS = 200;

/** Shown off while the puck slides, before the parent removes the favorite. */
const turningOff = ref(false);
const on = computed(() => !turningOff.value && isFavorite(kind, item.id));

function toggle() {
  feedback.toggle(!on.value);
  if (!removes || !on.value) return toggleFavorite(kind, item);
  turningOff.value = true;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // It stays off: the row fades out with it and then goes, favorite and all.
  setTimeout(() => emit("unfavorite"), reduce ? 0 : SLIDE_MS);
}
const label = computed(() => (on.value ? "Remove from Favorites" : "Add to Favorites"));
</script>

<template>
  <!-- .stop: it often sits inside something clickable (the player bar opens Now Playing). -->
  <button
    type="button"
    role="switch"
    class="switch alt fav"
    :class="{ 'is-on': on, sm: small, vertical }"
    :aria-checked="on"
    :aria-label="label"
    :title="label"
    @click.stop="toggle"
    @keydown.enter.stop
  >
    <span class="puck"><Icon name="heart" :size="small ? 10 : 12" /></span>
  </button>
</template>

<style scoped>
/* The puck is a real element (it carries the icon) in place of the kit's ::after. */
.fav::after {
  display: none;
}
/* The disc itself is the kit's (.switch .puck in tactile.css); its colors are the same in
   every tone, so the heart's are too. */
.puck {
  display: grid;
  place-items: center;
  color: #63615a;
  transition:
    transform 0.2s var(--switch-ease),
    background-color 0.2s ease,
    color 0.2s ease;
}
.switch.is-on .puck {
  color: #2b2119;
  transform: translateX(28px);
}
.switch.sm.is-on .puck {
  transform: translateX(18px);
}
/* Upright: swap the track's sides; the puck rests at the bottom and slides up. */
.vertical {
  width: 28px;
  height: 56px;
}
/* As tall as the player bar's 48px keys. */
.switch.vertical.sm {
  width: 24px;
  height: 48px;
}
.switch.vertical .puck {
  top: auto;
  bottom: 1px;
}
.switch.vertical.sm .puck {
  width: 18px;
  height: 18px;
}
.switch.vertical.is-on .puck {
  transform: translateY(-28px);
}
/* Inside the 2px slope: 44px − 2×1px inset − 18px puck. */
.switch.vertical.sm.is-on .puck {
  transform: translateY(-24px);
}
/* Its light, where the puck rests. */
.switch.vertical::before {
  top: auto;
  bottom: 8.5px;
  left: calc(50% - 2.5px);
}
.switch.vertical.sm::before {
  bottom: 8px;
  left: calc(50% - 2px);
}
.fav:focus-visible {
  outline: 2px solid var(--hero-mark);
  outline-offset: 2px;
}
@media (prefers-reduced-motion: reduce) {
  .puck {
    transition: none;
  }
}
</style>
