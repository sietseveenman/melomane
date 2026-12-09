// One short status message at a time (the design's toast strip).

import { ref } from "vue";

const message = ref("");
let timer: ReturnType<typeof setTimeout> | undefined;

export function toast(text: string, ms = 2200) {
  message.value = text;
  clearTimeout(timer);
  timer = setTimeout(() => (message.value = ""), ms);
}

export function useToast() {
  return { message };
}
