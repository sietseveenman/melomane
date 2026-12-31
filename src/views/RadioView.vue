<script setup lang="ts">
// Radio: a receiver for the server's internet radio stations. The CRT shows the tuned
// station with its song and a visualizer, a tuning scale with a mark per station, and the list; the tuning
// knob clicks from station to station, and another switches it on and off. Above them the
// equaliser's switch, and the way to its page. Admins can add stations and edit them. Playing is up to src/stores/radio.ts, changing to src/stores/stations.ts.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import type { RadioStation } from "@/api";
import { eqPreset } from "@/audio/equaliser";
import Icon from "@/components/Icon.vue";
import Knob from "@/components/Knob.vue";
import PowerKnob from "@/components/PowerKnob.vue";
import PhosphorCover from "@/components/home/PhosphorCover.vue";
import Ticker from "@/components/Ticker.vue";
import ScopeView from "@/components/now/ScopeView.vue";
import StationForm from "@/components/StationForm.vue";
import { useApi } from "@/composables/useApi";
import { pad2 } from "@/composables/useHomeFeed";
import { feedback } from "@/feedback";
import { hostOf } from "@/radio/radio";
import { confirmAction, openForm } from "@/stores/dialog";
import { useNetwork } from "@/stores/network";
import { observePageControls } from "@/stores/pageControls";
import { usePlayer } from "@/stores/player";
import { tapRadio, useRadio } from "@/stores/radio";
import { askRole, useRole } from "@/stores/role";
import { useSettings } from "@/stores/settings";
import { deleteStation, refreshStations, STATIONS } from "@/stores/stations";
import { toast } from "@/stores/toast";

const { player, state: playerState } = usePlayer();
const {
  state,
  station,
  on,
  searching,
  signal,
  song,
  visualized,
  bypassed,
  powered,
  dial,
  toggleStation,
  syncStations,
} = useRadio();

const { data, error, loading, reload } = useApi<RadioStation[]>(
  () => STATIONS,
  (c, signal) => c.getRadioStations({ signal }),
);
watch(data, (list) => list && syncStations(list), { immediate: true });
// Stations are edited elsewhere (Navidrome), so a list from earlier is checked again when the
// page opens and when the app is shown again. The old one stays on screen meanwhile.
const refresh = () => {
  if (!document.hidden) void refreshStations();
};
onMounted(() => {
  refresh();
  void askRole();
  document.addEventListener("visibilitychange", refresh);
  window.addEventListener("focus", refresh);
});
onBeforeUnmount(() => {
  document.removeEventListener("visibilitychange", refresh);
  window.removeEventListener("focus", refresh);
});

const stations = computed(() => data.value ?? []);
/** The tuned station's place in the list; -1 when it isn't in it. */
const index = computed(() => stations.value.findIndex((s) => s.id === station.value?.id));

/** Where station `i` sits on the scale (and the knob), 0..1; a single one in the middle. */
const place = (i: number) => (stations.value.length > 1 ? i / (stations.value.length - 1) : 0.5);
const tuning = computed({
  get: () => place(Math.max(0, index.value)),
  set: (v) => {
    const to = stations.value[Math.round(v * (stations.value.length - 1))];
    if (to && to.id !== station.value?.id) dial(to);
  },
});
/** Number every mark while there's room, else every 2nd, 5th, 10th... */
const labelEvery = computed(
  () => [1, 2, 5, 10, 20, 50].find((n) => stations.value.length / n <= 12) ?? 100,
);

// Changing the list takes an admin, and the server.
const { isAdmin } = useRole();
const { online } = useNetwork();
const canEdit = computed(() => isAdmin.value && online.value);

/** The dialog for a new station, or for `station`. */
async function edit(station?: RadioStation) {
  const answer = await openForm<"saved" | "delete">(
    station ? "Edit station" : "New station",
    StationForm,
    { station, taken: stations.value.filter((s) => s.id !== station?.id).map((s) => s.name) },
  );
  if (answer === "saved") toast(station ? "Station saved" : "Station added");
  if (answer !== "delete" || !station) return;
  const sure = await confirmAction({
    title: "Delete station",
    text: `“${station.name}” will be gone for everyone on this server.`,
    confirm: "Delete",
  });
  if (!sure) return;
  try {
    await deleteStation(station.id);
    toast("Station deleted");
  } catch (e) {
    toast(`Couldn't delete “${station.name}”: ${e instanceof Error ? e.message : e}`, 5000);
  }
}

const { equaliser } = useSettings();
/** The preset, or why it does nothing here. */
const eqSummary = computed(() => {
  if (!equaliser.value.on) return "Off";
  return bypassed.value ? "Not on this station" : (eqPreset(equaliser.value.gains) ?? "Custom");
});
function toggleEq() {
  const on = !equaliser.value.on;
  equaliser.value = { ...equaliser.value, on };
  feedback.toggle(on);
}

const volume = computed({
  get: () => playerState.value.volume,
  set: (v) => player.setVolume(v),
});
const volumeLabel = computed(() => `${Math.round(volume.value * 100)}%`);

const channel = computed(() => (index.value < 0 ? "--" : pad2(index.value + 1)));

// While the knobs are on screen the mini player stays away.
const panel = ref<HTMLElement>();
observePageControls(panel);

// Turning the knob keeps the tuned station's row in view.
const scroller = ref<HTMLElement>();
watch([index, stations], async () => {
  await nextTick();
  const el = scroller.value;
  const row = el?.querySelector<HTMLElement>(".is-tuned");
  if (!el || !row) return;
  const top = row.offsetTop;
  const bottom = top + row.offsetHeight;
  if (top < el.scrollTop) el.scrollTop = top;
  else if (bottom > el.scrollTop + el.clientHeight) el.scrollTop = bottom - el.clientHeight;
});
</script>

<template>
  <div class="page">
    <div class="module deck receiver">
      <div class="crt">
        <div class="crt-head">
          <div class="id">
            <span
              class="led"
              :class="{ on: state.status === 'live', yellow: on && state.status !== 'live' }"
            ></span>
            <span class="micro ph">Receiver // RX-07</span>
          </div>
          <span class="micro" :class="state.status === 'live' ? 'ph2' : ''" role="status">
            {{ signal }}
          </span>
        </div>

        <div class="crt-screen feed">
          <div class="tuned" :class="{ visualized }">
            <span class="ch ph2">{{ channel }}</span>
            <span class="txt">
              <h1 class="name ph ellipsis" :class="{ dim: !on }">
                {{ station?.name ?? "No station" }}
              </h1>
              <Ticker v-if="song" class="song" :text="song" />
              <span v-else class="sub ellipsis">
                {{ state.error ?? (station ? hostOf(station) : "----") }}
              </span>
            </span>
            <ScopeView
              v-if="visualized"
              class="signal"
              :open="tapRadio"
              :playing="state.status === 'live'"
              :noise="searching"
              real
              compact
            />
          </div>

          <div class="scale" aria-hidden="true">
            <template v-if="stations.length">
              <span
                v-for="(s, i) in stations"
                :key="s.id"
                class="mark"
                :class="{ long: i % labelEvery === 0, here: i === index }"
                :style="{ '--x': place(i) }"
              >
                <i v-if="i % labelEvery === 0">{{ pad2(i + 1) }}</i>
              </span>
              <span
                v-if="index >= 0"
                class="needle"
                :class="{ lit: on }"
                :style="{ '--x': place(index) }"
              ></span>
            </template>
          </div>

          <div ref="scroller" class="crt-scroll">
            <div
              v-for="(s, i) in stations"
              :key="s.id"
              class="entry"
              :class="{ 'is-tuned': i === index }"
            >
              <button
                type="button"
                class="crt-row"
                :aria-pressed="i === index && on"
                @click="toggleStation(s)"
              >
                <span class="crt-num" :class="i === index ? 'ph2' : 'ph'">{{ pad2(i + 1) }}</span>
                <PhosphorCover v-if="s.coverArt" :id="s.coverArt" :size="96" mono />
                <span v-else class="no-cover ph"><Icon name="radio" :size="20" /></span>
                <span class="txt">
                  <span class="t ellipsis">{{ s.name }}</span>
                  <span class="s ellipsis">{{ hostOf(s) }}</span>
                </span>
                <span v-if="i === index" class="crt-num sig ph2">{{ signal }}</span>
              </button>
              <button
                v-if="canEdit"
                type="button"
                class="edit no-cover ph"
                :aria-label="`Edit ${s.name}`"
                @click="edit(s)"
              >
                <Icon name="pencil" :size="18" />
              </button>
            </div>
            <button v-if="canEdit && data" type="button" class="crt-row add" @click="edit()">
              <span></span>
              <span class="no-cover ph"><Icon name="plus" :size="20" /></span>
              <span class="t">Add station</span>
            </button>
            <p v-if="error" class="crt-empty">
              {{ error }}<br />
              <button type="button" class="crt-tab retry" @click="reload()">Try again</button>
            </p>
            <p v-else-if="loading" class="crt-empty">Scanning…</p>
            <p v-else-if="data && !stations.length" class="crt-empty">
              {{ canEdit ? "No stations yet" : "No stations yet // ask an admin to add one" }}
            </p>
          </div>
        </div>
      </div>

      <div ref="panel" class="panel">
        <div class="well eq">
          <span class="txt">
            <b>Equaliser</b>
            <span class="micro xs ellipsis">{{ eqSummary }}</span>
          </span>
          <button
            type="button"
            role="switch"
            class="switch"
            :class="{ 'is-on': equaliser.on }"
            :aria-checked="equaliser.on"
            aria-label="Equaliser"
            @click="toggleEq"
          ></button>
          <RouterLink to="/equaliser" class="pill sm eq-open" aria-label="Open the equaliser">
            <Icon name="eq" :size="14" />
            <span class="word">Open</span>
          </RouterLink>
        </div>
        <div class="well knob-unit tune">
          <span class="micro">Tuning</span>
          <Knob
            v-model="tuning"
            label="Tuning"
            :stops="Math.max(2, stations.length)"
            :ticks="Math.min(25, Math.max(2, stations.length))"
            :valuetext="station?.name ?? 'No station'"
          />
          <span class="val">CH {{ channel }}</span>
        </div>
        <div class="well knob-unit power">
          <span class="micro">Power</span>
          <PowerKnob v-model="powered" />
          <span class="val lamp"><span class="led" :class="{ on }"></span></span>
        </div>
        <div class="well knob-unit">
          <span class="micro">Volume</span>
          <Knob v-model="volume" label="Volume" :valuetext="volumeLabel" />
          <span class="val">{{ volumeLabel }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.id {
  display: flex;
  align-items: center;
  gap: 8px;
}
.feed {
  height: 440px;
}
.txt {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

/* ---- the tuned station ---- */
.tuned {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: 4px 16px;
  padding: 14px 16px;
}
.tuned.visualized {
  padding: 14px 0 0 16px;
}
.tuned.visualized .txt {
  margin-right: 16px;
}
/* The visualizer: a strip under the name, beside it where there's room. */
.signal {
  grid-column: 1 / -1;
  height: 72px;
  margin-left: -16px;
}
.ch {
  font: 700 38px/1 var(--font-mono);
  font-variant-numeric: tabular-nums;
}
.name {
  margin: 0;
  font-size: clamp(20px, 4cqi, 30px);
  font-weight: 750;
  letter-spacing: -0.02em;
  line-height: 1.15;
  transition: opacity 0.3s ease;
}
.name.dim {
  opacity: 0.6;
}
.sub {
  font: 10px/1.6 var(--font-mono);
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #8f8b80;
}
/* As high as the line it takes the place of. */
.song {
  font-size: 13px;
  font-weight: 600;
  line-height: 16px;
  color: #e8e4d8;
}

/* ---- tuning scale: fine ticks, a longer mark per station, and the needle ---- */
.scale {
  --line: color-mix(in srgb, var(--phosphor) 25%, transparent);
  --edge: 24px;
  position: relative;
  flex: none;
  height: 46px;
  border-block: 1px solid var(--line);
  background: repeating-linear-gradient(90deg, var(--line) 0 1px, transparent 1px 8px) left bottom /
    100% 6px no-repeat;
}
.mark,
.needle {
  position: absolute;
  bottom: 0;
  left: calc(var(--edge) + var(--x) * (100% - 2 * var(--edge)));
  transform: translateX(-50%);
}
.mark {
  width: 1px;
  height: 12px;
  background: var(--phosphor);
}
.mark.long {
  height: 18px;
}
.mark i {
  position: absolute;
  bottom: 21px;
  left: 50%;
  transform: translateX(-50%);
  font: 700 10px/1 var(--font-mono);
  color: color-mix(in srgb, var(--phosphor) 75%, transparent);
}
/* The tuned number stays readable on top of the needle. */
.mark.here {
  z-index: 1;
}
.mark.here i {
  padding: 2px 3px;
  bottom: 19px;
  background: var(--crt-bg);
  color: var(--phosphor-2);
}
.needle {
  top: 0;
  width: 2px;
  background: var(--phosphor-2);
  opacity: 0.6;
  transition:
    left 0.28s cubic-bezier(0.3, 1.3, 0.6, 1),
    opacity 0.3s ease;
}
.needle.lit {
  opacity: 1;
  box-shadow: 0 0 10px 1px var(--phosphor-2);
}
@media (prefers-reduced-motion: reduce) {
  .needle {
    transition: none;
  }
}

/* ---- the list ---- */
.crt-row {
  grid-template-columns: 22px 44px minmax(0, 1fr) auto;
}
.entry {
  display: flex;
  align-items: center;
  border-bottom: 1px dashed color-mix(in srgb, var(--phosphor) 14%, transparent);
}
.entry .crt-row {
  border-bottom: 0;
}
.entry.is-tuned {
  background: color-mix(in srgb, var(--phosphor) 10%, transparent);
}
/* The whole row lights up, the pencil's part too. */
@media (hover: hover) {
  .entry:hover {
    background: color-mix(in srgb, var(--phosphor) 10%, transparent);
  }
  .entry.is-tuned:hover {
    background: color-mix(in srgb, var(--phosphor) 18%, transparent);
  }
}
.entry .crt-row:hover:not(:focus-visible) {
  background: none;
}
.add {
  color: var(--phosphor);
}
.add .no-cover,
.entry .edit {
  border-style: dashed;
}
/* The tuned station always has its pencil; the others when pointed at or reached by keyboard.
   Without a pointer to hover, tune in to a station to edit it. */
.entry:not(.is-tuned, :hover, :focus-within) .edit {
  opacity: 0;
}
@media (hover: none) {
  .entry:not(.is-tuned) .edit {
    display: none;
  }
}
/* As big as the stations' logos. */
.edit {
  flex: none;
  width: 44px;
  margin-right: 12px;
  padding: 0;
  background: none;
  cursor: pointer;
}
.entry .edit:hover,
.entry .edit:focus-visible {
  outline: 0;
  border-color: var(--phosphor);
  background: color-mix(in srgb, var(--phosphor) 10%, transparent);
}
.sig {
  text-transform: uppercase;
}
.no-cover {
  display: grid;
  place-items: center;
  aspect-ratio: 1;
  border: 1px solid color-mix(in srgb, var(--phosphor) 35%, transparent);
  border-radius: calc(4px * var(--r));
}
.retry {
  margin-top: 12px;
}

/* ---- controls: beside the display on desktop, a row below it on phones ---- */
.panel {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  align-items: stretch;
}
/* The equaliser: a row of its own above the knobs. */
.eq {
  order: -3;
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
}
.eq .txt {
  flex: 1;
}
.eq b {
  font-size: 13px;
}
.eq > .switch,
.eq-open {
  flex: none;
}
.eq-open {
  gap: 6px;
  text-decoration: none;
}
.knob-unit {
  justify-content: space-between;
}
.power {
  order: -1;
}
.lamp {
  display: grid;
  place-items: center;
  height: 1.2em;
}
@container dev (max-width: 480px) {
  .panel :deep(.knob) {
    --size: 56px;
  }
  .feed {
    height: clamp(230px, 100cqh - 444px, 400px);
  }
  /* Room for the name; the signal is at the top of the display too. */
  .entry:has(.edit) .sig {
    display: none;
  }
}
@container dev (max-width: 360px) {
  .panel :deep(.knob) {
    --size: 44px;
  }
  .panel .knob-unit {
    padding-inline: 2px;
  }
  /* Room for the longest line, on two. */
  .eq .word {
    display: none;
  }
  .eq .micro {
    white-space: normal;
    line-height: 1.3;
  }
}
@container dev (min-width: 900px) {
  .receiver {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 236px;
    gap: 20px;
  }
  .receiver > .crt:first-child {
    margin-right: 0;
  }
  /* The panel's bottom screws, below both columns. */
  .receiver::after {
    grid-column: 1 / -1;
  }
  .panel {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-template-rows: auto 1fr auto;
  }
  .panel :deep(.knob) {
    --size: 58px;
  }
  .tuned,
  .tuned.visualized {
    min-height: 124px; /* the same without a visualizer, so stations don't shift the list */
    padding: 0 0 0 16px;
  }
  .tuned.visualized {
    grid-template-columns: auto minmax(0, 1fr) minmax(0, 1.2fr);
  }
  .signal {
    grid-column: auto;
    height: 124px;
    margin: 0;
  }
  /* The button below the name and the switch. */
  .eq {
    flex-wrap: wrap;
    padding: 14px;
  }
  .eq-open {
    flex: 1 0 100%;
  }
  .tune {
    order: -2;
    grid-column: 1 / -1;
    justify-content: center;
    gap: 14px;
  }
  .panel .tune :deep(.knob) {
    --size: 128px;
  }
  .feed {
    /* The whole receiver fits between the header and the player bar. */
    height: clamp(420px, 100cqh - 356px, 640px);
  }
}
</style>
