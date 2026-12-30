<script setup lang="ts">
// Now playing's CRT display: a spectrum analyser, drawn from the playing audio (src/audio/analyser.ts). Where the audio can't
// be read (Safari, a server without CORS) it simulates a signal and says so ("Sim").
// Slots: `cell` for the last readout cell (the signal's source unless filled), the default
// one for a strip at the top of the screen, above the spectrum (the playing track). `demo` (Settings' theme preview)
// simulates a signal while nothing plays, so the preview moves. `minimal` drops the
// readout cells: just the screen. Clicking the drawing switches between bars and wave.
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { tapPlayback, usePlayer } from "@/stores/player";
import { useSettings } from "@/stores/settings";
import {
  draw,
  levels,
  motion,
  silence,
  simulate,
  type Levels,
  type Palette,
  type Signal,
  VISUALIZERS,
} from "./scope";

/** Playing this long without hearing anything from the tap means it can't read the audio. */
const DEAF_AFTER = 1.5;

const props = defineProps<{ demo?: boolean; minimal?: boolean }>();

const { state } = usePlayer();
const { visualizer } = useSettings();
const nextVisualizer = computed(
  () => VISUALIZERS[(VISUALIZERS.indexOf(visualizer.value) + 1) % VISUALIZERS.length]!,
);

type Source = "live" | "sim" | "off";
const canvas = ref<HTMLCanvasElement>();
const readout = ref<{ levels: Levels; source: Source }>({
  levels: { low: 0, mid: 0, high: 0, db: -Infinity, peakHz: 0 },
  source: "off",
});

const fmtDb = (db: number) => (db > -100 ? `${db.toFixed(1)} dB` : "-∞ dB");
const fmtHz = (hz: number) =>
  !hz ? "---- Hz" : hz >= 1000 ? `${(hz / 1000).toFixed(2)} kHz` : `${Math.round(hz)} Hz`;
const pct = (v: number) => String(Math.round(v * 99)).padStart(2, "0");
const signalLabel = { live: "Live", sim: "Sim", off: "Standby" } as const;

let raf = 0;
let stop = () => {};

onMounted(() => {
  const el = canvas.value!;
  const ctx = el.getContext("2d")!;
  const tap = tapPlayback();
  const own: Signal = {
    freq: new Uint8Array(1024),
    time: new Uint8Array(2048),
    sampleRate: 48000,
  };
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const m = motion();

  let w = 0;
  let h = 0;
  const ro = new ResizeObserver(() => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    w = el.clientWidth;
    h = el.clientHeight;
    el.width = Math.max(1, Math.round(w * dpr));
    el.height = Math.max(1, Math.round(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  });
  ro.observe(el);
  // No drawing while scrolled out of view.
  let visible = true;
  const io = new IntersectionObserver(([e]) => (visible = e?.isIntersecting ?? true));
  io.observe(el);

  // Theme colors, re-read now and then so an accent change (Settings) shows up.
  let palette: Palette | undefined;
  let paletteAt = -Infinity;
  function readPalette(t: number) {
    if (palette && t - paletteAt < 1) return palette;
    const cs = getComputedStyle(el);
    const v = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
    paletteAt = t;
    return (palette = {
      a: v("--phosphor", "#eab32e"),
      b: v("--phosphor-2", "#e85a2a"),
      ink: "#e8e4d8",
      glow: Number(v("--crt-glow", "0.6")) || 0,
      font: v("--font-mono", "monospace"),
    });
  }

  let heard = false;
  let playingFor = 0;
  let last = performance.now();
  let drawnAt = 0;
  let readoutAt = 0;

  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    if (!visible) return;
    const t = now / 1000;
    const playing = state.value.playing;
    // Full rate while playing; a trickle when paused or asked for less motion.
    const interval = reduced.matches ? 0.25 : playing || props.demo ? 0 : 1 / 15;
    if (t - drawnAt < interval) return;
    drawnAt = t;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    playingFor = playing ? playingFor + dt : 0;

    let signal: Signal = tap ?? own;
    let source: Source = "off";
    const got = tap?.read() ?? false;
    if (got) heard = true;
    if (playing) {
      if (heard) source = "live";
      else if (!tap || playingFor > DEAF_AFTER) {
        simulate(own, t);
        signal = own;
        source = "sim";
      }
    } else if (props.demo) {
      simulate(own, t);
      signal = own;
      source = "sim";
    } else if (!tap) silence(own);

    const lv = levels(signal);
    if (w && h) {
      draw({
        ctx,
        w,
        h,
        t,
        dt: reduced.matches ? 0 : dt,
        signal,
        levels: lv,
        palette: readPalette(t),
        motion: m,
        style: visualizer.value,
      });
    }
    if (t - readoutAt > 0.15) {
      readoutAt = t;
      readout.value = { levels: lv, source };
    }
  }
  raf = requestAnimationFrame(frame);

  stop = () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    io.disconnect();
    tap?.close();
  };
});

onBeforeUnmount(() => stop());
</script>

<template>
  <div class="crt scope">
    <div class="crt-screen screen">
      <slot />
      <button
        type="button"
        class="view"
        :aria-label="`Audio visualizer: ${visualizer}. Switch to ${nextVisualizer}`"
        :title="`Switch to ${nextVisualizer}`"
        @click="visualizer = nextVisualizer"
      >
        <canvas ref="canvas"></canvas>
      </button>
    </div>

    <div v-if="!minimal" class="crt-cells">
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
/* The drawing, all of it a button. */
.view {
  position: relative;
  flex: 1;
  min-height: 0;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
}
.view:focus-visible {
  outline: 2px solid var(--phosphor);
  outline-offset: -3px;
  border-radius: calc(12px * var(--r));
}
.view canvas {
  position: absolute;
  inset: 0;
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
