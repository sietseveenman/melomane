<script setup lang="ts">
import { computed, ref } from "vue";
import { pad2 } from "@/composables/useHomeFeed";
import { feedback } from "@/feedback";
import { useListMotion } from "@/composables/useListMotion";
import { formatTime } from "@/format";
import { hasNext, hasPrevious } from "@/queue";
import { usePressedKey } from "@/stores/keyboard";
import { usePlayer } from "@/stores/player";
import { observePageControls } from "@/stores/pageControls";
import { useRadio } from "@/stores/radio";
import { useSettings } from "@/stores/settings";
import { takeOver, useSync } from "@/stores/sync";
import Icon from "@/components/Icon.vue";
import Knob from "@/components/Knob.vue";
import PhosphorCover from "@/components/home/PhosphorCover.vue";
import Scope from "@/components/now/Scope.vue";
import Slider from "@/components/Slider.vue";

const { player, state, current, progress, quality } = usePlayer();
const pressed = usePressedKey();
const { keepPlaying, equaliser } = useSettings();
const { elsewhere } = useSync();

// Coming here with the radio switched off: back to the queue, also for the player bar and the
// play key. A station that's on keeps playing until the music does.
const radio = useRadio();
if (current.value && !radio.on.value) radio.leave();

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
const fromDownloads = computed(() => queue.value.source?.kind === "downloads");
const upNext = computed(() =>
  queue.value.items.map((item, index) => ({ item, index })).slice(queue.value.index + 1),
);
// Shuffle and repeat are vertical switches beside the transport on desktop (on at the
// top; repeat's three stops One / All / Off, top to bottom), and horizontal switches in
// the queue's header on phones (Off / All / One, left to right). A click flips or cycles.
const repeatLabel = { off: "Off", all: "All", one: "One" } as const;
const repeatIcon = { off: "repeatOff", all: "repeat", one: "repeatOne" } as const;
/** Vertical switch stop, counted from the top; also the click's pitch (One highest). */
const repeatPos = { one: 0, all: 1, off: 2 } as const;
/** Horizontal switch stop, counted from the left. */
const repeatStop = { off: 0, all: 1, one: 2 } as const;
// Each snaps with a click (src/feedback), pitched higher toward on / One.
function flipShuffle() {
  const on = !queue.value.shuffle;
  player.setShuffle(on);
  feedback.snap(on ? 1.1 : 0.9);
}
function cycleRepeat() {
  player.cycleRepeat();
  feedback.snap(1.1 - repeatPos[queue.value.repeat] * 0.1);
}

// The mini player slides away while these controls are on screen.
const controls = ref<HTMLElement>();
observePageControls(controls);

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
  scroller: list,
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
        <div class="module deck">
          <Scope>
            <!-- The equaliser, at the display's bottom right, and whether it's on. -->
            <template #cell>
              <RouterLink
                to="/equaliser"
                class="crt-cell eq-cell"
                :aria-label="`Equaliser (${equaliser.on ? 'on' : 'off'})`"
              >
                <span class="micro xs">EQ</span>
                <b :class="{ ph: equaliser.on }">
                  {{ equaliser.on ? "On" : "Off" }}
                </b>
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
          <div class="seek">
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
          <div ref="controls" class="controls">
            <div class="transport keybed" data-sfx="transport">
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

            <!-- Desktop play modes: vertical switches, icon above, label below; a click
                 flips/cycles. Phones get horizontal switches in the queue's header. -->
            <div class="modes" data-sfx="off">
              <button
                class="mode"
                :style="{ '--pos': queue.shuffle ? 0 : 1 }"
                :aria-pressed="queue.shuffle"
                aria-label="Shuffle"
                @click="flipShuffle"
              >
                <Icon name="shuffle" :size="18" class="m-icon" />
                <span class="vswitch slot" :class="{ 'is-on': queue.shuffle }" aria-hidden="true">
                  <span class="stop"></span>
                  <span class="stop off"></span>
                </span>
                <span class="micro">{{ queue.shuffle ? "Shuf" : "Off" }}</span>
              </button>
              <button
                class="mode"
                :style="{ '--pos': repeatPos[queue.repeat] }"
                :aria-label="`Repeat: ${repeatLabel[queue.repeat].toLowerCase()}`"
                @click="cycleRepeat"
              >
                <Icon :name="repeatIcon[queue.repeat]" :size="18" class="m-icon" />
                <span
                  class="vswitch slot"
                  :class="{ 'is-on': queue.repeat !== 'off' }"
                  aria-hidden="true"
                >
                  <span class="stop"></span>
                  <span class="stop"></span>
                  <span class="stop off"></span>
                </span>
                <span class="micro">{{ repeatLabel[queue.repeat] }}</span>
              </button>
            </div>

            <div class="volume">
              <Knob v-model="volume" label="Volume" />
              <span class="level">
                <Icon :name="volumeIcon" :size="14" :class="{ muted: volume === 0 }" />
                <!-- A hidden "100%" in the same cell keeps the width (and so the icon) from
                     moving as the value changes. -->
                <span class="micro ink pct">
                  <span aria-hidden="true">100%</span>
                  <span>{{ Math.round(volume * 100) }}%</span>
                </span>
              </span>
            </div>
          </div>
        </div>
      </div>

      <div class="col col-q">
        <div class="module">
          <div class="q-head plate-head">
            <span class="q-actions">
              <span class="micro ink">Up next</span>
              <button v-if="upNext.length" class="pill second sm" @click="player.clearUpcoming()">
                Clear
              </button>
            </span>
            <span class="q-actions q-modes">
              <button
                type="button"
                role="switch"
                class="q-mode"
                :aria-checked="queue.shuffle"
                aria-label="Shuffle"
                data-sfx="off"
                @click="flipShuffle"
              >
                <Icon name="shuffle" :size="14" />
                <span class="switch sm" :class="{ 'is-on': queue.shuffle }"></span>
              </button>
              <button
                type="button"
                class="q-mode"
                :aria-label="`Repeat: ${repeatLabel[queue.repeat].toLowerCase()}`"
                :title="`Repeat: ${repeatLabel[queue.repeat]}`"
                data-sfx="off"
                @click="cycleRepeat"
              >
                <Icon :name="repeatIcon[queue.repeat]" :size="14" />
                <span
                  class="switch sm tri"
                  :class="{ 'is-on': queue.repeat !== 'off' }"
                  :style="{ '--pos': repeatStop[queue.repeat] }"
                >
                  <i class="stop off"></i><i class="stop"></i><i class="stop"></i>
                </span>
              </button>
            </span>
          </div>
          <div class="crt">
            <div class="crt-screen feed">
              <div
                v-if="upNext.length"
                ref="list"
                class="crt-scroll q-list"
                :class="{ dragging: drag, settling: settle }"
              >
                <div
                  v-for="{ item, index } in upNext"
                  :key="item.key"
                  :data-index="index"
                  :data-key="item.key"
                  class="entry"
                  :class="{ dragging: drag?.from === index, leaving: leaving.has(item.key) }"
                  :style="rowStyle(item.key, index)"
                >
                  <span
                    class="grip"
                    aria-hidden="true"
                    @pointerdown="dragStart($event, index)"
                    @pointermove="dragMove"
                    @pointerup="dragEnd"
                    @pointercancel="dragCancel"
                  >
                    <Icon name="grip" :size="16" />
                  </span>
                  <button type="button" class="crt-row" @click="player.jumpTo(index)">
                    <span class="crt-num ph">{{ pad2(index + 1) }}</span>
                    <PhosphorCover :id="item.track.coverArt" :size="96" />
                    <span class="txt">
                      <span class="t ellipsis">{{ item.track.title }}</span>
                      <span class="s ellipsis">{{ item.track.artist }}</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    class="remove"
                    :aria-label="`Remove ${item.track.title} from queue`"
                    @click="removeItem(item.key)"
                  >
                    <Icon name="close" :size="14" />
                  </button>
                </div>
              </div>
              <p v-else class="crt-empty">
                {{
                  !keepPlaying
                    ? "Nothing queued"
                    : fromDownloads
                      ? "Your downloads follow again, reshuffled"
                      : "Similar songs follow when this one ends"
                }}
              </p>
            </div>
          </div>
          <!-- Below the list, where the queue runs out. -->
          <label class="keep">
            <span>
              <b>Keep playing</b>
              <span class="micro xs">{{
                fromDownloads
                  ? "Reshuffle your downloads when the queue runs out"
                  : "Add similar songs when the queue runs out"
              }}</span>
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
      <div class="plate-head"><span class="micro ink">Nothing playing</span></div>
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
}
.col {
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-width: 0;
}
/* The way to the equaliser: a readout cell that lights up like the CRT's tabs. */
.eq-cell {
  color: inherit;
  text-decoration: none;
}
.eq-cell:hover,
.eq-cell:focus-visible {
  border-color: var(--phosphor);
}
/* The playing track, as a row at the top of the CRT screen (Home's log rows). */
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
.crt-row .txt {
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
.seek {
  margin-block: 6px;
}
.seek .slider {
  --h: 38px;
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
  grid-template-columns: repeat(3, 1fr);
}
.transport .tile {
  --skirt: 10px;
  --dish: 18px;
  --half: 44px;
  padding: 16px 8px;
}
/* Shuffle and repeat (desktop): each an icon over a vertical switch, label below. */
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
  outline: 2px solid var(--hero-mark);
  outline-offset: 2px;
}
.m-icon {
  color: var(--muted);
  transition: color 0.2s ease;
}
.vswitch {
  --stop: 16px;
  display: flex;
  flex-direction: column;
  width: 24px;
  padding: 1px;
}
/* The thumb slides to stop --pos, counted from the top (set inline). */
.vswitch::after {
  width: var(--stop);
  height: var(--stop);
  transform: translateY(calc(var(--stop) * var(--pos, 0)));
}
.volume {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  color: var(--muted);
}
.volume .level {
  position: relative; /* above the knob's shadow */
  display: flex;
  align-items: center;
  gap: 5px;
}
.volume .pct {
  line-height: 1;
  display: grid;
  justify-items: start;
  font-variant-numeric: tabular-nums;
  transform: translateY(10%);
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
  outline: 2px solid var(--hero-mark);
  outline-offset: 2px;
}
/* Phones: the switches join this row, so it closes up; the smallest have no room for screws. */
@container dev (max-width: 480px) {
  .q-head,
  .q-head .q-actions {
    gap: 6px;
  }
}
@container dev (max-width: 380px) {
  .q-head::before,
  .q-head::after {
    display: none;
  }
  .q-head .micro {
    white-space: normal;
  }
  .q-head,
  .q-head .q-actions {
    gap: 4px;
  }
}
.q-actions {
  white-space: nowrap;
  display: flex;
  align-items: center;
  gap: 12px;
}
.q-mode {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0;
  background: none;
  border: 0;
  color: var(--muted);
  cursor: pointer;
}
.q-mode .switch {
  display: block;
}
/* Repeat: three stops; the puck slides to stop --pos (set inline), counted from the left. */
.q-mode .switch.tri {
  --stop: 16px;
  display: flex;
  width: auto;
  padding: 1px; /* lines the stops up with the disc */
}
.q-mode .switch.tri::after,
.q-mode .switch.tri.is-on::after {
  transform: translateX(calc(var(--stop) * var(--pos, 0)));
}
/* Its light is the off stop's. */
.tri::before {
  display: none;
}
.q-mode:focus-visible {
  outline: 2px solid var(--hero-mark);
  outline-offset: 4px;
  border-radius: 999px;
}
/* The queue, on a CRT like the radio's stations: it scrolls inside the screen, which is as
   high as its rows until the panel fills the window. */
.feed {
  max-height: clamp(230px, 100cqh - 320px, 480px);
}
.q-list {
  isolation: isolate; /* a dragged row stays under the scanlines */
}
.entry {
  display: flex;
  align-items: center;
  border-bottom: 1px dashed color-mix(in srgb, var(--phosphor) 14%, transparent);
  /* A text selection (or iOS's long-press callout) would hijack drag-to-reorder. */
  -webkit-user-select: none;
  user-select: none;
  -webkit-touch-callout: none;
  transition:
    opacity 0.14s ease,
    transform 0.14s ease;
}
.entry:last-child {
  border-bottom: 0;
}
.entry .crt-row {
  flex: 1;
  min-width: 0;
  grid-template-columns: 22px 44px minmax(0, 1fr);
  padding-inline: 8px;
  border-bottom: 0;
}
/* The whole row lights up, the grip's and the cross's parts too. */
@media (hover: hover) {
  .entry:hover {
    background: color-mix(in srgb, var(--phosphor) 10%, transparent);
  }
}
.entry .crt-row:hover:not(:focus-visible) {
  background: none;
}
/* No native image drag; clicks land on the row. */
.entry :deep(img) {
  pointer-events: none;
}
.q-list.dragging .entry {
  transition: transform 0.18s ease;
}
/* Opaque: it slides over the other rows. */
.q-list .entry.dragging {
  position: relative;
  z-index: 2;
  transition: none;
  background: color-mix(in srgb, var(--phosphor) 18%, var(--crt-bg));
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--phosphor) 45%, transparent);
}
.entry.leaving {
  opacity: 0;
  transform: scale(0.96);
  pointer-events: none;
}
.q-list.settling .entry {
  transition: none;
}
.grip,
.remove {
  flex: none;
  align-self: stretch;
  display: flex;
  align-items: center;
  color: color-mix(in srgb, var(--phosphor) 55%, transparent);
}
.grip {
  padding-inline: 10px 4px;
  cursor: grab;
  touch-action: none;
}
.remove {
  padding: 0 14px;
  background: none;
  border: 0;
  cursor: pointer;
}
/* Phones: the display reaches closer to the panel's sides, for room for the titles; the
   smallest leave out the numbers. */
@container dev (max-width: 639px) {
  .col-q .crt {
    margin-inline: calc(10px - var(--pad));
    padding: 8px;
  }
  .entry .crt-row {
    gap: 10px;
    padding-inline: 4px;
  }
}
@container dev (max-width: 380px) {
  .entry .crt-row {
    grid-template-columns: 44px minmax(0, 1fr);
  }
  .entry .crt-num {
    display: none;
  }
}
.grip:hover,
.remove:hover,
.remove:focus-visible {
  color: var(--phosphor);
}
.remove:focus-visible {
  outline: 1px solid var(--phosphor);
  outline-offset: -4px;
}
/* Shuffle and repeat: vertical switches beside the transport on desktop, horizontal ones
   in the queue's header on phones. Last, so they win over .modes / .q-actions above. */
@container dev (min-width: 900px) {
  .q-modes {
    display: none;
  }
}
@container dev (max-width: 899px) {
  .modes {
    display: none;
  }
}
</style>
