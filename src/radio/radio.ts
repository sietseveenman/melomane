// Radio engine: plays one live stream at a time on its own audio elements. Separate from
// the player (src/audio/player.ts), which is built on a queue, durations and seeking; a
// live stream has none of those. Framework-agnostic: the store subscribes to snapshots.
//
// Stopping disconnects, and playing connects again to the live moment. A stream that drops
// after it has played is retried (RETRY_DELAYS); one that never starts fails right away.
//
// The equaliser and the visualizer can only read a stream loaded in CORS mode, which a station
// has to allow; the others don't load at all that way. So CORS is tried first, then a plain
// load. That takes an element of its own: one that the equaliser has routed through Web Audio
// stays routed (src/audio/equaliser.ts), and plays such a station as silence.

/** The subset of HTMLAudioElement the radio uses; tests pass a fake. */
export interface RadioAudio extends EventTarget {
  src: string;
  crossOrigin: string | null;
  readonly paused: boolean;
  readonly ended: boolean;
  volume: number;
  play(): Promise<void>;
  pause(): void;
  load(): void;
  removeAttribute(name: string): void;
}

export interface Tunable {
  id: string;
  name: string;
  streamUrl: string;
}

export type RadioStatus =
  /** Tuned to a station (or none), not playing. */
  | "off"
  /** Waiting for the first sound, or buffering. */
  | "connecting"
  | "live"
  /** The stream dropped; waiting to try again. */
  | "retrying"
  /** Gave up; see `error`. */
  | "error";

export interface RadioState<T> {
  station?: T;
  status: RadioStatus;
  error?: string;
  /** The station refused CORS when it last played: it plays, but can't be read or shaped. */
  plain: boolean;
}

/** Waits before each new attempt after a drop (ms); then it gives up. */
export const RETRY_DELAYS = [1000, 2000, 5000, 10_000, 30_000] as const;
/** No sound for this long counts as a dropped stream (ms). */
export const STALL_MS = 15_000;
/** Live for this long, a stream has recovered: the next drop starts the waits over (ms). */
export const STEADY_MS = 10_000;

/** What a display says about it. */
export const SIGNAL: Record<RadioStatus, string> = {
  off: "Standby",
  connecting: "Tuning",
  live: "On air",
  retrying: "Lost",
  error: "No signal",
};

/** Whether the user wants sound: everything but off and failed. */
export const isOn = (status: RadioStatus) => status !== "off" && status !== "error";

/** What to say about a station that won't play, from what its address gives away. */
export function whyNot(streamUrl: string, securePage: boolean): string {
  if (/\.(pls|m3u)([?#]|$)/i.test(streamUrl)) {
    return "This address is a playlist file, not a stream.";
  }
  if (/\.m3u8([?#]|$)/i.test(streamUrl)) return "This browser can't play this kind of stream.";
  if (securePage && /^http:/i.test(streamUrl)) {
    return "This station has no secure (https) address, so the browser may block it.";
  }
  return "This station can't be reached.";
}

/** The site a station belongs to, for under its name. */
export function hostOf({ homePageUrl, streamUrl }: { homePageUrl?: string; streamUrl: string }) {
  const url = homePageUrl || streamUrl;
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export type Radio<T extends Tunable> = ReturnType<typeof createRadio<T>>;

export function createRadio<T extends Tunable>(options: {
  /** Plays stations in CORS mode. */
  audio: RadioAudio;
  /** Plays the ones that refuse it; never route this one through Web Audio. */
  plainAudio: RadioAudio;
  /** The app runs over HTTPS, where http:// streams get blocked. */
  securePage?: boolean;
}) {
  const { plainAudio, securePage = false } = options;
  options.audio.crossOrigin = "anonymous";
  /** The element in use. */
  let audio = options.audio;
  let state: RadioState<T> = { status: "off", plain: false };
  const listeners = new Set<(s: RadioState<T>) => void>();
  /** The one timer: settling on a station, a stall, or the wait before a retry. */
  let timer: ReturnType<typeof setTimeout> | undefined;
  let retries = 0;
  /** This station has played since the user started it. */
  let played = false;
  let liveSince = 0;
  /** The browser wants another press before the plain element may play. */
  let pressForPlain = false;
  /** The streams that last played that way. Each start tries CORS again: it may have been a hiccup. */
  const plainOnly = new Set<string>();

  function set(patch: Partial<RadioState<T>>) {
    state = { ...state, ...patch };
    for (const l of listeners) l(state);
  }

  function after(ms: number, fn: () => void) {
    clearTimeout(timer);
    timer = setTimeout(fn, ms);
  }

  function disconnect() {
    clearTimeout(timer);
    if (!audio.src) return;
    audio.pause();
    audio.removeAttribute("src");
    audio.load(); // drops the connection
  }

  /** Disconnect, and go on with the CORS element or the plain one. */
  function use(plain: boolean) {
    disconnect();
    audio = plain ? plainAudio : options.audio;
  }

  function connect() {
    const { station } = state;
    if (!station) return;
    set({ status: "connecting", error: undefined });
    after(STALL_MS, dropped);
    const el = audio;
    el.src = station.streamUrl;
    el.play().catch((e: unknown) => {
      // Refused without a user gesture. Other failures also arrive as an "error" event, or
      // mean that a newer connect() or a stop came in between.
      if (el !== audio || !(e instanceof DOMException) || e.name !== "NotAllowedError") return;
      if (el !== plainAudio) return stop();
      pressForPlain = true;
      disconnect();
      set({ status: "error", error: "Press play again." });
    });
  }

  function dropped() {
    if (liveSince && Date.now() - liveSince >= STEADY_MS) retries = 0;
    liveSince = 0;
    disconnect();
    const wait = played ? RETRY_DELAYS[retries] : undefined;
    if (wait === undefined) {
      set({ status: "error", error: whyNot(state.station?.streamUrl ?? "", securePage) });
      return;
    }
    retries++;
    set({ status: "retrying" });
    after(wait, connect);
  }

  /** Start over with the tuned station, after `settleMs`. */
  function start(settleMs = 0) {
    use(pressForPlain);
    pressForPlain = false;
    retries = 0;
    played = false;
    liveSince = 0;
    if (!settleMs) return connect();
    set({ status: "connecting", error: undefined });
    after(settleMs, connect);
  }

  function stop() {
    disconnect();
    set({ status: "off", error: undefined });
  }

  /** Listen to both elements, for as far as they're in use. */
  function listen(type: string, handler: () => void) {
    for (const el of [options.audio, plainAudio]) {
      el.addEventListener(type, () => el === audio && handler());
    }
  }
  listen("playing", () => {
    if (!isOn(state.status) || !audio.src) return;
    clearTimeout(timer);
    played = true;
    const url = state.station?.streamUrl ?? "";
    const plain = audio === plainAudio;
    if (plain) plainOnly.add(url);
    else plainOnly.delete(url);
    liveSince = Date.now();
    set({ status: "live", plain });
  });
  listen("waiting", () => {
    if (state.status !== "live") return;
    set({ status: "connecting" });
    after(STALL_MS, dropped);
  });
  listen("ended", () => {
    if (isOn(state.status) && audio.src) dropped();
  });
  listen("error", () => {
    if (!isOn(state.status) || !audio.src) return;
    if (played || audio === plainAudio) return dropped();
    // Refused in CORS mode, or gone: a plain load tells.
    use(true);
    connect();
  });
  // Paused from outside, e.g. by the OS when headphones are unplugged.
  listen("pause", () => {
    if (state.status === "live" && audio.paused && !audio.ended) stop();
  });

  return {
    get state() {
      return state;
    },
    subscribe(listener: (s: RadioState<T>) => void): () => void {
      listeners.add(listener);
      listener(state);
      return () => listeners.delete(listener);
    },
    /**
     * Select a station. While on, it switches to it, after `settleMs`: turning the dial past
     * stations shouldn't connect to each. While off, it stays off.
     */
    tune(station: T | undefined, settleMs = 0) {
      const same = station?.streamUrl === state.station?.streamUrl;
      const on = isOn(state.status);
      set({ station, plain: plainOnly.has(station?.streamUrl ?? "") });
      if (!same) pressForPlain = false;
      if (!station) stop();
      else if (same) return;
      else if (on) start(settleMs);
      else set({ status: "off", error: undefined });
    },
    play() {
      if (!state.station || isOn(state.status)) return;
      // iOS wants a press for each element. Loading nothing on it during this one counts, so
      // it may play later, once a station turns out to refuse CORS.
      if (!plainAudio.src) plainAudio.load();
      start();
    },
    stop,
    /** Skip the wait before the next attempt, e.g. when the connection is back. */
    retryNow() {
      if (state.status === "retrying") connect();
    },
    setVolume(v: number) {
      for (const el of [options.audio, plainAudio]) el.volume = Math.min(1, Math.max(0, v));
    },
  };
}
