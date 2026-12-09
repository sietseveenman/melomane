<script setup lang="ts">
// Home's CRT display, "Log": the telemetry panel as a play log. Two channels (recent,
// recommended) on tabs; the list scrolls inside the screen, a marker on the tick ruler
// beside it shows where you are.
import { computed, ref, watch } from "vue";
import { RouterLink } from "vue-router";
import { ago, clock, pad2, type FeedItem } from "@/composables/useHomeFeed";
import { usePlayer } from "@/stores/player";
import PhosphorCover from "./PhosphorCover.vue";

const props = defineProps<{ recent: FeedItem[]; recommended: FeedItem[] }>();
defineEmits<{ reshuffle: [] }>();
const { state } = usePlayer();

const tab = ref<"recent" | "rec">(props.recent.length ? "recent" : "rec");
const items = computed(() => (tab.value === "recent" ? props.recent : props.recommended));

const scroller = ref<HTMLElement>();
const progress = ref(0);
function onScroll() {
  const el = scroller.value;
  if (!el) return;
  const max = el.scrollHeight - el.clientHeight;
  progress.value = max > 0 ? el.scrollTop / max : 0;
}
watch(tab, () => {
  scroller.value?.scrollTo({ top: 0 });
  progress.value = 0;
});

const cells = computed(() => {
  const list = items.value;
  if (tab.value === "recent") {
    const playlists = list.filter((i) => i.kind === "playlist").length;
    return [
      { k: "Entries", v: pad2(list.length), c: "ph" },
      { k: "Last", v: list[0]?.at ? clock(list[0].at) : "--:--", c: "ph2" },
      { k: "Src A/P", v: `${pad2(list.length - playlists)}/${pad2(playlists)}`, c: "" },
      { k: "Signal", v: state.value.playing ? "Playing" : "Standby", c: "ph" },
    ];
  }
  const years = list.map((i) => i.year).filter((y): y is number => !!y);
  return [
    { k: "Picks", v: pad2(list.length), c: "ph" },
    {
      k: "Span",
      v: years.length ? `${Math.min(...years)}—${Math.max(...years)}` : "----",
      c: "ph2",
    },
    { k: "Artists", v: pad2(new Set(list.map((i) => i.sub)).size), c: "" },
    { k: "Source", v: "Random", c: "ph" },
  ];
});
</script>

<template>
  <div class="crt log">
    <div class="crt-head">
      <div class="id">
        <span class="led" :class="{ on: state.playing, yellow: !state.playing }"></span>
        <span class="micro ph">Play log // CRT-09</span>
      </div>
      <div class="crt-tabs" role="tablist" aria-label="Channel">
        <button
          class="crt-tab"
          role="tab"
          :class="{ 'is-on': tab === 'recent' }"
          :aria-selected="tab === 'recent'"
          @click="tab = 'recent'"
        >
          01 Recent
        </button>
        <button
          class="crt-tab"
          role="tab"
          :class="{ 'is-on': tab === 'rec' }"
          :aria-selected="tab === 'rec'"
          @click="tab = 'rec'"
        >
          02 For you
        </button>
        <button v-if="tab === 'rec'" class="crt-tab" @click="$emit('reshuffle')">↻ Rescan</button>
      </div>
    </div>

    <div class="crt-screen feed">
      <div class="cols micro xs">
        <span>Idx</span><span></span><span>Program</span>
        <span>{{ tab === "recent" ? "T-minus" : "Year" }}</span>
      </div>
      <div class="body">
        <div class="crt-ruler gauge" aria-hidden="true">
          <span class="mark" :style="{ top: `${progress * 100}%` }"></span>
        </div>
        <div ref="scroller" class="crt-scroll" @scroll.passive="onScroll">
          <component
            :is="i.to ? RouterLink : 'button'"
            v-for="(i, n) in items"
            :key="i.key"
            :to="i.to"
            :type="i.to ? undefined : 'button'"
            class="crt-row"
            @click="!i.to && i.play()"
          >
            <span class="crt-num ph">{{ pad2(n + 1) }}</span>
            <PhosphorCover :id="i.cover" :size="96" />
            <span class="txt">
              <span class="t ellipsis">{{ i.title }}</span>
              <span class="s ellipsis">{{ i.sub }}</span>
            </span>
            <span class="when">
              <template v-if="i.at">
                <span class="crt-num ph">{{ clock(i.at) }}</span>
                <span class="s">{{ ago(i.at) }}</span>
              </template>
              <span v-else class="crt-num ph2">{{ i.year ?? "----" }}</span>
            </span>
          </component>
          <p v-if="!items.length" class="crt-empty">
            {{ tab === "recent" ? "No signal // nothing played yet" : "Scanning…" }}
          </p>
        </div>
      </div>
    </div>

    <div class="crt-cells">
      <div v-for="c in cells" :key="c.k" class="crt-cell">
        <div class="micro xs">{{ c.k }}</div>
        <b :class="c.c">{{ c.v }}</b>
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
  height: 380px;
}
.cols,
.crt-row {
  grid-template-columns: 22px 44px minmax(0, 1fr) auto;
}
.cols {
  display: grid;
  gap: 12px;
  padding: 8px 12px 6px 30px;
  border-bottom: 1px solid color-mix(in srgb, var(--phosphor) 25%, transparent);
}
.cols span:last-child {
  text-align: right;
}
.body {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 18px minmax(0, 1fr);
}
.gauge {
  position: relative;
  margin: 8px 0;
}
.mark {
  position: absolute;
  right: 7px;
  width: 0;
  height: 0;
  transform: translateY(-50%);
  border-block: 5px solid transparent;
  border-left: 7px solid var(--phosphor-2);
  filter: drop-shadow(0 0 4px var(--phosphor-2));
}
.txt {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.when {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
}
.log .crt-cells {
  --cells: 4;
}
@container dev (max-width: 560px) {
  .log .crt-cells {
    --cells: 2;
  }
}
</style>
