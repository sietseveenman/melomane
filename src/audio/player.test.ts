import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  type AudioLike,
  createPlayer,
  HANDOFF_LEAD,
  MIN_RATE,
  PRELOAD_LEAD,
  type Player,
  SPIN_DOWNS,
  SPIN_UPS,
} from "./player";

// Tests use random() = 0, which picks the first ramp of each set.
const SPIN_UP_MS = SPIN_UPS[0]!.ms;
const SPIN_DOWN_MS = SPIN_DOWNS[0]!.ms;

/** Minimal stand-in for HTMLAudioElement that mimics the events the player relies on. */
class FakeAudio extends EventTarget implements AudioLike {
  src = "";
  currentTime = 0;
  duration = NaN;
  paused = true;
  volume = 1;
  playbackRate = 1;
  preload = "";
  /** Set to make the next play() reject, like a blocked autoplay. */
  rejectPlay?: DOMException;

  play() {
    if (this.rejectPlay) {
      const e = this.rejectPlay;
      this.rejectPlay = undefined;
      return Promise.reject(e);
    }
    this.paused = false;
    return Promise.resolve();
  }
  pause() {
    if (this.paused) return;
    this.paused = true;
    this.fire("pause");
  }
  load() {}
  removeAttribute(name: string) {
    if (name === "src") this.src = "";
  }

  fire(type: string) {
    this.dispatchEvent(new Event(type));
  }
  /** Simulate the track finishing on its own. */
  end() {
    this.currentTime = this.duration;
    this.paused = true;
    this.fire("pause");
    this.fire("ended");
  }
  setDuration(seconds: number) {
    this.duration = seconds;
    this.fire("durationchange");
  }
  setTime(seconds: number) {
    this.currentTime = seconds;
    this.fire("timeupdate");
  }
}

class FakeMediaSession {
  metadata: { title: string } | null = null;
  playbackState = "none";
  handlers = new Map<string, (d: object) => void>();
  setActionHandler(action: string, handler: (d: object) => void) {
    this.handlers.set(action, handler);
  }
  setPositionState = vi.fn();
}

vi.stubGlobal(
  "MediaMetadata",
  class {
    constructor(init: object) {
      Object.assign(this, init);
    }
  },
);

const album = ["a", "b", "c"];
let audio: FakeAudio;
let session: FakeMediaSession;
let player: Player<string>;

beforeEach(() => {
  audio = new FakeAudio();
  session = new FakeMediaSession();
  player = createPlayer<string>({
    audio,
    src: (t) => `/stream/${t}`,
    info: (t) => ({ title: t.toUpperCase(), duration: 100 }),
    mediaSession: session as unknown as MediaSession,
    random: () => 0,
  });
});

const flush = () => new Promise((r) => setTimeout(r));

describe("playback", () => {
  it("playFrom loads and plays the chosen track", () => {
    player.playFrom(album, 1);
    expect(audio.src).toBe("/stream/b");
    expect(audio.paused).toBe(false);
    expect(player.state.playing).toBe(true);
    expect(player.state.duration).toBe(100);
  });

  it("toggle pauses and resumes", () => {
    player.playFrom(album);
    player.toggle();
    expect(audio.paused).toBe(true);
    expect(player.state.playing).toBe(false);
    player.toggle();
    expect(audio.paused).toBe(false);
  });

  it("does nothing on play with an empty queue", () => {
    player.play();
    expect(player.state.playing).toBe(false);
  });

  it("advances when a track ends, and stops at the end of the queue", () => {
    player.playFrom(album, 1);
    audio.setDuration(100);
    audio.end();
    expect(audio.src).toBe("/stream/c");
    expect(player.state.playing).toBe(true);

    audio.setDuration(100);
    audio.end();
    expect(player.state.playing).toBe(false);
    expect(audio.src).toBe("/stream/c");
    expect(audio.currentTime).toBe(0);
  });

  it("repeat one replays the same track", () => {
    player.playFrom(album);
    player.setRepeat("one");
    audio.setDuration(100);
    audio.end();
    expect(audio.src).toBe("/stream/a");
    expect(audio.currentTime).toBe(0);
    expect(player.state.playing).toBe(true);
  });

  it("an external pause (e.g. headphones unplugged) clears the playing state", () => {
    player.playFrom(album);
    audio.setDuration(100);
    audio.setTime(20);
    audio.paused = true;
    audio.fire("pause");
    expect(player.state.playing).toBe(false);
  });

  it("blocked autoplay resets the playing state", async () => {
    audio.rejectPlay = new DOMException("blocked", "NotAllowedError");
    player.playFrom(album);
    await flush();
    expect(player.state.playing).toBe(false);
  });

  it("an aborted play() is not treated as a failure", async () => {
    audio.rejectPlay = new DOMException("aborted", "AbortError");
    player.playFrom(album);
    await flush();
    expect(player.state.playing).toBe(true);
  });

  it("reports load errors and stops", () => {
    player.playFrom(album);
    audio.fire("error");
    expect(player.state.error).toBeDefined();
    expect(player.state.playing).toBe(false);
  });

  it("tracks buffering while playing", () => {
    player.playFrom(album);
    audio.fire("waiting");
    expect(player.state.buffering).toBe(true);
    audio.fire("playing");
    expect(player.state.buffering).toBe(false);
  });
});

describe("next / previous", () => {
  it("next keeps the paused state", () => {
    player.playFrom(album);
    player.pause();
    player.next();
    expect(audio.src).toBe("/stream/b");
    expect(audio.paused).toBe(true);
  });

  it("next at the end with repeat off does nothing", () => {
    player.playFrom(album, 2);
    player.next();
    expect(audio.src).toBe("/stream/c");
  });

  it("previous goes back near the start of a track", () => {
    player.playFrom(album, 1);
    audio.setTime(2);
    player.previous();
    expect(audio.src).toBe("/stream/a");
  });

  it("previous restarts the track further in", () => {
    player.playFrom(album, 1);
    audio.setDuration(100);
    audio.setTime(30);
    player.previous();
    expect(audio.src).toBe("/stream/b");
    expect(audio.currentTime).toBe(0);
  });

  it("previous on the first track restarts it", () => {
    player.playFrom(album);
    audio.setTime(1);
    player.previous();
    expect(audio.src).toBe("/stream/a");
    expect(audio.currentTime).toBe(0);
  });
});

describe("queue edits", () => {
  it("doesn't reload the current track when the queue changes around it", () => {
    player.playFrom(album);
    audio.setTime(42);
    player.addToQueue(["x"]);
    player.playNext(["y"]);
    player.move(3, 1);
    player.setShuffle(true);
    player.setRepeat("all");
    expect(audio.src).toBe("/stream/a");
    expect(audio.currentTime).toBe(42);
  });

  it("removing the current track loads the next one", () => {
    player.playFrom(album);
    player.remove(0);
    expect(audio.src).toBe("/stream/b");
    expect(player.state.playing).toBe(true);
  });

  it("removing the last track empties the player", () => {
    player.playFrom(["a"]);
    player.remove(0);
    expect(audio.src).toBe("");
    expect(player.state.playing).toBe(false);
  });

  it("jumpTo plays the chosen track", () => {
    player.playFrom(album);
    player.pause();
    player.jumpTo(2);
    expect(audio.src).toBe("/stream/c");
    expect(player.state.playing).toBe(true);
  });

  it("restore loads paused at a position", () => {
    player.playFrom(album);
    player.restore(["x", "y"], 1, 30);
    expect(audio.src).toBe("/stream/y");
    expect(audio.paused).toBe(true);
    expect(player.state.playing).toBe(false);
    expect(audio.currentTime).toBe(30);
  });

  it("cycleRepeat goes off → all → one → off", () => {
    const seen = [player.state.queue.repeat];
    for (let i = 0; i < 3; i++) {
      player.cycleRepeat();
      seen.push(player.state.queue.repeat);
    }
    expect(seen).toEqual(["off", "all", "one", "off"]);
  });
});

describe("media session", () => {
  it("shows the current track and playback state", () => {
    player.playFrom(album, 1);
    expect(session.metadata?.title).toBe("B");
    expect(session.playbackState).toBe("playing");
    player.pause();
    expect(session.playbackState).toBe("paused");
  });

  it("handles lock-screen actions", () => {
    player.playFrom(album);
    session.handlers.get("nexttrack")!({});
    expect(audio.src).toBe("/stream/b");
    session.handlers.get("pause")!({});
    expect(audio.paused).toBe(true);
    session.handlers.get("seekto")!({ seekTime: 12 });
    expect(audio.currentTime).toBe(12);
  });

  it("reports position state", () => {
    player.playFrom(album);
    audio.setDuration(100);
    audio.setTime(10);
    expect(session.setPositionState).toHaveBeenLastCalledWith({
      duration: 100,
      position: 10,
      playbackRate: 1,
    });
  });
});

describe("subscribe", () => {
  it("emits the current state immediately and on changes", () => {
    const seen: boolean[] = [];
    const off = player.subscribe((s) => seen.push(s.playing));
    player.playFrom(album);
    off();
    player.pause();
    expect(seen[0]).toBe(false);
    expect(seen.at(-1)).toBe(true);
  });
});

describe("turntable", () => {
  let spin: boolean;
  beforeEach(() => {
    vi.useFakeTimers();
    spin = true;
    player = createPlayer<string>({
      audio,
      src: (t) => `/stream/${t}`,
      info: (t) => ({ title: t }),
      random: () => 0,
      turntable: () => spin,
    });
    player.playFrom(album); // starts at full speed: not a play press
  });
  afterEach(() => vi.useRealTimers());

  it("does not ramp when a track starts on its own", () => {
    expect(audio.playbackRate).toBe(1);
  });

  it("spins down on pause, and pauses the audio once stopped", () => {
    player.pause();
    expect(player.state.playing).toBe(false);
    expect(audio.paused).toBe(false);
    vi.advanceTimersByTime(SPIN_DOWN_MS / 2);
    expect(audio.playbackRate).toBeLessThan(1);
    expect(audio.playbackRate).toBeGreaterThan(MIN_RATE);
    vi.advanceTimersByTime(SPIN_DOWN_MS);
    expect(audio.paused).toBe(true);
    expect(audio.playbackRate).toBe(1);
  });

  it("spins up on play", () => {
    player.pause();
    vi.advanceTimersByTime(SPIN_DOWN_MS + 50);
    player.play();
    expect(audio.paused).toBe(false);
    expect(audio.playbackRate).toBe(MIN_RATE);
    vi.advanceTimersByTime(SPIN_UP_MS / 2);
    expect(audio.playbackRate).toBeGreaterThan(MIN_RATE);
    expect(audio.playbackRate).toBeLessThan(1);
    vi.advanceTimersByTime(SPIN_UP_MS);
    expect(audio.playbackRate).toBe(1);
  });

  it("play during a spin-down spins back up without pausing", () => {
    player.pause();
    vi.advanceTimersByTime(SPIN_DOWN_MS / 2);
    player.toggle();
    expect(player.state.playing).toBe(true);
    vi.advanceTimersByTime(SPIN_DOWN_MS + SPIN_UP_MS);
    expect(audio.paused).toBe(false);
    expect(audio.playbackRate).toBe(1);
  });

  it("changing track during a spin-down stops at once", () => {
    player.pause();
    player.next();
    expect(audio.paused).toBe(true);
    expect(audio.playbackRate).toBe(1);
  });

  it("reports the record speed through each ramp", () => {
    const speeds: number[] = [];
    player.onSpeed((v) => speeds.push(v));
    expect(speeds).toEqual([1]);
    player.pause();
    vi.advanceTimersByTime(SPIN_DOWN_MS + 50);
    expect(speeds.at(-1)).toBe(0);
    expect(speeds.at(-2)).toBe(MIN_RATE);
    expect(speeds.some((v) => v > MIN_RATE && v < 1)).toBe(true);
    // Never drops to 0 mid spin-down.
    expect(speeds.slice(1, -1).every((v) => v >= MIN_RATE)).toBe(true);
    player.play();
    expect(speeds.at(-1)).toBe(MIN_RATE);
    vi.advanceTimersByTime(SPIN_UP_MS + 50);
    expect(speeds.at(-1)).toBe(1);
  });

  it("picks a ramp at random for each press", () => {
    const longest = SPIN_DOWNS.reduce((a, b) => (b.ms > a.ms ? b : a));
    player = createPlayer<string>({
      audio,
      src: (t) => `/stream/${t}`,
      info: (t) => ({ title: t }),
      random: () => SPIN_DOWNS.indexOf(longest) / SPIN_DOWNS.length,
      turntable: () => true,
    });
    player.playFrom(album);
    player.pause();
    vi.advanceTimersByTime(longest.ms - 60);
    expect(audio.paused).toBe(false);
    vi.advanceTimersByTime(100);
    expect(audio.paused).toBe(true);
  });

  it("is instant when turned off", () => {
    spin = false;
    const speeds: number[] = [];
    player.onSpeed((v) => speeds.push(v));
    player.pause();
    expect(audio.paused).toBe(true);
    player.play();
    expect(audio.playbackRate).toBe(1);
    expect(speeds).toEqual([1, 0, 1]);
  });
});

describe("async src", () => {
  let resolve: Record<string, (url: string) => void>;
  beforeEach(() => {
    resolve = {};
    player = createPlayer<string>({
      audio,
      src: (t) => new Promise<string>((r) => (resolve[t] = r)),
      info: (t) => ({ title: t }),
      random: () => 0,
    });
  });

  it("starts playing once the src resolves", async () => {
    player.playFrom(album);
    expect(player.state.playing).toBe(true);
    expect(audio.paused).toBe(true);
    resolve.a!("blob:a");
    await flush();
    expect(audio.src).toBe("blob:a");
    expect(audio.paused).toBe(false);
  });

  it("ignores a src that resolves after another track was loaded", async () => {
    player.playFrom(album);
    player.next();
    resolve.b!("blob:b");
    resolve.a!("blob:a");
    await flush();
    expect(audio.src).toBe("blob:b");
  });

  it("stays paused when paused before the src resolves", async () => {
    player.playFrom(album);
    player.pause();
    resolve.a!("blob:a");
    await flush();
    expect(audio.src).toBe("blob:a");
    expect(audio.paused).toBe(true);
  });

  it("reports a src that fails", async () => {
    player = createPlayer<string>({
      audio,
      src: () => Promise.reject(new Error("gone")),
      info: (t) => ({ title: t }),
    });
    player.playFrom(album);
    await flush();
    expect(player.state.playing).toBe(false);
    expect(player.state.error).toBeDefined();
  });
});

describe("volume and gain", () => {
  const gains: Record<string, number> = { a: 0.5, b: 1, c: 2 };
  beforeEach(() => {
    player = createPlayer<string>({
      audio,
      src: (t) => `/stream/${t}`,
      info: (t) => ({ title: t }),
      gain: (t) => gains[t] ?? 1,
    });
  });

  it("plays each track at the user's volume times its gain; gains above 1 don't boost", () => {
    player.setVolume(0.8);
    player.playFrom(album);
    expect(audio.volume).toBeCloseTo(0.4);
    expect(player.state.volume).toBe(0.8);
    player.next();
    expect(audio.volume).toBeCloseTo(0.8);
    player.next();
    expect(audio.volume).toBeCloseTo(0.8);
  });

  it("re-reads the gain on refreshGain", () => {
    player.playFrom(album);
    gains.a = 0.25;
    player.refreshGain();
    expect(audio.volume).toBeCloseTo(0.25);
  });
});

describe("preloading the next track", () => {
  let standby: FakeAudio;
  let release: ReturnType<typeof vi.fn<(url: string) => void>>;
  const create = (overrides: Partial<Parameters<typeof createPlayer<string>>[0]> = {}) =>
    createPlayer<string>({
      audio,
      standby,
      src: (t) => `/stream/${t}`,
      release,
      info: (t) => ({ title: t.toUpperCase(), duration: 100 }),
      mediaSession: session as unknown as MediaSession,
      random: () => 0,
      ...overrides,
    });
  beforeEach(() => {
    standby = new FakeAudio();
    release = vi.fn<(url: string) => void>();
    player = create();
  });

  /** Play the current track to within the preload lead of its end. */
  function nearEnd(el = player.element as FakeAudio) {
    el.setDuration(100);
    el.setTime(100 - PRELOAD_LEAD + 1);
  }

  it("loads the next track into the standby element near the end", () => {
    player.playFrom(album);
    audio.setDuration(100);
    audio.setTime(100 - PRELOAD_LEAD - 1);
    expect(standby.src).toBe("");
    audio.setTime(100 - PRELOAD_LEAD + 1);
    expect(standby.src).toBe("/stream/b");
    expect(standby.paused).toBe(true);
    expect(player.element).toBe(audio);
  });

  it("swaps elements when the track ends and plays the next one at once", () => {
    player.playFrom(album);
    nearEnd();
    standby.setDuration(200); // the standby's own events don't reach the state
    expect(player.state.duration).toBe(100);
    audio.end();
    expect(player.element).toBe(standby);
    expect(standby.paused).toBe(false);
    expect(standby.src).toBe("/stream/b");
    expect(audio.src).toBe("");
    expect(player.state.playing).toBe(true);
    expect(player.state.queue.index).toBe(1);
    expect(player.state.duration).toBe(200);
    expect(session.metadata?.title).toBe("B");
    expect(release).toHaveBeenCalledWith("/stream/a");
  });

  describe("handoff before the end", () => {
    const beforeEnd = (s: number, el = audio) => el.setTime(100 - s);

    it("starts the next track just before the current one ends, with no moment of silence", () => {
      player.playFrom(album);
      nearEnd();
      beforeEnd(HANDOFF_LEAD + 0.1);
      expect(player.element).toBe(audio);
      beforeEnd(HANDOFF_LEAD - 0.1);
      expect(player.element).toBe(standby);
      expect(standby.paused).toBe(false);
      expect(audio.paused).toBe(false); // the old tail plays out under the new start
      expect(audio.src).toBe("/stream/a");
      expect(player.state.queue.index).toBe(1);
      expect(player.state.playing).toBe(true);
      expect(player.state.position).toBe(0);
      expect(session.metadata?.title).toBe("B");
    });

    it("ignores the old element's tail, then clears it when it ends", () => {
      player.playFrom(album);
      nearEnd();
      beforeEnd(0.3);
      audio.setTime(99.9);
      expect(player.state.position).toBe(0);
      expect(player.state.duration).toBe(100); // the catalog duration of b
      audio.end();
      expect(audio.src).toBe("");
      expect(release).toHaveBeenCalledWith("/stream/a");
      expect(player.state.queue.index).toBe(1);
      expect(player.state.playing).toBe(true);
      expect(player.element).toBe(standby);
    });

    it("keeps handing off from one element to the other", () => {
      player.playFrom(album);
      nearEnd();
      beforeEnd(0.3);
      audio.end();
      nearEnd(standby);
      expect(audio.src).toBe("/stream/c");
      beforeEnd(0.3, standby);
      expect(player.element).toBe(audio);
      expect(audio.paused).toBe(false);
      expect(player.state.queue.index).toBe(2);
    });

    it("doesn't hand off while paused", () => {
      player.playFrom(album);
      nearEnd();
      player.pause();
      beforeEnd(0.3);
      expect(player.element).toBe(audio);
      expect(player.state.queue.index).toBe(0);
    });

    it("doesn't hand off to a preload that failed, or for repeat one", () => {
      player.playFrom(album);
      nearEnd();
      standby.fire("error");
      beforeEnd(0.3);
      expect(player.element).toBe(audio);

      player.playFrom(album);
      player.setRepeat("one");
      nearEnd();
      beforeEnd(0.3);
      expect(player.element).toBe(audio);
      expect(player.state.queue.index).toBe(0);
    });

    it("doesn't hand off to a preload the queue no longer plays next", () => {
      player.playFrom(album);
      nearEnd();
      player.clearUpcoming();
      expect(standby.src).toBe("/stream/b"); // dropped at the next check
      beforeEnd(0.3);
      expect(player.element).toBe(audio);
      expect(standby.src).toBe("");
    });
  });

  it("follows the new element after a swap and ignores the old one", () => {
    player.playFrom(album);
    nearEnd();
    audio.end();
    audio.setTime(77);
    expect(player.state.position).toBe(0);
    standby.setTime(12);
    expect(player.state.position).toBe(12);
    // And the old element preloads the track after that.
    nearEnd(standby);
    expect(audio.src).toBe("/stream/c");
    standby.end();
    expect(player.element).toBe(audio);
    expect(player.state.queue.index).toBe(2);
  });

  it("skipping to the preloaded track swaps too, keeping the paused state", () => {
    player.playFrom(album);
    nearEnd();
    player.pause();
    player.next();
    expect(player.element).toBe(standby);
    expect(standby.src).toBe("/stream/b");
    expect(standby.paused).toBe(true);
    expect(audio.src).toBe("");
  });

  it("drops the preload when another track is chosen", () => {
    player.playFrom(album);
    nearEnd();
    player.jumpTo(2);
    expect(player.element).toBe(audio);
    expect(audio.src).toBe("/stream/c");
    expect(standby.src).toBe("");
  });

  it("preloads again when the queue changes what's next", () => {
    player.playFrom(album);
    nearEnd();
    expect(standby.src).toBe("/stream/b");
    player.playNext(["x"]);
    audio.setTime(90);
    expect(standby.src).toBe("/stream/x");
    audio.end();
    expect(player.element).toBe(standby);
    expect(player.state.queue.items[player.state.queue.index]!.track).toBe("x");
  });

  it("doesn't preload for repeat one or at the end of the queue", () => {
    player.playFrom(album);
    player.setRepeat("one");
    nearEnd();
    expect(standby.src).toBe("");
    audio.end();
    expect(player.element).toBe(audio);
    expect(audio.src).toBe("/stream/a");

    player.setRepeat("off");
    player.jumpTo(2);
    nearEnd();
    expect(standby.src).toBe("");
    audio.end();
    expect(player.state.playing).toBe(false);
  });

  it("a failed preload falls back to loading the usual way", () => {
    player.playFrom(album);
    nearEnd();
    standby.fire("error");
    expect(player.state.error).toBeUndefined();
    expect(player.state.playing).toBe(true);
    audio.end();
    expect(player.element).toBe(audio);
    expect(audio.src).toBe("/stream/b");
    expect(audio.paused).toBe(false);
  });

  it("plays the reshuffled order it preloaded at the wrap-around", () => {
    let n = 0;
    player = create({ random: () => (n++ % 7) / 7 });
    player.setRepeat("all");
    player.setShuffle(true);
    player.playFrom(["a", "b", "c", "d", "e"]);
    for (let i = 0; i < 4; i++) {
      nearEnd();
      (player.element as FakeAudio).end();
    }
    nearEnd();
    const preloaded = (player.element === audio ? standby : audio).src;
    (player.element as FakeAudio).end();
    expect(player.state.queue.index).toBe(0);
    expect(player.element.src).toBe(preloaded);
    expect(preloaded).toBe(`/stream/${player.state.queue.items[0]!.track}`);
  });

  it("applies the next track's gain to the element it swaps to", () => {
    const gains: Record<string, number> = { a: 1, b: 0.5 };
    player = create({ gain: (t) => gains[t] ?? 1 });
    player.setVolume(0.8);
    player.playFrom(album);
    nearEnd();
    audio.end();
    expect(standby.volume).toBeCloseTo(0.4);
  });

  it("falls back to the element that played when the standby may not start (iOS)", async () => {
    player.playFrom(album);
    await flush(); // the first element has played
    nearEnd();
    standby.rejectPlay = new DOMException("needs a gesture", "NotAllowedError");
    audio.end();
    await flush();
    expect(player.element).toBe(audio);
    expect(audio.src).toBe("/stream/b");
    expect(audio.paused).toBe(false);
    expect(standby.src).toBe("");
    expect(player.state.playing).toBe(true);
    expect(player.state.queue.index).toBe(1);
    // No more preloading from then on.
    nearEnd();
    expect(standby.src).toBe("");
    audio.end();
    expect(audio.src).toBe("/stream/c");
  });

  it("a refused first play still stops, with a standby element", async () => {
    audio.rejectPlay = new DOMException("blocked", "NotAllowedError");
    player.playFrom(album);
    await flush();
    expect(player.state.playing).toBe(false);
  });

  describe("with an async src", () => {
    let resolve: Record<string, (url: string) => void>;
    beforeEach(() => {
      resolve = {};
      player = create({ src: (t) => new Promise<string>((r) => (resolve[t] = r)) });
      player.playFrom(album);
      resolve.a!("blob:a");
    });

    it("swaps once the preloaded src has resolved", async () => {
      await flush();
      nearEnd();
      resolve.b!("blob:b");
      await flush();
      expect(standby.src).toBe("blob:b");
      audio.end();
      expect(player.element).toBe(standby);
      expect(standby.paused).toBe(false);
      expect(release).toHaveBeenCalledWith("blob:a");
    });

    it("loads the usual way when the preload hasn't resolved by the end", async () => {
      await flush();
      nearEnd();
      const preload = resolve.b!;
      audio.end();
      expect(player.element).toBe(audio);
      preload("blob:early");
      resolve.b!("blob:b");
      await flush();
      expect(audio.src).toBe("blob:b");
      expect(audio.paused).toBe(false);
      expect(standby.src).toBe("");
      expect(release).toHaveBeenCalledWith("blob:early");
    });

    it("releases a preloaded src that resolves after it was dropped", async () => {
      await flush();
      nearEnd();
      player.jumpTo(2);
      resolve.b!("blob:b");
      await flush();
      expect(standby.src).toBe("");
      expect(release).toHaveBeenCalledWith("blob:b");
    });
  });
});
