<script setup lang="ts">
// Mini player: a bottom dock on phones, a transport bar on
// desktop. Both are rendered; container queries in tactile.css show one. The dock's
// top row is the phone navigation (phones have no header): Radio, Now playing, Settings,
// Library and Favorites keys. It's always there; the now-playing row is its bottom row, only up while
// something plays, and tapping it opens Now Playing (which also has the equaliser).
//
// While the radio is the current source (stores/radio) both show the station instead, with a
// display and a knob to switch it on and off, and open the Radio page.
//
// Both float over the page and slide with transforms only (no layout animation):
// - Phones: with nothing playing, the whole dock is pushed down by the row's height, so
//   the row sits below the screen edge and the tabs where the row would be.
// - Desktop: the bar slides up from below the screen edge.
// On /now (and /radio, for the radio) both slide away, the dock down to its tabs, while the
// page's own controls are on screen, and come back once they're scrolled out of view
// (stores/pageControls).
import { computed, ref, shallowRef, watch } from "vue";
import type { Song } from "@/api";
import { useRoute, useRouter } from "vue-router";
import { formatTime } from "@/format";
import { hasNext, hasPrevious } from "@/queue";
import { hostOf } from "@/radio/radio";
import { release } from "@/release";
import { usePressedKey } from "@/stores/keyboard";
import { usePageControlsVisible } from "@/stores/pageControls";
import { usePlayer } from "@/stores/player";
import { useRadio } from "@/stores/radio";
import { useSync } from "@/stores/sync";
import FavoriteSwitch from "./FavoriteSwitch.vue";
import Icon from "./Icon.vue";
import Knob from "./Knob.vue";
import PowerKnob from "./PowerKnob.vue";
import Slider from "./Slider.vue";
import StationScope from "./StationScope.vue";
import Ticker from "./Ticker.vue";

const { player, state, current, progress, quality } = usePlayer();
const pressed = usePressedKey();
const route = useRoute();
const router = useRouter();
const {
  active: radioActive,
  on: radioOn,
  station,
  state: radioState,
  signal,
  song,
  visualized,
  powered,
} = useRadio();
/** The full view of what's in the mini player. */
const home = computed(() => (radioActive.value ? "radio" : "now"));
const atHome = computed(() => route.name === home.value);
const pageControls = usePageControlsVisible();
/** The now-playing row / bar is shown: something's loaded, and its page's controls aren't in view. */
const showNp = computed(
  () => (radioActive.value || !!current.value) && !(atHome.value && pageControls.value),
);
/** How long the phone's row stays after a pause: to resume, and so the tabs don't slide under
 * the thumb that just paused. */
const LINGER_MS = 4000;
const sounding = computed(() => (radioActive.value ? radioOn.value : state.value.playing));
const lingering = ref(false);
let linger: ReturnType<typeof setTimeout> | undefined;
watch(sounding, (on) => {
  clearTimeout(linger);
  lingering.value = !on;
  if (!on) linger = setTimeout(() => (lingering.value = false), LINGER_MS);
});
/** The phone's row: only while something plays, and never for the radio on its own page. */
const dockUp = computed(
  () =>
    showNp.value &&
    (sounding.value || lingering.value) &&
    !(radioActive.value && route.name === "radio"),
);
function open() {
  if (!atHome.value) void router.push({ name: home.value });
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
  <footer class="a-dock chassis" :class="{ collapsed: !dockUp }">
    <div class="tabs">
      <div class="well nameplate">
        <div class="grille"><i v-for="n in 12" :key="n" :class="{ hot: n === 4 }"></i></div>
        <div class="plate">
          <div class="micro xs">Model {{ release }}</div>
          <div class="micro ink ellipsis">Melomane // DAP-PWA</div>
        </div>
      </div>
      <div class="keybed row">
        <RouterLink
          to="/radio"
          class="tile"
          :class="{ 'is-on': route.name === 'radio' }"
          aria-label="Radio"
        >
          <Icon name="radio" />
        </RouterLink>
        <RouterLink
          to="/now"
          class="tile"
          :class="{ 'is-on': route.name === 'now' }"
          aria-label="Now playing"
        >
          <Icon name="queue" />
        </RouterLink>
        <RouterLink
          to="/settings"
          class="tile"
          :class="{ 'is-on': route.name === 'settings' }"
          aria-label="Settings"
        >
          <Icon name="settings" />
        </RouterLink>
        <RouterLink
          to="/library"
          class="tile"
          :class="{ 'is-on': route.name === 'library' }"
          aria-label="Library"
        >
          <Icon name="search" />
        </RouterLink>
        <RouterLink
          to="/favorites"
          class="tile"
          :class="{ 'is-on': route.name === 'favorites' }"
          aria-label="Favorites"
        >
          <Icon name="heart" />
        </RouterLink>
      </div>
    </div>
    <div
      class="np"
      :inert="!dockUp"
      role="button"
      tabindex="0"
      @click="open()"
      @keydown.enter="open()"
    >
      <template v-if="radioActive && station">
        <div class="meta">
          <b class="ellipsis title">{{ station.name }}</b>
          <Ticker class="micro xs" :text="radioState.error ?? song ?? `Radio · ${signal}`" />
        </div>
        <Icon name="forward" :size="16" class="go" aria-hidden="true" />
        <div class="keys" @click.stop @keydown.enter.stop>
          <StationScope v-if="visualized" class="dock-scope" />
          <PowerKnob v-model="powered" small />
        </div>
      </template>
      <template v-else-if="shown">
        <div class="meta">
          <b class="ellipsis title">{{ shown.title }}</b>
          <span class="micro xs ellipsis">{{ subtitle }}</span>
          <div class="hair" :style="{ '--v': progress }"><i></i></div>
        </div>
        <!-- The row opens Now Playing (shuffle, repeat, EQ live there). -->
        <Icon name="forward" :size="16" class="go" aria-hidden="true" />
        <div class="keys" @click.stop @keydown.enter.stop>
          <FavoriteSwitch kind="song" :item="shown" small vertical />
          <div class="keybed row">
            <button
              class="tile"
              :class="{ 'is-pressed': pressed === 'previous' }"
              aria-label="Previous"
              :disabled="!hasPrevious(state.queue) && state.position < 1"
              @click="player.previous()"
            >
              <Icon name="prev" :size="16" />
            </button>
            <button
              class="tile hero"
              :class="{ 'is-pressed': pressed === 'toggle' }"
              :aria-label="state.playing ? 'Pause' : 'Play'"
              @click="player.toggle()"
            >
              <Icon :name="state.playing ? 'pause' : 'play'" />
            </button>
            <button
              class="tile"
              :class="{ 'is-pressed': pressed === 'next' }"
              aria-label="Next"
              :disabled="!hasNext(state.queue)"
              @click="player.next()"
            >
              <Icon name="next" :size="16" />
            </button>
          </div>
        </div>
      </template>
    </div>
  </footer>

  <Transition name="bar">
    <footer v-if="radioActive && station && showNp" class="a-bar chassis">
      <div class="np" role="button" tabindex="0" @click="open()" @keydown.enter="open()">
        <div class="meta">
          <b class="ellipsis title">{{ station.name }}</b>
          <Ticker class="micro xs" :text="radioState.error ?? song ?? hostOf(station)" />
        </div>
      </div>
      <PowerKnob v-model="powered" small />
      <StationScope label />
      <div class="right">
        <Knob v-model="volume" label="Volume" class="sm" />
        <RouterLink to="/radio" class="tile queue" aria-label="Radio">
          <Icon name="radio" :size="17" />
        </RouterLink>
      </div>
    </footer>
    <footer v-else-if="current && showNp" class="a-bar chassis">
      <div class="np" role="button" tabindex="0" @click="open()" @keydown.enter="open()">
        <div class="meta">
          <b class="ellipsis title">{{ current.title }}</b>
          <span class="micro xs ellipsis">{{ subtitle }}</span>
        </div>
        <FavoriteSwitch kind="song" :item="current" small vertical />
      </div>
      <div class="transport keybed row" data-sfx="transport">
        <button
          class="tile"
          :class="{ 'is-on': state.queue.shuffle, 'is-pressed': pressed === 'shuffle' }"
          aria-label="Shuffle"
          :aria-pressed="state.queue.shuffle"
          @click="player.setShuffle(!state.queue.shuffle)"
        >
          <Icon name="shuffle" :size="16" />
        </button>
        <button
          class="tile"
          :class="{ 'is-pressed': pressed === 'previous' }"
          aria-label="Previous"
          :disabled="!hasPrevious(state.queue) && state.position < 1"
          @click="player.previous()"
        >
          <Icon name="prev" :size="17" />
        </button>
        <button
          class="tile hero"
          :class="{ 'is-pressed': pressed === 'toggle' }"
          :aria-label="state.playing ? 'Pause' : 'Play'"
          @click="player.toggle()"
        >
          <Icon :name="state.playing ? 'pause' : 'play'" :size="20" />
        </button>
        <button
          class="tile"
          :class="{ 'is-pressed': pressed === 'next' }"
          aria-label="Next"
          :disabled="!hasNext(state.queue)"
          @click="player.next()"
        >
          <Icon name="next" :size="17" />
        </button>
        <button
          class="tile repeat"
          :class="{ 'is-on': state.queue.repeat !== 'off', 'is-pressed': pressed === 'repeat' }"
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
  color: var(--quality, var(--hero-text));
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
  --np-h: 54px;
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
.dock-scope {
  width: 104px;
}
.title {
  font-size: 14px;
  font-weight: 700;
}
.repeat {
  position: relative;
}
.one {
  position: absolute;
  right: 9px;
  bottom: 8px;
  font: 700 9px var(--font-mono);
  color: var(--key-on);
}
.queue {
  --skirt: 6px;
  --dish: 13px;
  --half: 26px;
  width: 52px;
  height: 52px;
  padding: 0;
}
</style>
