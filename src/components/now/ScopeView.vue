<script lang="ts">
import type { Levels } from "./scope";

/** What the drawing shows: the audio itself, a stand-in where it can't be read, or nothing. */
export interface Readout {
  levels: Levels;
  source: "live" | "sim" | "off";
}
</script>

<script setup lang="ts">
// The visualizer on a CRT screen: bars or a wave (a setting; clicking the drawing switches),
// drawn from whatever audio `open` taps (src/audio/analyser.ts). Where the audio can't be read
// (Safari, a server without CORS) it simulates a signal and says so in `readout`; not with `real`.
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import type { AudioTap } from "@/audio/analyser";
import { useSettings } from "@/stores/settings";
import {
  draw,
  levels,
  motion,
  noise,
  silence,
  simulate,
  type Palette,
  type Signal,
  VISUALIZERS,
} from "./scope";

/** Playing this long without hearing anything from the tap means it can't read the audio. */
const DEAF_AFTER = 1.5;

const props = defineProps<{
  open: () => AudioTap | undefined;
  playing: boolean;
  /** Only ever show the audio itself, never a simulated signal. */
  real?: boolean;
  /** Show static, whatever plays. */
  noise?: boolean;
  /** Simulate a signal while nothing plays. */
  demo?: boolean;
  /** Without captions, for a low strip. */
  compact?: boolean;
}>();
const emit = defineEmits<{ readout: [Readout] }>();

const { visualizer } = useSettings();
const nextVisualizer = computed(
  () => VISUALIZERS[(VISUALIZERS.indexOf(visualizer.value) + 1) % VISUALIZERS.length]!,
);

const canvas = ref<HTMLCanvasElement>();

let raf = 0;
let stop = () => {};

onMounted(() => {
  const el = canvas.value!;
  const ctx = el.getContext("2d")!;
  const tap = props.open();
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
    const { playing } = props;
    // Full rate while playing; a trickle when paused or asked for less motion.
    const interval = reduced.matches ? 0.25 : playing || props.demo ? 0 : 1 / 15;
    if (t - drawnAt < interval) return;
    drawnAt = t;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    playingFor = playing ? playingFor + dt : 0;

    let signal: Signal = tap ?? own;
    let source: Readout["source"] = "off";
    const got = tap?.read() ?? false;
    if (got) heard = true;
    if (props.noise) {
      noise(own);
      signal = own;
    } else if (playing) {
      if (heard || props.real) source = "live";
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
        compact: props.compact,
      });
    }
    if (t - readoutAt > 0.15) {
      readoutAt = t;
      emit("readout", { levels: lv, source });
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
  <button
    type="button"
    class="view"
    :aria-label="`Audio visualizer: ${visualizer}. Switch to ${nextVisualizer}`"
    :title="`Switch to ${nextVisualizer}`"
    @click="visualizer = nextVisualizer"
  >
    <canvas ref="canvas"></canvas>
  </button>
</template>

<style scoped>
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
</style>
