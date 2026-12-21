// Whether Now Playing's own transport is on screen. While it is, the mini player
// (PlayerBar) slides away: the same controls twice is one set too many. Scroll them out
// of view (a long queue on a phone) and it slides back.

import { onBeforeUnmount, readonly, ref, watch, type Ref } from "vue";

const visible = ref(false);

export function useNowControlsVisible() {
  return readonly(visible);
}

/** Tracks `el` (Now Playing's controls) for as long as the calling component lives. */
export function observeNowControls(el: Ref<HTMLElement | undefined>) {
  let observer: IntersectionObserver | undefined;
  const stop = watch(
    el,
    (target) => {
      observer?.disconnect();
      visible.value = false;
      if (!target) return;
      observer = new IntersectionObserver(([entry]) => {
        visible.value = !!entry?.isIntersecting;
      });
      observer.observe(target);
    },
    { immediate: true, flush: "post" },
  );
  onBeforeUnmount(() => {
    stop();
    observer?.disconnect();
    visible.value = false;
  });
}
