<script setup lang="ts">
// Scrollbar of the scroller it is the first child of: a handle lying on the page. A native
// scrollbar takes a strip of its own next to the content, where the background can't scroll
// along, which cuts a slice off the desk. For mice and trackpads (tactile.css hides the
// native one there); touch screens keep theirs, which already floats.
import { onBeforeUnmount, onMounted, ref } from "vue";

const MIN = 36;

const bar = ref<HTMLElement>();
const thumb = ref<HTMLElement>();
const view = ref(0);
const size = ref(0);
const top = ref(0);
const dragging = ref(false);

let scroller: HTMLElement;
/** Where on the handle the pointer holds it. */
let grip = 0;

function measure() {
  const { clientHeight, scrollHeight, scrollTop } = scroller;
  const range = scrollHeight - clientHeight;
  view.value = clientHeight;
  size.value = range > 0 ? Math.max(MIN, (clientHeight / scrollHeight) * clientHeight) : 0;
  top.value = range > 0 ? (scrollTop / range) * (clientHeight - size.value) : 0;
}

function dragTo(clientY: number) {
  const y = clientY - scroller.getBoundingClientRect().top - grip;
  const room = view.value - size.value;
  scroller.scrollTop = (y / room) * (scroller.scrollHeight - scroller.clientHeight);
}
function down(e: PointerEvent) {
  if (e.button !== 0) return;
  e.preventDefault(); // no text selection
  bar.value!.setPointerCapture(e.pointerId);
  dragging.value = true;
  // Next to the handle: it comes to the pointer.
  const onThumb = e.target === thumb.value;
  grip = onThumb ? e.clientY - thumb.value!.getBoundingClientRect().top : size.value / 2;
  if (!onThumb) dragTo(e.clientY);
}
function move(e: PointerEvent) {
  if (dragging.value) dragTo(e.clientY);
}

// The content's height changes as pages load and swap.
const sizes = new ResizeObserver(measure);
const pages = new MutationObserver(observe);
function observe() {
  sizes.disconnect();
  sizes.observe(scroller);
  for (const el of scroller.children) if (!el.contains(bar.value!)) sizes.observe(el);
}
onMounted(() => {
  scroller = bar.value!.parentElement!.parentElement!;
  scroller.addEventListener("scroll", measure, { passive: true });
  pages.observe(scroller, { childList: true });
  observe();
});
onBeforeUnmount(() => {
  scroller.removeEventListener("scroll", measure);
  sizes.disconnect();
  pages.disconnect();
});
</script>

<template>
  <div class="holder" aria-hidden="true">
    <div
      v-show="size"
      ref="bar"
      class="bar"
      :class="{ dragging }"
      :style="{ height: `${view}px` }"
      @pointerdown="down"
      @pointermove="move"
      @lostpointercapture="dragging = false"
    >
      <div
        ref="thumb"
        class="thumb"
        :style="{ height: `${size}px`, transform: `translateY(${top}px)` }"
      ></div>
    </div>
  </div>
</template>

<style scoped>
/* Stays in view without taking room; inside the scroller, so the wheel works on it too. */
.holder {
  display: none;
  position: sticky;
  z-index: 0;
  top: 0;
  height: 0;
}
@media (pointer: fine) {
  .holder {
    display: block;
  }
}
.bar {
  position: absolute;
  top: 0;
  right: 0;
  width: 14px;
}
.thumb {
  padding: 3px 3px 3px 5px;
}
.thumb::before {
  content: "";
  display: block;
  height: 100%;
  border-radius: 999px;
  background: color-mix(in srgb, var(--canvas-ink) 32%, transparent);
  transition: background-color 0.15s ease;
}
.bar:hover .thumb::before,
.dragging .thumb::before {
  background: color-mix(in srgb, var(--canvas-ink) 55%, transparent);
}
</style>
