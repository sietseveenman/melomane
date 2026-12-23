// Flat play queue. Framework-agnostic and immutable: every
// operation returns a new state, so a Vue store can hold it in a shallowRef.
//
// Each entry gets a unique `key`, because the same track can be in the queue twice
// (e.g. "add to queue" of a song that's already there). Reorder, remove and
// un-shuffle all work on keys, never on track identity.

export type Repeat = "off" | "all" | "one";

export interface QueueSource {
  kind: "album" | "playlist" | "artist" | "library" | "search" | "favorites" | "downloads";
  id?: string;
  name: string;
}

export interface QueueItem<T> {
  key: number;
  track: T;
  /** Added by "Play next" / "Add to queue": later additions line up behind it. */
  queued?: true;
}

export interface QueueState<T> {
  /** Effective play order. This is what savePlayQueue stores. */
  items: readonly QueueItem<T>[];
  /** Index of the current item in `items`; -1 when the queue is empty. */
  index: number;
  repeat: Repeat;
  shuffle: boolean;
  /** Keys in pre-shuffle order, kept locally to un-shuffle. Only set while shuffled. */
  originalOrder?: readonly number[];
  source?: QueueSource;
}

export type Random = () => number;

let lastKey = 0;
function wrap<T>(tracks: readonly T[], queued = false): QueueItem<T>[] {
  return tracks.map((track) =>
    queued ? { key: ++lastKey, track, queued } : { key: ++lastKey, track },
  );
}

export function emptyQueue<T>(): QueueState<T> {
  return { items: [], index: -1, repeat: "off", shuffle: false };
}

export function currentItem<T>(state: QueueState<T>): QueueItem<T> | undefined {
  return state.items[state.index];
}

export function currentTrack<T>(state: QueueState<T>): T | undefined {
  return currentItem(state)?.track;
}

/** Tracks after the current one, in play order. */
export function upcoming<T>(state: QueueState<T>): readonly QueueItem<T>[] {
  return state.items.slice(state.index + 1);
}

/**
 * Replace the queue with `tracks` (an album, playlist, ...), starting at `start`.
 * Keeps the repeat and shuffle settings; when shuffled, the start track plays first.
 */
export function playFrom<T>(
  state: QueueState<T>,
  tracks: readonly T[],
  start = 0,
  source?: QueueSource,
  random: Random = Math.random,
): QueueState<T> {
  const items = wrap(tracks);
  if (items.length === 0)
    return { ...emptyQueue<T>(), repeat: state.repeat, shuffle: state.shuffle };
  const index = clamp(start, 0, items.length - 1);
  const next: QueueState<T> = { items, index, repeat: state.repeat, shuffle: false, source };
  return state.shuffle ? setShuffle(next, true, random) : next;
}

export function jumpTo<T>(state: QueueState<T>, index: number): QueueState<T> {
  if (index < 0 || index >= state.items.length || index === state.index) return state;
  return { ...state, index };
}

export function hasNext<T>(state: QueueState<T>): boolean {
  return state.items.length > 0 && (state.repeat !== "off" || state.index < state.items.length - 1);
}

export function hasPrevious<T>(state: QueueState<T>): boolean {
  return state.items.length > 0 && (state.repeat !== "off" || state.index > 0);
}

/**
 * Move to the next track. `reason` is "ended" when the current track finished on its
 * own (repeat one then replays it) and "skip" when the user pressed next.
 * Returns undefined at the end of the queue with repeat off: playback stops.
 */
export function next<T>(
  state: QueueState<T>,
  reason: "ended" | "skip" = "skip",
  random: Random = Math.random,
): QueueState<T> | undefined {
  if (state.items.length === 0) return undefined;
  if (reason === "ended" && state.repeat === "one") return state;
  if (state.index < state.items.length - 1) return { ...state, index: state.index + 1 };
  if (state.repeat === "off") return undefined;
  // Wrap around (repeat all, or skipping past the end with repeat one).
  if (!state.shuffle) return { ...state, index: 0 };
  return reshuffle(state, random);
}

/**
 * Move to the previous track. The "restart if > 3 s in" rule belongs to the player,
 * which knows the position. Returns undefined at the start of the queue with repeat
 * off: the player then restarts the current track.
 */
export function previous<T>(state: QueueState<T>): QueueState<T> | undefined {
  if (state.items.length === 0) return undefined;
  if (state.index > 0) return { ...state, index: state.index - 1 };
  if (state.repeat === "off") return undefined;
  return { ...state, index: state.items.length - 1 };
}

/** Insert tracks right after the current one, ahead of anything queued before. */
export function playNext<T>(state: QueueState<T>, tracks: readonly T[]): QueueState<T> {
  return insert(state, wrap(tracks, true), state.index + 1);
}

/**
 * Queue tracks to play next: after the current one and after tracks queued earlier
 * (so they play in the order they were added), but before the rest of the list.
 */
export function addToQueue<T>(state: QueueState<T>, tracks: readonly T[]): QueueState<T> {
  let at = state.index + 1;
  while (state.items[at]?.queued) at++;
  return insert(state, wrap(tracks, true), at);
}

/** Append tracks to the very end of the queue (e.g. autoplay's similar songs). */
export function append<T>(state: QueueState<T>, tracks: readonly T[]): QueueState<T> {
  return insert(state, wrap(tracks), state.items.length, true);
}

function insert<T>(
  state: QueueState<T>,
  added: readonly QueueItem<T>[],
  at: number,
  atEnd = false,
): QueueState<T> {
  if (added.length === 0) return state;
  const items = [...state.items];
  items.splice(at, 0, ...added);
  // Adding to an empty queue makes the first added track current (paused).
  const index = state.index === -1 ? 0 : state.index;

  let originalOrder = state.originalOrder;
  if (originalOrder) {
    // Keep the added tracks behind the same item in the un-shuffled order.
    const keys = added.map((i) => i.key);
    const order = [...originalOrder];
    const before = state.items[at - 1];
    const pos = atEnd || !before ? order.length : order.indexOf(before.key) + 1;
    order.splice(pos, 0, ...keys);
    originalOrder = order;
  }
  return { ...state, items, index, originalOrder };
}

/** Remove the item at `index`. Removing the current item makes the following one current. */
export function remove<T>(state: QueueState<T>, index: number): QueueState<T> {
  const item = state.items[index];
  if (!item) return state;
  const items = state.items.filter((_, i) => i !== index);
  let current = state.index;
  if (index < current) current--;
  if (current >= items.length) current = items.length - 1;
  if (items.length === 0) current = -1;
  return {
    ...state,
    items,
    index: current,
    originalOrder: state.originalOrder?.filter((k) => k !== item.key),
  };
}

/** Move the item at `from` to position `to` in play order. The current track keeps playing. */
export function move<T>(state: QueueState<T>, from: number, to: number): QueueState<T> {
  const n = state.items.length;
  if (from < 0 || from >= n || to < 0 || to >= n || from === to) return state;
  const items = [...state.items];
  const [item] = items.splice(from, 1);
  items.splice(to, 0, item!);
  const currentKey = currentItem(state)!.key;
  return { ...state, items, index: items.findIndex((i) => i.key === currentKey) };
}

/** Remove everything after the current track. */
export function clearUpcoming<T>(state: QueueState<T>): QueueState<T> {
  if (state.index === -1) return state;
  const items = state.items.slice(0, state.index + 1);
  const keep = new Set(items.map((i) => i.key));
  return { ...state, items, originalOrder: state.originalOrder?.filter((k) => keep.has(k)) };
}

export function setRepeat<T>(state: QueueState<T>, repeat: Repeat): QueueState<T> {
  return state.repeat === repeat ? state : { ...state, repeat };
}

/**
 * Shuffle on: the current track moves to the front and everything else is shuffled.
 * Shuffle off: back to the original order, positioned at the current track.
 */
export function setShuffle<T>(
  state: QueueState<T>,
  shuffle: boolean,
  random: Random = Math.random,
): QueueState<T> {
  if (state.shuffle === shuffle) return state;
  if (state.items.length === 0) return { ...state, shuffle, originalOrder: undefined };

  if (shuffle) {
    const current = currentItem(state)!;
    const rest = shuffled(
      state.items.filter((_, i) => i !== state.index),
      random,
    );
    return {
      ...state,
      shuffle,
      items: [current, ...rest],
      index: 0,
      originalOrder: state.items.map((i) => i.key),
    };
  }

  const byKey = new Map(state.items.map((i) => [i.key, i]));
  const items = (state.originalOrder ?? []).flatMap((k) => byKey.get(k) ?? []);
  // Defensive: anything not in originalOrder goes at the end rather than being lost.
  const known = new Set(items.map((i) => i.key));
  for (const i of state.items) if (!known.has(i.key)) items.push(i);
  const currentKey = currentItem(state)!.key;
  return {
    ...state,
    shuffle,
    items,
    index: items.findIndex((i) => i.key === currentKey),
    originalOrder: undefined,
  };
}

/** Repeat all + shuffle wrap-around: new order, not starting with the track that just played. */
function reshuffle<T>(state: QueueState<T>, random: Random): QueueState<T> {
  const last = currentItem(state)!;
  const items = shuffled(state.items, random);
  if (items.length > 1 && items[0]!.key === last.key) {
    const swap = 1 + Math.floor(random() * (items.length - 1));
    [items[0], items[swap]] = [items[swap]!, items[0]!];
  }
  return { ...state, items, index: 0 };
}

/** Fisher–Yates; returns a new array. */
export function shuffled<T>(list: readonly T[], random: Random = Math.random): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Shuffled for another round after `last`: it doesn't come first, unless it's all there is. */
export function reshuffled<T extends { id: string }>(
  list: readonly T[],
  last: string,
  random: Random = Math.random,
): T[] {
  const out = shuffled(list, random);
  if (out.length > 1 && out[0]!.id === last) out.push(out.shift()!);
  return out;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}
