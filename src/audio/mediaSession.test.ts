import { describe, expect, it, vi } from "vite-plus/test";
import { type MediaSessionPart, shareMediaSession } from "./mediaSession";

function setup() {
  const handlers = new Map<string, MediaSessionActionHandler | null>();
  const real = {
    metadata: null,
    playbackState: "none",
    setActionHandler: (a: string, h: MediaSessionActionHandler | null) => handlers.set(a, h),
    setPositionState: vi.fn(),
  } as unknown as MediaSessionPart;
  const shared = shareMediaSession(real);
  return { real, handlers, music: shared.part(), radio: shared.part() };
}
const meta = (title: string) => ({ title }) as MediaMetadata;

describe("shareMediaSession", () => {
  it("passes on only the active part, the first one at the start", () => {
    const { real, music, radio } = setup();
    music.session.metadata = meta("song");
    radio.session.metadata = meta("station");
    radio.session.playbackState = "playing";
    expect(real.metadata).toEqual({ title: "song" });
    expect(real.playbackState).toBe("none");
  });

  it("puts a part's own state and handlers in place, and clears the other's", () => {
    const { real, handlers, music, radio } = setup();
    const play = vi.fn();
    const next = vi.fn();
    const tune = vi.fn();
    music.session.setActionHandler("play", play);
    music.session.setActionHandler("nexttrack", next);
    music.session.setPositionState({ duration: 10, position: 1 });
    radio.session.setActionHandler("play", tune);
    radio.session.metadata = meta("station");
    radio.session.playbackState = "playing";
    expect(handlers.get("play")).toBe(play);

    radio.activate();
    expect(real.metadata).toEqual({ title: "station" });
    expect(real.playbackState).toBe("playing");
    expect(handlers.get("play")).toBe(tune);
    expect(handlers.get("nexttrack")).toBeNull();
    expect(real.setPositionState).toHaveBeenLastCalledWith(undefined);

    // Changed while the radio had it: there when the music comes back.
    music.session.metadata = meta("next song");
    music.activate();
    expect(real.metadata).toEqual({ title: "next song" });
    expect(handlers.get("nexttrack")).toBe(next);
    expect(real.setPositionState).toHaveBeenLastCalledWith({ duration: 10, position: 1 });
  });
});
