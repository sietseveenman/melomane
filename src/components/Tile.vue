<script setup lang="ts">
// Raised cover card for albums, artists (round cover), playlists and songs. A link with
// `to`; otherwise a play button: it emits click and shows a play key on the cover.
//
// With `favorite` (an album), the card gets a favorite switch next to its title. A
// button can't sit inside a link, so then the card is a plain box whose title link
// stretches over all of it, with the switch above.
import { RouterLink, type RouteLocationRaw } from "vue-router";
import type { Album, Id } from "@/api";
import Cover from "./Cover.vue";
import FavoriteSwitch from "./FavoriteSwitch.vue";
import Icon from "./Icon.vue";

defineProps<{
  to?: RouteLocationRaw;
  cover?: Id;
  title: string;
  sub?: string;
  round?: boolean;
  favorite?: Album;
}>();
defineEmits<{ click: [] }>();
</script>

<template>
  <div v-if="to && favorite" class="album-tile has-fav">
    <Cover :id="cover" :size="300" />
    <div class="text">
      <RouterLink :to="to" class="stretch">
        <b class="ellipsis">{{ title }}</b>
      </RouterLink>
      <div v-if="sub" class="micro xs ellipsis">{{ sub }}</div>
    </div>
    <FavoriteSwitch kind="album" :item="favorite" small class="fav-switch" />
  </div>
  <component
    :is="to ? RouterLink : 'button'"
    v-else
    :to="to"
    :type="to ? undefined : 'button'"
    :aria-label="to ? undefined : `Play ${title}`"
    class="album-tile"
    :class="{ round }"
    @click="!to && $emit('click')"
  >
    <div v-if="!to" class="art">
      <Cover :id="cover" :size="300" />
      <span class="disc hero play-key" aria-hidden="true"><Icon name="play" :size="14" /></span>
    </div>
    <Cover v-else :id="cover" :size="300" />
    <div class="text">
      <b class="ellipsis">{{ title }}</b>
      <div v-if="sub" class="micro xs ellipsis">{{ sub }}</div>
    </div>
  </component>
</template>

<style scoped>
button.album-tile {
  font: inherit;
}
.art {
  position: relative;
}
.play-key {
  position: absolute;
  right: 8px;
  bottom: 8px;
  width: 36px;
  height: 36px;
  padding-left: 2px; /* the triangle's visual center sits left of its box */
  transition: transform 0.15s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.album-tile:hover .play-key,
.album-tile:focus-visible .play-key {
  transform: scale(1.12);
}
.album-tile:active .play-key {
  transform: scale(0.96);
  box-shadow:
    0 0 0 2px var(--bed),
    0 1px 2px 2px rgba(0, 0, 0, 0.35),
    inset 0 1.2px 1px var(--key-glint),
    inset 0 -1px 1.5px var(--key-edge);
}
.text b {
  display: block;
}
.round {
  align-items: center;
  text-align: center;
}
.round .cover {
  border-radius: 50%;
  width: 82%;
}
.round .text {
  width: 100%;
}
.fav-switch {
  margin-left: auto;
}
/* Card with a favorite switch: the title link covers the card, the switch sits above. */
.has-fav {
  position: relative;
}
.stretch {
  color: inherit;
  text-decoration: none;
}
.stretch::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
}
.stretch:focus-visible {
  outline: none;
}
.has-fav:has(.stretch:focus-visible) {
  outline: 2px solid var(--hero-mark);
  outline-offset: 2px;
}
/* Pressing the switch mustn't press the card. */
.has-fav:has(.switch:active) {
  transform: none;
  box-shadow: var(--raise-md);
}
</style>
