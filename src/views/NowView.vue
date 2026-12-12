<script setup lang="ts">
import { computed, ref } from "vue";
import { pad2 } from "@/composables/useHomeFeed";
import { feedback } from "@/feedback";
import { useListMotion } from "@/composables/useListMotion";
import { formatTime } from "@/format";
import { hasNext, hasPrevious } from "@/queue";
import { usePressedKey } from "@/stores/keyboard";
import { usePlayer } from "@/stores/player";
import { useSettings } from "@/stores/settings";
import { takeOver, useSync } from "@/stores/sync";
import Cover from "@/components/Cover.vue";
import Icon from "@/components/Icon.vue";
import Knob from "@/components/Knob.vue";
import PhosphorCover from "@/components/home/PhosphorCover.vue";
import Scope from "@/components/now/Scope.vue";
import Slider from "@/components/Slider.vue";

const { player, state, current, progress, quality } = usePlayer();
const pressed = usePressedKey();
const { keepPlaying, equaliser } = useSettings();
const { elsewhere } = useSync();

const volume = computed({
  get: () => state.value.volume,
  set: (v) => player.setVolume(v),
});
/** Speaker with one to three arcs as the volume goes up; crossed out at 0. */
const volumeIcon = computed(() => {
  const v = volume.value;
  return v === 0 ? "mute" : v <= 1 / 3 ? "vol1" : v <= 2 / 3 ? "vol2" : "vol3";
});
const queue = computed(() => state.value.queue);
const upNext = computed(() =>
  queue.value.items.map((item, index) => ({ item, index })).slice(queue.value.index + 1),
);
// Shuffle and repeat are vertical switches (on at the top): shuffle has two stops, repeat
// three (One / All / Off, top to bottom); a click flips or cycles them.
const repeatLabel = { off: "Off", all: "All", one: "One" } as const;
const repeatIcon = { off: "repeatOff", all: "repeat", one: "repeatOne" } as const;
/** Knob stop, counted from the top. */
const repeatPos = { one: 0, all: 1, off: 2 } as const;
// Each snaps into its stop with a click (src/feedback), pitched higher toward the top.
function flipShuffle() {
  const on = !queue.value.shuffle;
  player.setShuffle(on);
  feedback.snap(on ? 1.1 : 0.9);
}
function cycleRepeat() {
  player.cycleRepeat();
  feedback.snap(1.1 - repeatPos[queue.value.repeat] * 0.1);
}

// Drag to reorder and animated removal (see useListMotion).
const list = ref<HTMLElement>();
const {
  drag,
  settle,
  leaving,
  rowStyle,
  dragStart,
  dragMove,
  dragEnd,
  dragCancel,
  removeWithMotion,
} = useListMotion(list, {
  first: () => queue.value.index + 1,
  keyAt: (i) => queue.value.items[i]!.key,
  move: (from, to) => player.move(from, to),
});

function removeItem(key: number) {
  void removeWithMotion(key, () => {
    // Look the index up now: the queue may have changed while the row faded out.
    const index = queue.value.items.findIndex((i) => i.key === key);
    if (index < 0) return false;
    player.remove(index);
  });
}
</script>

<template>
  <div class="page">
    <div v-if="current" class="np-grid">
      <div class="col">
        <Scope>
          <!-- The equaliser, at the display's top right; the LED says whether it's on. -->
          <template #head>
            <RouterLink
              to="/equaliser"
              class="crt-tab eq-tab"
              :aria-label="`Equaliser (${equaliser.on ? 'on' : 'off'})`"
            >
              <span class="led" :class="{ on: equaliser.on }"></span>
              EQ
            </RouterLink>
          </template>
          <component
            :is="current.albumId ? 'RouterLink' : 'div'"
            :to="current.albumId ? `/album/${current.albumId}` : undefined"
            class="crt-row now-row"
          >
            <span class="crt-num ph">{{ pad2(queue.index + 1) }}</span>
            <PhosphorCover :id="current.coverArt" :size="96" />
            <span class="txt">
              <h1 class="t ellipsis">{{ current.title }}</h1>
              <span class="s ellipsis">
                {{ [current.artist, current.album].filter(Boolean).join(" · ") }}
              </span>
            </span>
            <span class="when">
              <span class="crt-num ph">
                {{ formatTime(state.position) }} / {{ formatTime(state.duration) }}
              </span>
              <span class="s">
                Trk {{ pad2(queue.index + 1) }}/{{ pad2(queue.items.length) }}
              </span>
              <span v-if="quality" class="s ph2" title="Playback quality">{{ quality }}</span>
            </span>
          </component>
        </Scope>

        <div class="module deck">
          <div class="well seek">
            <Slider
              label="Position"
              :value="progress"
              @change="(v) => player.seek(v * state.duration)"
            />
          </div>
          <p v-if="state.error" class="micro hot">{{ state.error }}</p>
          <div v-if="elsewhere" class="well elsewhere">
            <span class="led yellow on"></span>
            <span class="micro ink ellipsis">Playing on {{ elsewhere.label }}</span>
            <button class="pill sm hero" @click="takeOver()">Take over</button>
          </div>
          <div class="controls">
            <div class="transport" data-sfx="transport">
              <button
                class="tile"
                :class="{ 'is-pressed': pressed === 'previous' }"
                :disabled="!hasPrevious(queue) && state.position < 1"
                @click="player.previous()"
              >
                <span class="disc"><Icon name="prev" :size="17" /></span>
                <span class="micro">Prev</span>
              </button>
              <button
                class="tile hero"
                :class="{ 'is-pressed': pressed === 'toggle' }"
                @click="player.toggle()"
              >
                <span class="disc"
                  ><Icon :name="state.playing ? 'pause' : 'play'" :size="20"
                /></span>
                <span class="micro">{{ state.playing ? "Pause" : "Play" }}</span>
              </button>
              <button
                class="tile"
                :class="{ 'is-pressed': pressed === 'next' }"
                :disabled="!hasNext(queue)"
                @click="player.next()"
              >
                <span class="disc"><Icon name="next" :size="17" /></span>
                <span class="micro">Next</span>
              </button>
            </div>

            <!-- Play modes: vertical switches, icon above, label below; a click flips/cycles. -->
            <div class="modes" data-sfx="off">
              <button
                class="mode"
                :class="{ on: queue.shuffle }"
                :style="{ '--pos': queue.shuffle ? 0 : 1 }"
                :aria-pressed="queue.shuffle"
                aria-label="Shuffle"
                @click="flipShuffle"
              >
                <Icon name="shuffle" :size="18" class="m-icon" />
                <span class="vswitch" aria-hidden="true">
                  <span class="stop"></span>
                  <span class="stop"></span>
                </span>
                <span class="micro">{{ queue.shuffle ? "Shuf" : "Off" }}</span>
              </button>
              <button
                class="mode"
                :class="{ on: queue.repeat !== 'off' }"
                :style="{ '--pos': repeatPos[queue.repeat] }"
                :aria-label="`Repeat: ${repeatLabel[queue.repeat].toLowerCase()}`"
                @click="cycleRepeat"
              >
                <Icon :name="repeatIcon[queue.repeat]" :size="18" class="m-icon" />
                <span class="vswitch" aria-hidden="true">
                  <span class="stop"></span>
                  <span class="stop"></span>
                  <span class="stop"></span>
                </span>
                <span class="micro">{{ repeatLabel[queue.repeat] }}</span>
              </button>
            </div>

            <div class="well volume">
              <Icon :name="volumeIcon" :size="14" :class="{ muted: volume === 0 }" />
              <Knob v-model="volume" label="Volume" />
              <!-- A hidden "100%" in the same cell keeps the width from jumping at 100. -->
              <span class="micro ink pct">
                <span aria-hidden="true">100%</span>
                <span>{{ Math.round(volume * 100) }}%</span>
              </span>
            </div>
          </div>
        </div>
      </div>

      <div class="col col-q">
        <div class="module">
          <div class="q-head">
            <span class="micro ink">Up next</span>
            <button v-if="upNext.length" class="pill sm" @click="player.clearUpcoming()">
              Clear
            </button>
          </div>
          <p v-if="!upNext.length" class="micro">
            {{ keepPlaying ? "Similar songs follow when this one ends." : "Nothing queued." }}
          </p>
          <div ref="list" class="q-group" :class="{ dragging: drag, settling: settle }">
            <div
              v-for="{ item, index } in upNext"
              :key="item.key"
              :data-index="index"
              :data-key="item.key"
              class="track-pill q-item"
              :class="{ dragging: drag?.from === index, leaving: leaving.has(item.key) }"
              :style="rowStyle(item.key, index)"
              @click="player.jumpTo(index)"
            >
              <span
                class="grip"
                aria-hidden="true"
                @click.stop
                @pointerdown.stop="dragStart($event, index)"
                @pointermove="dragMove"
                @pointerup="dragEnd"
                @pointercancel="dragCancel"
              >
                <Icon name="grip" :size="16" />
              </span>
              <Cover :id="item.track.coverArt" :size="80" />
              <span class="t">
                <b class="ellipsis">{{ item.track.title }}</b>
                <span class="micro xs ellipsis">{{ item.track.artist }}</span>
              </span>
              <button
                class="more"
                :aria-label="`Remove ${item.track.title} from queue`"
                @click.stop="removeItem(item.key)"
              >
                <Icon name="close" :size="14" />
              </button>
            </div>
          </div>
          <!-- At the end of the list, where the queue runs out. -->
          <label class="keep">
            <span>
              <b>Keep playing</b>
              <span class="micro xs">Add similar songs when the queue runs out</span>
            </span>
            <input
              v-model="keepPlaying"
              type="checkbox"
              role="switch"
              class="switch sm"
              :class="{ 'is-on': keepPlaying }"
              @change="feedback.toggle(keepPlaying)"
            />
          </label>
        </div>
      </div>
    </div>
    <div v-else class="module empty">
      <span class="micro ink">Nothing playing</span>
      <p class="micro">Pick an album or playlist to start.</p>
      <RouterLink to="/library" class="pill sm">Library</RouterLink>
    </div>
  </div>
</template>

<style scoped>
.empty {
  align-items: flex-start;
}
.np-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 22px;
}
@container dev (min-width: 900px) {
  .np-grid {
    grid-template-columns: minmax(0, 1.15fr) minmax(320px, 0.85fr);
    align-items: start;
  }
  /* The player stays in view while a long queue scrolls past, as far from the top as
     .page's side padding (32px on desktop). */
  .col:not(.col-q) {
    position: sticky;
    top: 32px;
  }
}
.col {
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-width: 0;
}
/* The playing track, as a row at the top of the CRT screen (Home's log rows). */
.eq-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  text-decoration: none;
}
.eq-tab .led {
  width: 6px;
  height: 6px;
}
.now-row {
  grid-template-columns: 22px 56px minmax(0, 1fr) auto;
  padding: 10px 14px;
  border-bottom: 1px solid color-mix(in srgb, var(--phosphor) 25%, transparent);
  color: #e8e4d8;
  text-decoration: none;
}
div.now-row {
  cursor: default;
}
.now-row .txt {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.now-row h1 {
  margin: 0;
  font-size: 15px;
}
.now-row .when {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  text-align: right;
}
.now-row .when .crt-num {
  white-space: nowrap;
}
.now-row .when .s {
  max-width: 12em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.from {
  max-width: 55%;
  text-decoration: none;
}
.deck {
  gap: 14px;
}
.seek {
  padding: 12px 14px;
}
.elsewhere {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px 8px 14px;
}
.elsewhere .micro {
  flex: 1;
  min-width: 0;
}
.controls {
  display: flex;
  flex-wrap: wrap;
  align-items: stretch;
  gap: 14px;
}
.transport {
  flex: 1 1 200px;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
}
.transport .tile {
  padding: 10px 4px;
}
.transport .tile:disabled {
  opacity: 0.45;
}
.transport .disc {
  width: 40px;
  height: 40px;
}
.transport .hero .disc {
  width: 48px;
  height: 48px;
}
/* Shuffle and repeat share a well: each an icon over a vertical switch, label below. */
.modes {
  flex: 0 0 auto;
  display: flex;
  align-items: end;
  gap: 4px;
  padding: 6px 8px;
}
.mode {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 44px;
  padding: 4px;
  background: none;
  border: 0;
  border-radius: 12px;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.mode:focus-visible {
  outline: 2px solid var(--hero);
  outline-offset: 2px;
}
.m-icon {
  color: var(--muted);
  transition: color 0.2s ease;
}
/*.mode.on .m-icon {
  color: var(--hero-dark);
}*/
.vswitch {
  --stop: 16px;
  position: relative;
  display: flex;
  flex-direction: column;
  width: 24px;
  padding: 3px;
  border-radius: 999px;
  background: var(--groove);
  box-shadow: var(--inset-md);
  border: 1px solid var(--switch-edge);
  transition: background 0.2s ease;
}
.mode.on .vswitch {
  background: linear-gradient(180deg, var(--hero), var(--hero-dark));
  box-shadow:
    inset 2px 2px 5px rgba(0, 0, 0, 0.4),
    0 1px 0 rgba(255, 255, 255, 0.6);
}
/* The thumb slides to stop --pos, counted from the top (set inline). */
.vswitch::after {
  content: "";
  position: absolute;
  top: 3px;
  left: 3px;
  width: var(--stop);
  height: var(--stop);
  border-radius: 50%;
  background: linear-gradient(145deg, #f6f4ef, #dfddd4);
  box-shadow: 2px 2px 5px rgba(45, 43, 38, 0.35);
  pointer-events: none;
  transform: translateY(calc(var(--stop) * var(--pos, 0)));
  transition: transform 0.2s var(--switch-ease);
}
.stop {
  position: relative;
  width: var(--stop);
  height: var(--stop);
}
/* A small detent dot marks each free stop. */
.stop::before {
  content: "";
  position: absolute;
  inset: 0;
  margin: auto;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: rgba(45, 43, 38, 0.25);
}
.mode.on .stop::before {
  background: rgba(255, 255, 255, 0.45);
}
.volume {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 10px 12px;
  color: var(--muted);
}
.volume .muted {
  color: var(--hero-dark);
}
.volume .pct {
  display: grid;
  justify-items: center;
  font-variant-numeric: tabular-nums;
}
.pct > * {
  grid-area: 1 / 1;
}
.pct > :first-child {
  visibility: hidden;
}
.keep {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding-top: 10px;
  border-top: 1px solid var(--rule);
  cursor: pointer;
}
.keep b {
  display: block;
  font-size: 13px;
}
.keep .switch {
  appearance: none;
  margin: 0;
  flex: none;
}
.keep .switch:focus-visible {
  outline: 2px solid var(--hero);
  outline-offset: 2px;
}
.q-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.q-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.q-item {
  display: grid;
  grid-template-columns: 18px 40px minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
}
.q-item .cover {
  width: 40px;
  border-radius: 6px;
}
.q-item .t {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.q-group.dragging .q-item {
  transition: transform 0.18s ease;
}
.q-group .q-item.dragging {
  position: relative;
  z-index: 2;
  transition: none;
  box-shadow: var(--raise-md);
}
.q-item.leaving {
  opacity: 0;
  transform: scale(0.96);
  pointer-events: none;
}
.q-group.settling .q-item {
  transition: none;
}
.grip {
  color: var(--muted);
  cursor: grab;
  touch-action: none;
  display: flex;
}
.more {
  background: none;
  border: 0;
  color: var(--muted);
  cursor: pointer;
  padding: 6px;
}
</style>
