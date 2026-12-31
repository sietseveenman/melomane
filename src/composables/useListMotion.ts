// Drag-to-reorder and animated removal for a vertical list of rows (the queue, an
// editable playlist). Rows must carry `data-index` (their index in the underlying list)
// and `data-key` (a stable key), and bind `rowStyle(key, index)`.
//
// Drag: the grip captures the pointer; rows are measured once at drag start, and the
// drop target changes when the pointer crosses a neighbour's midpoint. While dragging,
// the rows between the start and the target slide over by one row to open a gap where
// the item will land. On drop the list is reordered for real, with transitions off for
// a frame so rows don't jump, and the dragged row eases from where it was let go.
// In a list with its own `scroller`, holding the row near its top or bottom edge scrolls it.
//
// Remove: the row fades out, then the rows below spring up into place (FLIP: measure,
// remove, invert with a transform, play), each starting a little after the one above
// with an overshooting ease. Rows added or removed elsewhere (another device, the player
// bar) fade in or out the same way while the rest spring to their new places
// (`animateChanges`). A removed row is already gone from the DOM by then, so a copy of it
// fades out in its place.

import { nextTick, ref, shallowReactive, shallowRef, type Ref } from "vue";

const FADE_MS = 140;
const STAGGER_S = 0.035;
const SPRING = "transform 0.5s cubic-bezier(0.24, 1.1, 0.44, 1)";
/** How close to the scroller's edge a drag starts scrolling it (px). */
const EDGE = 48;
/** Scroll speed (px/s) where that zone starts, and at the edge and beyond. */
const SCROLL_MIN = 80;
const SCROLL_MAX = 900;
/** How far the pointer has to move toward an edge first: picking up a row there isn't enough. */
const SCROLL_SLACK = 6;

export function useListMotion<K extends string | number>(
  list: Ref<HTMLElement | undefined>,
  opts: {
    /** Index (in the underlying list) of the first row shown. */
    first?: () => number;
    keyAt: (index: number) => K;
    move: (from: number, to: number) => void;
    /** The element the list scrolls in: scrolls along with a drag near its edges. */
    scroller?: Ref<HTMLElement | undefined>;
  },
) {
  const first = opts.first ?? (() => 0);
  const drag = ref<{ from: number; to: number; dy: number }>();
  const settle = shallowRef<{ key: K; y: number }>();
  const leaving = shallowReactive(new Set<K>());
  let mids: number[] = [];
  let step = 0; // dragged row height + gap: how far the other rows shift
  let startY = 0;
  let pointerY = 0;
  let startScroll = 0;
  /** removeWithMotion is applying its own removal: the change animates itself. */
  let removing = false;

  function dragStart(e: PointerEvent, index: number) {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const rects = [...(list.value?.querySelectorAll<HTMLElement>("[data-index]") ?? [])].map((r) =>
      r.getBoundingClientRect(),
    );
    const own = rects[index - first()];
    if (!own) return;
    mids = rects.map((b) => b.top + b.height / 2);
    const gap = rects.length > 1 ? rects[1]!.top - rects[0]!.bottom : 0;
    step = own.height + gap;
    startY = pointerY = e.clientY;
    drag.value = { from: index, to: index, dy: 0 };
    const scroller = opts.scroller?.value;
    if (!scroller) return;
    startScroll = scroller.scrollTop;
    scrollAlong(scroller);
  }

  function dragMove(e: PointerEvent) {
    pointerY = e.clientY;
    place();
  }

  /** Put the dragged row under the pointer, and find where it would land. */
  function place() {
    const d = drag.value;
    if (!d) return;
    const f = first();
    const own = mids[d.from - f]!;
    const scroller = opts.scroller?.value;
    let dy = pointerY - startY + (scroller ? scroller.scrollTop - startScroll : 0);
    let to = f + mids.filter((m) => m < own + dy).length;
    if (to > d.from) to--; // the dragged row's own midpoint is counted
    // Within the list: a row past its end would make it longer, and scroll on forever.
    if (scroller) dy = Math.min(mids.at(-1)! - own, Math.max(mids[0]! - own, dy));
    drag.value = { ...d, to: Math.max(f, to), dy };
  }

  /** px/s to scroll at for where the pointer is: up is negative, 0 away from the edges. */
  function scrollSpeed(scroller: HTMLElement) {
    const box = scroller.getBoundingClientRect();
    // The part on screen: on a phone the list can run on below the window.
    const above = Math.max(0, box.top) + EDGE - pointerY;
    const below = pointerY - (Math.min(innerHeight, box.bottom) - EDGE);
    const moved = pointerY - startY;
    const speed = (depth: number) =>
      SCROLL_MIN + (SCROLL_MAX - SCROLL_MIN) * Math.min(1, depth / EDGE);
    if (above > 0 && moved < -SCROLL_SLACK) return -speed(above);
    if (below > 0 && moved > SCROLL_SLACK) return speed(below);
    return 0;
  }

  /** While dragging: scroll near the edges, and keep the row under the pointer as the list
   * scrolls (also by wheel). */
  function scrollAlong(scroller: HTMLElement) {
    const dragged = drag.value?.from;
    let last = performance.now();
    let seen = scroller.scrollTop;
    let rest = 0; // scrollTop may round: what's left goes to the next frame
    const frame = (now: number) => {
      if (drag.value?.from !== dragged || !scroller.isConnected) return;
      const speed = scrollSpeed(scroller);
      rest = speed ? rest + (speed * Math.min(50, Math.max(0, now - last))) / 1000 : 0;
      last = now;
      const px = Math.trunc(rest);
      rest -= px;
      if (px) scroller.scrollTop += px;
      if (scroller.scrollTop !== seen) {
        seen = scroller.scrollTop;
        place();
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  function dragEnd() {
    const d = drag.value;
    if (!d) return;
    drag.value = undefined;
    if (d.from === d.to) return; // the row transitions back into place
    // In its new slot, start the row where it was let go; then let it settle.
    settle.value = { key: opts.keyAt(d.from), y: d.dy - (d.to - d.from) * step };
    opts.move(d.from, d.to);
    requestAnimationFrame(() => requestAnimationFrame(() => (settle.value = undefined)));
  }

  function dragCancel() {
    drag.value = undefined;
  }

  function rowStyle(key: K, index: number) {
    if (settle.value?.key === key) return { transform: `translateY(${settle.value.y}px)` };
    const d = drag.value;
    if (!d) return {};
    let y = 0;
    if (index === d.from) y = d.dy;
    else if (d.from < d.to && index > d.from && index <= d.to) y = -step;
    else if (d.to < d.from && index >= d.to && index < d.from) y = step;
    return y ? { transform: `translateY(${y}px)` } : {};
  }

  const rowEls = () => [...(list.value?.querySelectorAll<HTMLElement>("[data-key]") ?? [])];
  const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  /** Where each row is now (by `data-key`), before a change. */
  function measure(): Map<string | undefined, number> {
    return new Map(rowEls().map((el) => [el.dataset.key, el.getBoundingClientRect().top]));
  }

  /** After a change: spring moved rows from where they were (`before`) into place, and
   * fade and grow `entering` rows in. Each row starts a little after the one above. */
  function springFrom(before: Map<string | undefined, number>, entering = new Set<string>()) {
    let n = 0;
    for (const el of rowEls()) {
      const isNew = entering.has(el.dataset.key ?? "");
      const top = before.get(el.dataset.key);
      const dy = top === undefined ? 0 : top - el.getBoundingClientRect().top;
      if (!dy && !isNew) continue;
      const delay = n++ * STAGGER_S;
      el.style.transition = "none";
      el.style.transform = isNew ? "scale(0.96)" : `translateY(${dy}px)`;
      if (isNew) el.style.opacity = "0";
      void el.offsetHeight; // commit the inverted position before animating
      el.style.transition = `${SPRING} ${delay}s, opacity ${FADE_MS * 2}ms ease ${delay}s`;
      el.style.transform = "";
      el.style.opacity = "";
      const done = (e: TransitionEvent) => {
        if (e.target !== el || e.propertyName !== "transform") return;
        el.style.transition = "";
        el.removeEventListener("transitionend", done);
      };
      el.addEventListener("transitionend", done);
    }
  }

  /** Fade the row out, run `remove` (which finds the row's current index itself and
   * returns false if it's gone), then spring the rows below into place. */
  async function removeWithMotion(key: K, remove: () => boolean | void) {
    if (leaving.has(key)) return;
    const reduce = reducedMotion();
    if (!reduce) {
      leaving.add(key);
      await new Promise((r) => setTimeout(r, FADE_MS));
    }
    const before = measure();
    leaving.delete(key);
    removing = true;
    try {
      if (remove() === false || reduce) return;
      await nextTick();
    } finally {
      removing = false;
    }
    springFrom(before);
  }

  /** A copy of the row with `key`, placed over it, for fading out once the row is gone. */
  function ghost(key: string) {
    const host = list.value;
    const el = rowEls().find((r) => r.dataset.key === key);
    if (!host || !el) return;
    const at = el.getBoundingClientRect();
    const origin = host.getBoundingClientRect();
    const copy = el.cloneNode(true) as HTMLElement;
    delete copy.dataset.key;
    delete copy.dataset.index;
    copy.removeAttribute("id");
    copy.setAttribute("aria-hidden", "true");
    copy.inert = true;
    Object.assign(copy.style, {
      position: "absolute",
      top: `${at.top - origin.top}px`,
      left: `${at.left - origin.left}px`,
      width: `${at.width}px`,
      margin: "0",
      zIndex: "1",
      pointerEvents: "none",
      transition: `opacity ${FADE_MS}ms ease, transform ${FADE_MS}ms ease`,
    });
    return copy;
  }

  function fadeOut(copies: HTMLElement[]) {
    const host = list.value;
    if (!host || !copies.length) return;
    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    host.append(...copies);
    void host.offsetHeight; // commit the copies before fading them
    for (const c of copies) {
      c.style.opacity = "0";
      c.style.transform = "scale(0.96)";
    }
    setTimeout(() => copies.forEach((c) => c.remove()), FADE_MS + 60);
  }

  /**
   * Call before the list changes (a `flush: "pre"` watcher): rows added fade in, rows
   * removed fade out, and the rest spring to their new places. Not while a drag or
   * removal is running, which animate themselves.
   */
  function animateChanges(next: readonly K[], prev: readonly K[] | undefined) {
    if (!prev?.length || removing || drag.value || settle.value || leaving.size) return;
    if (reducedMotion()) return;
    const now = new Set(next);
    const old = new Set(prev);
    const added = next.filter((k) => !old.has(k));
    const removed = prev.filter((k) => !now.has(k));
    if (!added.length && !removed.length) return; // a reorder animates itself
    if (added.length === next.length) return; // a new list
    const before = measure();
    const copies = removed.map((k) => ghost(String(k))).filter((c) => !!c);
    void nextTick(() => {
      fadeOut(copies);
      springFrom(before, new Set(added.map(String)));
    });
  }

  return {
    drag,
    settle,
    leaving,
    rowStyle,
    dragStart,
    dragMove,
    dragEnd,
    dragCancel,
    removeWithMotion,
    animateChanges,
  };
}
