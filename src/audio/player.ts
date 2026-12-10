// Player engine: drives the audio element from the queue model and wires up Media
// Session (lock screen, media keys). Framework-agnostic: the Vue store subscribes to
// state snapshots.
//
// With a second (standby) element, the next track loads there while the current one
// nears its end, and starts just before the current one ends (HANDOFF_LEAD), while the
// old track plays out its last moment. Some element is playing at all times: on Android,
// Chrome stops its media foreground service as soon as nothing plays, can't start it
// again from the background, and Android then mutes Chrome's audio. The next track would
// play on silently (its position moving) until the app was opened again. A track that
// ends before the handoff (no preload in time) still swaps or loads from "ended".

import * as Q from "@/queue";

/** The subset of HTMLAudioElement the player uses; tests pass a fake. */
export interface AudioLike extends EventTarget {
  src: string;
  currentTime: number;
  readonly duration: number;
  readonly paused: boolean;
  volume: number;
  playbackRate: number;
  preload: string;
  play(): Promise<void>;
  pause(): void;
  load(): void;
  removeAttribute(name: string): void;
}

export interface TrackInfo {
  title: string;
  artist?: string;
  album?: string;
  artworkUrl?: string;
  /** Seconds, from the catalog; used until the audio element knows better. */
  duration?: number;
}

export interface PlayerOptions<T> {
  audio: AudioLike;
  /**
   * A second element to load the next track into ahead of time (see the top of this
   * file). Without it, the next track loads when the current one ends.
   */
  standby?: AudioLike;
  /**
   * Media URL for a track. May be a promise (e.g. an object URL for a stored download):
   * playback starts once it resolves. A rejected promise counts as a load error. Called
   * for the next track too, ahead of time.
   */
  src(track: T): string | Promise<string>;
  /** A URL from `src` is no longer used by any element (e.g. to revoke an object URL). */
  release?(url: string): void;
  info(track: T): TrackInfo;
  /** Omit (or pass undefined) where Media Session isn't available. */
  mediaSession?: MediaSession;
  random?: Q.Random;
  /**
   * Read at each play/pause press: when true, playback spins up and down like a record
   * player (the playback rate ramps) instead of starting and stopping instantly.
   */
  turntable?: () => boolean;
  /**
   * Linear gain (0..1) for a track on top of the user's volume, e.g. ReplayGain. Read
   * when a track loads and on refreshGain(). The element's volume can't go above 1, so
   * this can only turn a track down.
   */
  gain?: (track: T) => number;
}

export interface PlayerState<T> {
  queue: Q.QueueState<T>;
  /** The user wants playback (play pressed); true while buffering too. */
  playing: boolean;
  /** Waiting for data while `playing`. */
  buffering: boolean;
  /** Seconds. */
  position: number;
  /** Seconds; 0 when unknown. */
  duration: number;
  /** 0..1 */
  volume: number;
  error?: string;
}

/** Restart the track instead of going back when further in than this (seconds). */
export const RESTART_THRESHOLD = 3;
/**
 * Start loading the next track this long before the current one ends (seconds): late
 * enough not to compete with the current track's own buffering, early enough to have
 * the start of the next one by the end, even on a slow connection.
 */
export const PRELOAD_LEAD = 30;
/**
 * Start the preloaded next track this long before the current one ends (seconds), so
 * playback never stops between tracks (see the top of this file). The check runs on
 * "timeupdate", every 250 ms or so, so the overlap is 0.25 to 0.5 s of the old track's
 * tail, usually its fade or silence.
 */
export const HANDOFF_LEAD = 0.5;

/** One turntable ramp: time from a stop to full speed (or back), and its curve. */
export interface Ramp {
  ms: number;
  ease: (t: number) => number;
}

/**
 * Each press picks one of these at random, so no two starts or stops sound quite
 * alike. Spin-ups follow the motor's torque: fast, then settling at full speed.
 */
export const SPIN_UPS: readonly Ramp[] = [
  { ms: 700, ease: (t) => 1 - (1 - t) ** 2 },
  { ms: 640, ease: (t) => 1 - (1 - t) ** 1.8 },
  { ms: 760, ease: (t) => 1 - (1 - t) ** 2.3 },
  { ms: 820, ease: (t) => 1 - (1 - t) ** 2.6 },
];
/** Spin-downs follow friction: a steady slowdown, give or take. */
export const SPIN_DOWNS: readonly Ramp[] = [
  { ms: 1100, ease: (t) => t },
  { ms: 1020, ease: (t) => t ** 1.15 },
  { ms: 1180, ease: (t) => 1 - (1 - t) ** 1.2 },
  { ms: 1250, ease: (t) => t ** 1.3 },
];
/** Playback rate the ramps start from and stop at. Chrome rejects rates below 1/16. */
export const MIN_RATE = 0.07;
const RAMP_TICK_MS = 16;

export type Player<T> = ReturnType<typeof createPlayer<T>>;

export function createPlayer<T>(options: PlayerOptions<T>) {
  const { mediaSession, random = Math.random } = options;
  /** The element playing the current track; swaps with `standby` at a track change. */
  let audio = options.audio;
  let standby = options.standby;
  audio.preload = "auto";
  if (standby) standby.preload = "auto";

  let state: PlayerState<T> = {
    queue: Q.emptyQueue<T>(),
    playing: false,
    buffering: false,
    position: 0,
    duration: 0,
    volume: audio.volume,
  };
  /** The user's volume; the element plays at this times the track's gain. */
  let volume = audio.volume;
  /** Key of the queue item currently loaded into the audio element. */
  let loadedKey: number | undefined;
  /** The current track's src is still resolving (an async `src`). */
  let srcPending = false;
  /**
   * The queue after the current track ends, worked out ahead (see prepare) from the
   * queue in `from`. Kept so a reshuffle at the wrap-around isn't rolled again at the end.
   */
  let upNext: { from: Q.QueueState<T>; after: Q.QueueState<T> | undefined } | undefined;
  /** Key of the queue item loaded (or loading) into the standby element. */
  let standbyKey: number | undefined;
  /** Its src is still resolving. */
  let standbyPending = false;
  /** It failed to load; the track then loads the usual way when its turn comes. */
  let standbyFailed = false;
  /** Set during a handoff: the old element plays out its tail instead of stopping. */
  let handingOff = false;
  /** Elements whose play() has succeeded at least once. */
  const started = new Set<AudioLike>();
  const listeners = new Set<(s: PlayerState<T>) => void>();

  /**
   * How fast the record turns: 0 stopped, 1 full speed, in between while the turntable
   * ramps. Its own channel, as it changes every tick during a ramp.
   */
  let speed = 0;
  const speedListeners = new Set<(speed: number) => void>();
  function setSpeed(value: number) {
    if (value === speed) return;
    speed = value;
    for (const l of speedListeners) l(speed);
  }
  /** Outside a ramp the record turns at full speed while playing (or buffering). */
  const syncSpeed = () => ramp === undefined && setSpeed(state.playing ? 1 : 0);

  // Turntable ramp. A timer rather than requestAnimationFrame so a spin-down still
  // finishes (and pauses) in a background tab or from the lock screen.
  let ramp: ReturnType<typeof setInterval> | undefined;
  let spinningDown = false;

  function setRate(rate: number) {
    try {
      audio.playbackRate = rate;
    } catch {
      // Rate out of this browser's supported range; skip this step.
    }
  }

  const pick = (ramps: readonly Ramp[]) =>
    ramps[Math.min(ramps.length - 1, Math.floor(random() * ramps.length))]!;

  /** Ramp the playback rate from where it is to `target`, then call `done`. */
  function rampTo(target: number, { ms: fullMs, ease }: Ramp, done?: () => void) {
    clearInterval(ramp);
    const from = audio.playbackRate;
    // A reversed ramp (play pressed mid spin-down) only covers the remaining distance.
    const ms = (fullMs * Math.abs(target - from)) / (1 - MIN_RATE);
    const start = Date.now();
    const tick = () => {
      const t = ms > 0 ? Math.min(1, (Date.now() - start) / ms) : 1;
      const rate = t < 1 ? from + (target - from) * ease(t) : target;
      setRate(rate);
      setSpeed(rate);
      if (t < 1) return;
      clearInterval(ramp);
      ramp = undefined;
      done?.();
    };
    ramp = setInterval(tick, RAMP_TICK_MS);
    tick();
  }

  function stopRamp() {
    clearInterval(ramp);
    ramp = undefined;
    if (spinningDown) audio.pause();
    spinningDown = false;
    setRate(1);
    syncSpeed();
  }

  const turntable = () => options.turntable?.() ?? false;

  function applyVolume() {
    const track = Q.currentTrack(state.queue);
    const gain = track && options.gain ? options.gain(track) : 1;
    audio.volume = Math.max(0, Math.min(1, volume * Math.max(0, Math.min(1, gain))));
  }

  function set(patch: Partial<PlayerState<T>>) {
    const wasPlaying = state.playing;
    state = { ...state, ...patch };
    if (mediaSession && state.playing !== wasPlaying) {
      mediaSession.playbackState = state.playing ? "playing" : "paused";
    }
    syncSpeed();
    for (const l of listeners) l(state);
  }

  /** Apply a new queue state and load its current track if that changed. */
  function setQueue(queue: Q.QueueState<T> | undefined, autoplay = false) {
    if (!queue) return;
    set({ queue });
    const item = Q.currentItem(queue);
    const changed = item?.key !== loadedKey;
    if (changed) {
      load(item);
      updateMediaSession();
    }
    if (!item) pause();
    // A new current track keeps playing if we were playing.
    else if (autoplay || (changed && state.playing)) play();
  }

  function setSrc(el: AudioLike, url: string) {
    const old = el.src;
    el.src = url;
    if (old && old !== url) options.release?.(old);
  }

  function clearSrc(el: AudioLike) {
    const old = el.src;
    el.pause();
    el.removeAttribute("src");
    el.load();
    if (old) options.release?.(old);
  }

  function load(item: Q.QueueItem<T> | undefined) {
    stopRamp();
    loadedKey = item?.key;
    if (!item) {
      srcPending = false;
      clearStandby();
      clearSrc(audio);
      set({ position: 0, duration: 0, buffering: false, error: undefined });
      return;
    }
    if (standby && item.key === standbyKey && !standbyPending && !standbyFailed) {
      // Preloaded: swap the elements. setQueue starts it when playing. At a handoff the
      // old element plays to its end and is cleared then (see the "ended" listener).
      const old = audio;
      audio = standby;
      standby = old;
      standbyKey = undefined;
      srcPending = false;
      if (!handingOff) clearSrc(old);
      applyVolume();
      const info = options.info(item.track);
      set({
        position: audio.currentTime,
        duration: Number.isFinite(audio.duration) ? audio.duration : (info.duration ?? 0),
        buffering: false,
        error: undefined,
      });
      updatePositionState();
      return;
    }
    clearStandby();
    applyVolume();
    const src = options.src(item.track);
    if (typeof src === "string") {
      srcPending = false;
      setSrc(audio, src);
    } else {
      srcPending = true;
      const key = item.key;
      src.then(
        (url) => {
          if (loadedKey !== key) {
            options.release?.(url); // another track was loaded meanwhile
            return;
          }
          srcPending = false;
          setSrc(audio, url);
          if (state.playing) startAudio();
        },
        () => {
          if (loadedKey !== key) return;
          srcPending = false;
          set({ playing: false, buffering: false, error: "This track can't be played." });
        },
      );
    }
    set({
      position: 0,
      duration: options.info(item.track).duration ?? 0,
      error: undefined,
    });
  }

  /** The queue once the current track ends; undefined to stop. */
  function afterEnd() {
    return upNext?.from === state.queue ? upNext.after : Q.next(state.queue, "ended", random);
  }

  /** Load the track after the current one into the standby element, if not already. */
  function prepare() {
    if (!standby) return;
    const after = afterEnd();
    upNext = { from: state.queue, after };
    const item = after && Q.currentItem(after);
    // Nothing next, or the same item again (repeat one): the current element replays it.
    if (!item || item.key === loadedKey) return clearStandby();
    if (item.key === standbyKey) return;
    clearStandby();
    standbyKey = item.key;
    const src = options.src(item.track);
    if (typeof src === "string") {
      setSrc(standby, src);
      return;
    }
    standbyPending = true;
    const key = item.key;
    src.then(
      (url) => {
        if (standbyKey !== key || !standbyPending || !standby) {
          options.release?.(url); // replaced meanwhile
          return;
        }
        standbyPending = false;
        setSrc(standby, url);
      },
      () => {
        if (standbyKey !== key) return;
        standbyPending = false;
        standbyFailed = true;
      },
    );
  }

  function clearStandby() {
    if (!standby) return;
    standbyKey = undefined;
    standbyPending = false;
    standbyFailed = false;
    if (standby.src) clearSrc(standby);
  }

  /** Prepare the next track once the current one is within PRELOAD_LEAD of its end. */
  function maybePrepare() {
    if (!standby || srcPending || !state.duration || upNext?.from === state.queue) return;
    if (state.duration - state.position <= PRELOAD_LEAD) prepare();
  }

  /** Start the preloaded next track once the current one is within HANDOFF_LEAD of its end. */
  function maybeHandOff() {
    if (!standby || standbyKey === undefined || standbyPending || standbyFailed) return;
    if (!state.playing || audio.paused || ramp !== undefined) return;
    if (!Number.isFinite(audio.duration)) return;
    if (audio.duration - audio.currentTime > HANDOFF_LEAD) return;
    const after = afterEnd();
    if (!after || Q.currentItem(after)?.key !== standbyKey) return;
    handingOff = true;
    try {
      setQueue(after, true);
    } finally {
      handingOff = false;
    }
  }

  /** Start the audio element; waits for a pending src (see load). */
  function startAudio() {
    if (srcPending) return;
    const el = audio;
    el.play().then(
      () => started.add(el),
      (e: unknown) => {
        // AbortError: a newer load() or pause() interrupted this play(); not a failure.
        if (e instanceof DOMException && e.name === "AbortError") return;
        if (e instanceof DOMException && e.name === "NotAllowedError" && fallBack(el)) return;
        // NotAllowedError: autoplay blocked until the user interacts with the page.
        stopRamp();
        set({ playing: false, buffering: false });
      },
    );
  }

  /**
   * A browser that wants a user gesture for each element (iOS Safari) can refuse to start
   * the standby element after a swap. Swap back to the element it allowed, load the track
   * there the usual way, and stop preloading. False when that doesn't apply.
   */
  function fallBack(refused: AudioLike) {
    const item = Q.currentItem(state.queue);
    if (refused !== audio || started.has(refused) || !standby || !started.has(standby)) {
      return false;
    }
    if (!item || item.key !== loadedKey) return false;
    audio = standby;
    standby = undefined;
    clearSrc(refused);
    loadedKey = undefined;
    load(item);
    if (state.playing) startAudio();
    return true;
  }

  /** `spin`: a play press by the user, which spins up when the turntable is on. */
  function play(spin = false) {
    if (!Q.currentItem(state.queue)) return;
    if (spin && turntable()) {
      spinningDown = false;
      if (audio.paused) setRate(MIN_RATE);
      rampTo(1, pick(SPIN_UPS));
    } else {
      spinningDown = false;
      stopRamp();
    }
    set({ playing: true, error: undefined });
    startAudio();
  }

  /**
   * `spin`: a pause press by the user, which spins down when the turntable is on. The
   * state says paused right away; the audio element pauses when the platter stops.
   */
  function pause(spin = false) {
    if (spin && turntable() && !audio.paused) {
      spinningDown = true;
      // Ramp first, so the state change doesn't stop the record for a tick.
      rampTo(MIN_RATE, pick(SPIN_DOWNS), stopRamp);
      set({ playing: false, buffering: false });
      return;
    }
    stopRamp();
    audio.pause();
    set({ playing: false, buffering: false });
  }

  const press = {
    play: () => play(true),
    pause: () => pause(true),
    toggle: () => (state.playing ? pause(true) : play(true)),
  };

  function seek(seconds: number) {
    if (!Q.currentItem(state.queue)) return;
    const max = state.duration || Infinity;
    audio.currentTime = Math.max(0, Math.min(seconds, max));
    set({ position: audio.currentTime });
  }

  function next() {
    setQueue(Q.next(state.queue, "skip", random));
  }

  function previous() {
    const back = state.position > RESTART_THRESHOLD ? undefined : Q.previous(state.queue);
    if (back) setQueue(back);
    else seek(0);
  }

  function onEnded() {
    const after = afterEnd();
    if (!after) {
      // End of queue with repeat off: stop, rewound to the start of the last track.
      pause();
      seek(0);
      return;
    }
    if (Q.currentItem(after)?.key === loadedKey) {
      // Repeat one, or a single-track queue wrapping around.
      audio.currentTime = 0;
      set({ queue: after, position: 0 });
      play();
      return;
    }
    // Swaps in the preloaded element when there is one, and plays it right away.
    setQueue(after, true);
  }

  // Audio element events. Only "ended" and "error" change the queue; the rest mirror
  // the element into state, including pauses that come from outside (e.g. the OS
  // pausing when headphones are unplugged). Events of the standby element are ignored,
  // except for a failed preload.
  const elements = [audio, standby].filter((el) => el !== undefined);
  const on = (type: string, fn: () => void) => {
    for (const el of elements) {
      el.addEventListener(type, () => {
        if (el === audio) fn();
      });
    }
  };
  on("timeupdate", () => {
    set({ position: audio.currentTime });
    updatePositionState();
    maybePrepare();
    maybeHandOff();
  });
  on("durationchange", () => {
    if (Number.isFinite(audio.duration)) set({ duration: audio.duration });
    updatePositionState();
  });
  on("waiting", () => set({ buffering: state.playing }));
  on("playing", () => {
    if (!spinningDown) set({ playing: true, buffering: false });
  });
  on("pause", () => {
    // Fired for our own pause() too, and between tracks; only an external pause
    // (not at the natural end of a track) clears the playing intent.
    if (!audio.paused || isAtEnd()) return;
    if (state.playing) set({ playing: false, buffering: false });
  });
  on("ended", onEnded);
  on("error", () => {
    if (loadedKey === undefined) return; // from clearing src
    set({ playing: false, buffering: false, error: "This track can't be played." });
  });
  for (const el of elements) {
    // The old element after a handoff: its tail has played out.
    el.addEventListener("ended", () => {
      if (el === standby && standbyKey === undefined && el.src) clearSrc(el);
    });
    el.addEventListener("error", () => {
      if (el === standby && standbyKey !== undefined && !standbyPending) standbyFailed = true;
    });
  }

  function isAtEnd() {
    return Number.isFinite(audio.duration) && audio.currentTime >= audio.duration - 0.25;
  }

  // Media Session: lock screen / notification / media keys.
  function updateMediaSession() {
    if (!mediaSession) return;
    const track = Q.currentTrack(state.queue);
    if (!track) {
      mediaSession.metadata = null;
      return;
    }
    const info = options.info(track);
    mediaSession.metadata = new MediaMetadata({
      title: info.title,
      artist: info.artist ?? "",
      album: info.album ?? "",
      artwork: info.artworkUrl ? [{ src: info.artworkUrl, sizes: "512x512" }] : [],
    });
  }

  function updatePositionState() {
    if (!mediaSession?.setPositionState || !state.duration) return;
    try {
      mediaSession.setPositionState({
        duration: state.duration,
        position: Math.min(state.position, state.duration),
        playbackRate: 1,
      });
    } catch {
      // Throws on inconsistent values during track changes; the next update fixes it.
    }
  }

  if (mediaSession) {
    const handlers: [MediaSessionAction, MediaSessionActionHandler][] = [
      ["play", press.play],
      ["pause", press.pause],
      ["nexttrack", next],
      ["previoustrack", previous],
      ["seekto", (d) => d.seekTime !== undefined && seek(d.seekTime)],
      ["seekbackward", (d) => seek(state.position - (d.seekOffset ?? 10))],
      ["seekforward", (d) => seek(state.position + (d.seekOffset ?? 10))],
      ["stop", () => (pause(), seek(0))],
    ];
    for (const [action, handler] of handlers) {
      try {
        mediaSession.setActionHandler(action, handler);
      } catch {
        // Action not supported by this browser.
      }
    }
  }

  return {
    get state() {
      return state;
    },
    /** The element playing the current track; changes when the elements swap. */
    get element() {
      return audio;
    },
    subscribe(listener: (s: PlayerState<T>) => void): () => void {
      listeners.add(listener);
      listener(state);
      return () => listeners.delete(listener);
    },
    /** Record speed (0..1), immediately and on every change, ramp ticks included. */
    onSpeed(listener: (speed: number) => void): () => void {
      speedListeners.add(listener);
      listener(speed);
      return () => speedListeners.delete(listener);
    },

    /** User presses: these spin up/down when the turntable setting is on. */
    ...press,
    seek,
    next,
    previous,
    setVolume(v: number) {
      volume = Math.max(0, Math.min(1, v));
      applyVolume();
      set({ volume });
    },
    /** Re-read the current track's gain (its setting changed). */
    refreshGain: applyVolume,

    /** Replace the queue (album, playlist, ...) and start playing at `start`. */
    playFrom(tracks: readonly T[], start = 0, source?: Q.QueueSource) {
      setQueue(Q.playFrom(state.queue, tracks, start, source, random), true);
    },
    /** Load a queue without playing (e.g. restoring a saved queue). */
    restore(tracks: readonly T[], start: number, position = 0, source?: Q.QueueSource) {
      pause();
      setQueue(Q.playFrom(state.queue, tracks, start, source, random));
      if (position) seek(position);
    },
    jumpTo: (index: number) => setQueue(Q.jumpTo(state.queue, index), true),
    playNext: (tracks: readonly T[]) => setQueue(Q.playNext(state.queue, tracks)),
    addToQueue: (tracks: readonly T[]) => setQueue(Q.addToQueue(state.queue, tracks)),
    append: (tracks: readonly T[]) => setQueue(Q.append(state.queue, tracks)),
    remove: (index: number) => setQueue(Q.remove(state.queue, index)),
    move: (from: number, to: number) => setQueue(Q.move(state.queue, from, to)),
    clearUpcoming: () => setQueue(Q.clearUpcoming(state.queue)),
    setShuffle: (on: boolean) => setQueue(Q.setShuffle(state.queue, on, random)),
    setRepeat: (repeat: Q.Repeat) => setQueue(Q.setRepeat(state.queue, repeat)),
    cycleRepeat() {
      const order: Q.Repeat[] = ["off", "all", "one"];
      const i = order.indexOf(state.queue.repeat);
      setQueue(Q.setRepeat(state.queue, order[(i + 1) % order.length]!));
    },
  };
}
