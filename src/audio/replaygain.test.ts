import { describe, expect, it } from "vite-plus/test";
import { replayGain } from "./replaygain";

describe("replayGain", () => {
  const rg = { trackGain: -6, albumGain: -8, trackPeak: 0.9, albumPeak: 0.95 };

  it("is 1 when off or without data", () => {
    expect(replayGain(rg, "off")).toBe(1);
    expect(replayGain(undefined, "track")).toBe(1);
    expect(replayGain({}, "album")).toBe(1);
  });
  it("uses the track or album gain, in dB", () => {
    expect(replayGain(rg, "track")).toBeCloseTo(0.501);
    expect(replayGain(rg, "album")).toBeCloseTo(0.398);
  });
  it("falls back to the track gain when the album's is missing", () => {
    expect(replayGain({ trackGain: -6 }, "album")).toBeCloseTo(0.501);
  });
  it("adds the base gain and keeps the peak from clipping", () => {
    expect(replayGain({ trackGain: -6, baseGain: 6 }, "track")).toBeCloseTo(1);
    expect(replayGain({ trackGain: 6, trackPeak: 0.8 }, "track")).toBeCloseTo(1.25);
  });
});
