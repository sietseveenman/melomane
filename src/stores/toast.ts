// One short status message at a time (the design's toast strip).

import { ref } from "vue";

const message = ref("");
/** Whether the toast shows. Separate from the text, which stays while it fades out. */
const visible = ref(false);
let timer: ReturnType<typeof setTimeout> | undefined;

export function toast(text: string, ms = 2200) {
  message.value = text;
  visible.value = true;
  clearTimeout(timer);
  timer = setTimeout(() => (visible.value = false), ms);
}

export function useToast() {
  return { message, visible };
}
