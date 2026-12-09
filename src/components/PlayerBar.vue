<script setup lang="ts">
// Mini player: a bottom dock on phones, a transport bar on
// desktop. Both are rendered; container queries in tactile.css show one. The dock's
// top row is the phone navigation (phones have no header): Home, Profile, Search,
// Favorites and Now playing keys. It's always there; the now-playing row is its bottom row.
//
// Both float over the page and slide with transforms only (no layout animation):
// - Phones: with nothing loaded, the whole dock is pushed down by the row's height, so
//   the row sits below the screen edge and the tabs where the row would be.
// - Desktop: the bar slides up from below the screen edge. It hides on /now, which has
//   its own transport.
import { computed, shallowRef, watch } from "vue";
import type { Song } from "@/api";
import { useRoute, useRouter } from "vue-router";
import { formatTime } from "@/format";
import { hasNext, hasPrevious } from "@/queue";
import { usePlayer } from "@/stores/player";
import { useSettings } from "@/stores/settings";
import { useSync } from "@/stores/sync";
import FavoriteSwitch from "./FavoriteSwitch.vue";
import Icon from "./Icon.vue";
import Knob from "./Knob.vue";
import Platter from "./Platter.vue";
import Slider from "./Slider.vue";

const { player, state, current, progress, quality } = usePlayer();
const { equaliser } = useSettings();
const route = useRoute();
const router = useRouter();
const onNow = computed(() => route.name === "now");
function open() {
  if (!onNow.value) void router.push({ name: "now" });
}

const volume = computed({
  get: () => state.value.volume,
  set: (v) => player.setVolume(v),
});
// The dock row keeps showing the last track while it slides away.
const last = shallowRef<Song>();
watch(current, (c) => c && (last.value = c), { immediate: true });
const shown = computed(() => current.value ?? last.value);
const { elsewhere } = useSync();
// While another device has playback, say where (Now Playing has Take over).
const subtitle = computed(() =>
  elsewhere.value
    ? `Playing on ${elsewhere.value.label}`
    : [shown.value?.artist, shown.value?.album].filter(Boolean).join(" · "),
);
</script>

<template>
  <footer class="a-dock chassis" :class="{ collapsed: !current }">
    <div class="tabs">
      <div class="well nameplate">
        <div class="grille"><i v-for="n in 12" :key="n" :class="{ hot: n === 4 }"></i></div>
        <div class="plate">
          <div class="micro xs">Model</div>
          <div class="micro ink ellipsis">melomane · DAP-PWA</div>
        </div>
      </div>
      <RouterLink to="/" class="tile" :class="{ 'is-on': route.name === 'home' }" aria-label="Home">
        <span v-if="route.name === 'home'" class="led on"></span>
        <Icon name="home" />
      </RouterLink>
      <RouterLink
        to="/profile"
        class="tile"
        :class="{ 'is-on': route.name === 'profile' }"
        aria-label="Settings"
      >
        <span v-if="route.name === 'profile'" class="led on"></span>
        <Icon name="settings" />
      </RouterLink>
      <RouterLink
        to="/library"
        class="tile"
        :class="{ 'is-on': route.name === 'library' }"
        aria-label="Library"
      >
        <span v-if="route.name === 'library'" class="led on"></span>
        <Icon name="search" />
      </RouterLink>
      <RouterLink
        to="/favorites"
        class="tile"
        :class="{ 'is-on': route.name === 'favorites' }"
        aria-label="Favorites"
      >
        <span v-if="route.name === 'favorites'" class="led on"></span>
        <Icon name="heart" />
      </RouterLink>
      <button
        class="tile"
        :class="{ 'is-on': onNow }"
        aria-label="Now playing"
        :aria-current="onNow ? 'page' : undefined"
        :disabled="!current"
        @click="open()"
      >
        <span v-if="onNow" class="led on"></span>
        <Icon name="queue" />
      </button>
      <!-- The equaliser page; the LED says whether it's on. -->
      <RouterLink
        to="/equaliser"
        class="tile"
        :class="{ 'is-on': route.name === 'equaliser' }"
        :aria-label="`Equaliser (${equaliser.on ? 'on' : 'off'})`"
      >
        <span v-if="equaliser.on" class="led on"></span>
        <Icon name="eq" />
      </RouterLink>
    </div>
    <div
      class="np"
      :inert="!current"
      role="button"
      tabindex="0"
      @click="open()"
      @keydown.enter="open()"
    >
      <template v-if="shown">
        <Platter :cover-art="shown.coverArt" mini />
        <div class="meta">
          <b class="ellipsis title">{{ shown.title }}</b>
          <span class="micro xs ellipsis">{{ subtitle }}</span>
          <div class="hair" :style="{ '--v': progress }"><i></i></div>
        </div>
        <div class="keys" @click.stop>
          <FavoriteSwitch kind="song" :item="shown" small />
          <button
            class="tile hero"
            :aria-label="state.playing ? 'Pause' : 'Play'"
            @click="player.toggle()"
          >
            <Icon :name="state.playing ? 'pause' : 'play'" />
          </button>
          <button
            class="tile"
            aria-label="Next"
            :disabled="!hasNext(state.queue)"
            @click="player.next()"
          >
            <Icon name="next" :size="16" />
          </button>
        </div>
      </template>
    </div>
  </footer>

  <Transition name="bar">
    <footer v-if="current && !onNow" class="a-bar chassis">
      <div class="np" role="button" tabindex="0" @click="open()" @keydown.enter="open()">
        <Platter :cover-art="current.coverArt" mini />
        <div class="meta">
          <b class="ellipsis title">{{ current.title }}</b>
          <span class="micro xs ellipsis">{{ subtitle }}</span>
        </div>
        <FavoriteSwitch kind="song" :item="current" small />
      </div>
      <div class="transport" data-sfx="transport">
        <button
          class="tile"
          :class="{ 'is-on': state.queue.shuffle }"
          aria-label="Shuffle"
          :aria-pressed="state.queue.shuffle"
          @click="player.setShuffle(!state.queue.shuffle)"
        >
          <Icon name="shuffle" :size="16" />
        </button>
        <button
          class="tile"
          aria-label="Previous"
          :disabled="!hasPrevious(state.queue) && state.position < 1"
          @click="player.previous()"
        >
          <Icon name="prev" :size="17" />
        </button>
        <button
          class="tile hero"
          :aria-label="state.playing ? 'Pause' : 'Play'"
          @click="player.toggle()"
        >
          <Icon :name="state.playing ? 'pause' : 'play'" :size="20" />
        </button>
        <button
          class="tile"
          aria-label="Next"
          :disabled="!hasNext(state.queue)"
          @click="player.next()"
        >
          <Icon name="next" :size="17" />
        </button>
        <button
          class="tile repeat"
          :class="{ 'is-on': state.queue.repeat !== 'off' }"
          :aria-label="`Repeat: ${state.queue.repeat}`"
          @click="player.cycleRepeat()"
        >
          <Icon name="repeat" :size="16" />
          <span v-if="state.queue.repeat === 'one'" class="one">1</span>
        </button>
      </div>
      <div>
        <div class="times">
          <span class="micro">{{ formatTime(state.position) }}</span>
          <span v-if="quality" class="micro xs ellipsis quality" title="Playback quality">
            {{ quality }}
          </span>
          <span class="micro">{{ formatTime(state.duration) }}</span>
        </div>
        <Slider
          label="Position"
          :value="progress"
          @change="(v) => player.seek(v * state.duration)"
        />
      </div>
      <div class="right">
        <Knob v-model="volume" label="Volume" class="sm" />
        <RouterLink to="/now" class="tile queue" aria-label="Now playing">
          <Icon name="queue" :size="17" />
        </RouterLink>
      </div>
    </footer>
  </Transition>
</template>

<style scoped>
.times .quality {
  min-width: 0;
  padding: 0 8px;
  /* Muted on dark tones (theme.ts sets --quality). */
  color: var(--quality, var(--hero-dark));
}
/* Both float over the bottom of the page (.page leaves room for them). */
.a-dock,
.a-bar {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
}

/* Dock: fixed row height so "collapsed" can push it down by exactly one row + gap. */
.a-dock {
  --np-h: 48px;
  transition: transform 0.28s ease-in;
}
.a-dock .np {
  height: var(--np-h);
}
.a-dock.collapsed {
  transform: translateY(calc(var(--np-h) + 12px));
}
.a-dock:not(.collapsed) {
  transition: transform 0.5s cubic-bezier(0.34, 1.2, 0.64, 1);
}
/* Chassis below the dock's edge, so the overshoot doesn't show a gap. */
.a-dock::after {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  top: 100%;
  height: 32px;
  background: var(--tile-b);
}

/* Desktop bar: slide in from below the screen edge (its bottom margin included). */
.bar-enter-active {
  transition: transform 0.5s cubic-bezier(0.34, 1.3, 0.64, 1);
}
.bar-leave-active {
  transition: transform 0.28s ease-in;
}
.bar-enter-from,
.bar-leave-to {
  transform: translateY(calc(100% + 20px));
}

@media (prefers-reduced-motion: reduce) {
  .a-dock,
  .a-dock:not(.collapsed),
  .bar-enter-active,
  .bar-leave-active {
    transition: none;
  }
}
.np {
  cursor: pointer;
}
.plate {
  min-width: 0;
}
.meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.keys {
  align-items: center;
}
.title {
  font-size: 14px;
  font-weight: 700;
}
.tile:disabled {
  opacity: 0.45;
  cursor: default;
}
.repeat {
  position: relative;
}
.one {
  position: absolute;
  right: 6px;
  bottom: 4px;
  font: 700 9px var(--font-mono);
  color: var(--hero);
}
.queue {
  width: 46px;
  height: 46px;
  padding: 0;
}
</style>
