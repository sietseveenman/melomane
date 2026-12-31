import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  createRadio,
  type RadioAudio,
  RETRY_DELAYS,
  STALL_MS,
  STEADY_MS,
  whyNot,
  hostOf,
} from "./radio";

/** Stand-in for HTMLAudioElement; `connections` counts the streams it was told to play. */
class FakeAudio extends EventTarget implements RadioAudio {
  src = "";
  crossOrigin: string | null = null;
  paused = true;
  ended = false;
  volume = 1;
  connections: string[] = [];
  rejectPlay?: DOMException;

  play() {
    this.connections.push(this.src);
    if (this.rejectPlay) return Promise.reject(this.rejectPlay);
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
}

const A = { id: "a", name: "A", streamUrl: "https://a.example/live" };
const B = { id: "b", name: "B", streamUrl: "https://b.example/live" };
const C = { id: "c", name: "C", streamUrl: "https://c.example/live" };

function setup() {
  const audio = new FakeAudio();
  const radio = createRadio({ audio });
  return { audio, radio };
}
function live(station = A) {
  const s = setup();
  s.radio.tune(station);
  s.radio.play();
  s.audio.fire("playing");
  return s;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("playing", () => {
  it("only selects a station while off", () => {
    const { audio, radio } = setup();
    radio.tune(A);
    expect(radio.state).toMatchObject({ station: A, status: "off" });
    expect(audio.connections).toEqual([]);
  });

  it("connects, then is live", () => {
    const { audio, radio } = setup();
    radio.tune(A);
    radio.play();
    expect(radio.state.status).toBe("connecting");
    audio.fire("playing");
    expect(radio.state.status).toBe("live");
  });

  it("drops the connection when stopped, and connects again on play", () => {
    const { audio, radio } = live();
    radio.stop();
    expect(audio.src).toBe("");
    expect(radio.state.status).toBe("off");
    radio.play();
    expect(audio.connections).toEqual([A.streamUrl, A.streamUrl]);
  });

  it("stops when paused from outside", () => {
    const { audio, radio } = live();
    audio.pause();
    expect(radio.state.status).toBe("off");
    expect(audio.src).toBe("");
  });

  it("is off when the browser wants a gesture first", async () => {
    const { audio, radio } = setup();
    audio.rejectPlay = new DOMException("", "NotAllowedError");
    radio.tune(A);
    radio.play();
    await vi.advanceTimersByTimeAsync(0);
    expect(radio.state).toMatchObject({ status: "off", error: undefined });
  });
});

describe("tuning while on", () => {
  it("connects only to the station the dial settles on", () => {
    const { audio, radio } = live();
    radio.tune(B, 400);
    expect(audio.src).toBe("");
    vi.advanceTimersByTime(300);
    radio.tune(C, 400);
    vi.advanceTimersByTime(399);
    expect(audio.connections).toEqual([A.streamUrl]);
    vi.advanceTimersByTime(1);
    expect(audio.connections).toEqual([A.streamUrl, C.streamUrl]);
  });

  it("keeps playing when only the station's details changed", () => {
    const { audio, radio } = live();
    radio.tune({ ...A, name: "Renamed" });
    expect(radio.state).toMatchObject({ status: "live", station: { name: "Renamed" } });
    expect(audio.connections).toHaveLength(1);
  });

  it("stops when there's no station left", () => {
    const { audio, radio } = live();
    radio.tune(undefined);
    expect(radio.state).toMatchObject({ status: "off", station: undefined });
    expect(audio.src).toBe("");
  });
});

describe("CORS", () => {
  it("plays a station without CORS when it refuses, but tries again on the next start", () => {
    const { audio, radio } = setup();
    radio.tune(A);
    radio.play();
    expect(audio.crossOrigin).toBe("anonymous");
    audio.fire("error");
    expect(audio.crossOrigin).toBeNull();
    expect(radio.state.status).toBe("connecting");
    audio.fire("playing");
    expect(radio.state).toMatchObject({ status: "live", plain: true });

    radio.stop();
    radio.play();
    expect(audio.crossOrigin).toBe("anonymous");
    expect(radio.state.plain).toBe(true); // until it's known to be otherwise
    audio.fire("playing");
    expect(radio.state.plain).toBe(false);

    // Another station gets its own chance.
    radio.tune(B);
    expect(audio.crossOrigin).toBe("anonymous");
    expect(radio.state.plain).toBe(false);
  });

  it("doesn't take a station that's down for one without CORS", () => {
    const { audio, radio } = setup();
    radio.tune(A);
    radio.play();
    audio.fire("error");
    audio.fire("error");
    radio.play();
    expect(audio.crossOrigin).toBe("anonymous");
  });
});

describe("trouble", () => {
  it("gives up right away on a station that never played", () => {
    const { audio, radio } = setup();
    radio.tune(A);
    radio.play();
    audio.fire("error"); // in CORS mode
    audio.fire("error"); // plain
    expect(radio.state.status).toBe("error");
    expect(radio.state.error).toBeTruthy();
    vi.advanceTimersByTime(60_000);
    expect(audio.connections).toHaveLength(2);
  });

  it("gives up on a station that doesn't answer", () => {
    const { radio } = setup();
    radio.tune(A);
    radio.play();
    vi.advanceTimersByTime(STALL_MS);
    expect(radio.state.status).toBe("error");
  });

  it("retries a dropped stream after longer and longer waits, then gives up", () => {
    const { audio, radio } = live();
    audio.fire("error");
    for (const [i, wait] of RETRY_DELAYS.entries()) {
      expect(radio.state.status).toBe("retrying");
      vi.advanceTimersByTime(wait - 1);
      expect(audio.connections).toHaveLength(i + 1);
      vi.advanceTimersByTime(1);
      expect(audio.connections).toHaveLength(i + 2);
      audio.fire("error");
    }
    expect(radio.state.status).toBe("error");
  });

  it("starts the waits over once a stream has been steady", () => {
    const { audio, radio } = live();
    audio.fire("ended");
    vi.advanceTimersByTime(RETRY_DELAYS[0]);
    audio.fire("playing");
    vi.advanceTimersByTime(STEADY_MS);
    audio.fire("ended");
    vi.advanceTimersByTime(RETRY_DELAYS[0]);
    expect(audio.connections).toHaveLength(3);
    expect(radio.state.status).toBe("connecting");
  });

  it("counts long buffering as a drop, but not a short one", () => {
    const { audio, radio } = live();
    audio.fire("waiting");
    expect(radio.state.status).toBe("connecting");
    vi.advanceTimersByTime(STALL_MS - 1);
    audio.fire("playing");
    vi.advanceTimersByTime(STALL_MS);
    expect(radio.state.status).toBe("live");
    audio.fire("waiting");
    vi.advanceTimersByTime(STALL_MS);
    expect(radio.state.status).toBe("retrying");
  });

  it("retries at once when told the connection is back", () => {
    const { audio, radio } = live();
    audio.fire("error");
    radio.retryNow();
    expect(audio.connections).toHaveLength(2);
    vi.advanceTimersByTime(RETRY_DELAYS[0]);
    expect(audio.connections).toHaveLength(2);
  });

  it("doesn't retry after a stop", () => {
    const { audio, radio } = live();
    audio.fire("error");
    radio.stop();
    vi.advanceTimersByTime(60_000);
    expect(audio.connections).toHaveLength(1);
  });
});

describe("whyNot", () => {
  it("tells the addresses that can't work from a station that's down", () => {
    expect(whyNot("https://x.example/a.pls", true)).toMatch(/playlist file/);
    expect(whyNot("https://x.example/a.m3u?x=1", true)).toMatch(/playlist file/);
    expect(whyNot("https://x.example/a.m3u8", true)).toMatch(/kind of stream/);
    expect(whyNot("http://x.example/a", true)).toMatch(/https/);
    expect(whyNot("http://x.example/a", false)).toMatch(/reached/);
  });
});

describe("hostOf", () => {
  it("prefers the homepage, without www", () => {
    const streamUrl = "https://stream.example.com:8000/live";
    expect(hostOf({ streamUrl, homePageUrl: "https://www.station.example/listen" })).toBe(
      "station.example",
    );
    expect(hostOf({ streamUrl, homePageUrl: "" })).toBe("stream.example.com");
    expect(hostOf({ streamUrl: "not an address" })).toBe("not an address");
  });
});
