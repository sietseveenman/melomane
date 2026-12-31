<script setup lang="ts">
// Now playing's CRT display: the visualizer (ScopeView.vue) on the playing audio, with readouts.
// Slots: `cell` for the last readout cell (the signal's source unless filled), the default
// one for a strip at the top of the screen, above the spectrum (the playing track). `demo` (Settings' theme preview)
// simulates a signal while nothing plays, so the preview moves. `minimal` drops the
// readout cells: just the screen. Clicking the drawing switches between bars and wave.
// `radio`: the station's audio instead, which is real or not there, never simulated.
import { ref } from "vue";
import { tapPlayback, usePlayer } from "@/stores/player";
import { tapRadio, useRadio } from "@/stores/radio";
import ScopeView, { type Readout } from "./ScopeView.vue";

defineProps<{ demo?: boolean; minimal?: boolean; radio?: boolean }>();

const { state } = usePlayer();
const { state: radioState, visualized, searching } = useRadio();

const readout = ref<Readout>({
  levels: { low: 0, mid: 0, high: 0, db: -Infinity, peakHz: 0 },
  source: "off",
});

const fmtDb = (db: number) => (db > -100 ? `${db.toFixed(1)} dB` : "-∞ dB");
const fmtHz = (hz: number) =>
  !hz ? "---- Hz" : hz >= 1000 ? `${(hz / 1000).toFixed(2)} kHz` : `${Math.round(hz)} Hz`;
const pct = (v: number) => String(Math.round(v * 99)).padStart(2, "0");
const signalLabel = { live: "Live", sim: "Sim", off: "Standby" } as const;
</script>

<template>
  <div class="crt scope">
    <div class="crt-screen screen">
      <slot />
      <template v-if="radio">
        <ScopeView
          v-if="visualized"
          :open="tapRadio"
          :playing="radioState.status === 'live'"
          :noise="searching"
          real
          @readout="readout = $event"
        />
        <p v-else class="crt-empty none">No visualizer</p>
      </template>
      <ScopeView
        v-else
        :open="tapPlayback"
        :playing="state.playing"
        :demo="demo"
        @readout="readout = $event"
      />
    </div>

    <!-- Nothing to read out for a station that can't be read. -->
    <div v-if="!minimal && (!radio || visualized)" class="crt-cells">
      <div class="crt-cell">
        <span class="micro xs">Level</span>
        <b class="ph">{{ fmtDb(readout.levels.db) }}</b>
      </div>
      <div class="crt-cell">
        <span class="micro xs">Peak</span>
        <b class="ph2">{{ fmtHz(readout.levels.peakHz) }}</b>
      </div>
      <div class="crt-cell">
        <span class="micro xs">Lo/Mid/Hi</span>
        <b>
          {{ pct(readout.levels.low) }}/{{ pct(readout.levels.mid) }}/{{ pct(readout.levels.high) }}
        </b>
      </div>
      <slot name="cell">
        <div class="crt-cell">
          <span class="micro xs">Signal</span>
          <b class="ph">{{ signalLabel[readout.source] }}</b>
        </div>
      </slot>
    </div>
  </div>
</template>

<style scoped>
.id {
  display: flex;
  align-items: center;
  gap: 8px;
}
.screen {
  display: flex;
  flex-direction: column;
  height: 280px;
}
.none {
  margin: auto;
}
.crt-cell b {
  font-variant-numeric: tabular-nums;
}
@container dev (max-width: 520px) {
  .screen {
    height: 280px;
  }
}
</style>
