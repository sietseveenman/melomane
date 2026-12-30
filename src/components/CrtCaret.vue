<script setup lang="ts">
// A terminal's cursor for a text field on a CRT: a blinking underscore instead of the
// browser's caret (CSS's own, caret-shape, is always 1px and Chrome only). An invisible copy of
// the field's text lies over the field, with the underscore under the character at the caret.
// Goes in the field's positioned ancestor (.crt-screen).
import { ref, shallowRef, watch, watchEffect } from "vue";

const props = defineProps<{
  field?: HTMLInputElement | HTMLTextAreaElement;
  /** The field's model, for changes that aren't typed. */
  text: string;
  /** A password field that shows dots: the copy has them too, not the password. */
  masked?: boolean;
}>();

/** What decides where the field's characters go. */
const COPIED = [
  "font",
  "letter-spacing",
  "text-transform",
  "text-align",
  "tab-size",
  "padding",
] as const;

const box = shallowRef<Record<string, string>>({});
const scroll = ref("");
/** The text around the caret; undefined while there's none (no focus, or a selection). */
const caret = shallowRef<{ before: string; at: string; after: string; moves: number }>();
let moves = 0;

function update() {
  const el = props.field;
  const i = el?.selectionStart ?? 0;
  const shown = !!el && el.matches(":focus") && document.hasFocus() && i === el.selectionEnd;
  if (el) el.style.caretColor = shown ? "transparent" : "";
  if (!shown) {
    caret.value = undefined;
    return;
  }
  const style = getComputedStyle(el);
  const area = el instanceof HTMLTextAreaElement;
  box.value = {
    ...Object.fromEntries(COPIED.map((p) => [p, style.getPropertyValue(p)])),
    // Not clientLeft: for a one-line field some browsers count its padding. .crt-input has no border.
    left: `${el.offsetLeft}px`,
    top: `${el.offsetTop}px`,
    width: `${area ? el.clientWidth : el.offsetWidth}px`, // an area's text wraps before its scrollbar
    height: `${el.offsetHeight}px`,
    "white-space": area ? "pre-wrap" : "pre",
    // One line scrolls along with its caret, which may stick out at the end.
    overflow: area ? "clip" : "visible",
  };
  scroll.value = `translate(${-el.scrollLeft}px, ${-el.scrollTop}px)`;
  const value = props.masked ? "•".repeat(el.value.length) : el.value;
  // At the end of a line there's no character to go under: a zero-width space.
  const next = value.codePointAt(i);
  const at = next === undefined || next === 10 ? "" : String.fromCodePoint(next);
  caret.value = {
    before: value.slice(0, i),
    at: at || "\u200b",
    after: value.slice(i + at.length),
    moves: ++moves,
  };
}

watchEffect((onCleanup) => {
  const el = props.field;
  if (!el) {
    caret.value = undefined;
    return;
  }
  const off = new AbortController();
  for (const e of ["input", "focus", "blur", "scroll"])
    el.addEventListener(e, update, { signal: off.signal });
  document.addEventListener("selectionchange", update, { signal: off.signal });
  const size = new ResizeObserver(update);
  size.observe(el);
  onCleanup(() => {
    off.abort();
    size.disconnect();
  });
});
watch(() => [props.text, props.masked], update, { flush: "post" });
</script>

<template>
  <div v-if="caret" class="copy" :style="box" aria-hidden="true">
    <!-- A new element for every move, so the cursor is lit while you type. -->
    <!-- prettier-ignore -->
    <div :style="{ transform: scroll }">{{ caret.before }}<span :key="caret.moves" class="at">{{ caret.at }}</span>{{ caret.after }}</div>
  </div>
</template>

<style scoped>
.copy {
  position: absolute;
  box-sizing: border-box;
  overflow-wrap: break-word;
  visibility: hidden;
  pointer-events: none;
}
.at {
  position: relative;
}
.at::after {
  content: "";
  position: absolute;
  left: 0;
  bottom: 0;
  width: 1ch;
  height: 2px;
  visibility: visible;
  background: var(--phosphor);
  box-shadow: 0 0 calc(8px * var(--crt-glow))
    color-mix(in srgb, var(--phosphor) calc(var(--crt-glow) * 100%), transparent);
  animation: blink 1s steps(1) infinite;
}
/* Scoped styles rename their keyframes: the same as tactile.css's. */
@keyframes blink {
  50% {
    opacity: 0;
  }
}
</style>
