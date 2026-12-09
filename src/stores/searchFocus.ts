// "Focus the library search field": requested by the header's Search key, honoured by
// the library page once its input exists (right after navigating, or immediately when
// the library is already open).

import { ref, watch, type Ref } from "vue";

const pending = ref(false);

export function requestSearchFocus() {
  pending.value = true;
}

export function useSearchFocus(input: Ref<HTMLInputElement | undefined>) {
  watch(
    [pending, input],
    () => {
      if (!pending.value || !input.value) return;
      input.value.focus();
      pending.value = false;
    },
    { immediate: true, flush: "post" },
  );
}
