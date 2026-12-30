<script setup lang="ts">
// A labelled line on a CRT display (goes in a .crt-screen) to type on, with a terminal's cursor.
// Attributes go to the input. The slot is for a key at the end of the line.
import { ref } from "vue";
import CrtCaret from "@/components/CrtCaret.vue";

defineOptions({ inheritAttrs: false });
const { type = "text" } = defineProps<{ label: string; type?: "text" | "password" }>();
const text = defineModel<string>({ required: true });
const input = ref<HTMLInputElement>();
</script>

<template>
  <label class="line">
    <span class="micro">{{ label }}</span>
    <span class="entry">
      <input ref="input" v-model="text" v-bind="$attrs" :type="type" class="crt-input ph" />
      <slot />
    </span>
    <CrtCaret :field="input" :text="text" :masked="type === 'password'" />
  </label>
</template>

<style scoped>
.line {
  display: block;
  padding-top: 10px;
  cursor: text;
}
/* Between lines, and between the last one and whatever comes under it. */
.line:not(:last-child) {
  border-bottom: 1px dashed color-mix(in srgb, var(--phosphor) 25%, transparent);
}
.micro {
  display: block;
  padding: 0 14px;
}
/* The line you're on. */
.line:focus-within .micro {
  color: var(--phosphor);
}
.entry {
  display: flex;
  align-items: center;
}
.crt-input {
  flex: 1;
  min-width: 0;
  padding: 4px 14px 10px;
}
</style>
