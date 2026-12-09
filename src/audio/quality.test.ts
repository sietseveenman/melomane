import { describe, expect, it } from "vite-plus/test";
import { describePlayback, describeSource, requestParams, transcodes } from "./quality";

const flac = { suffix: "flac", bitRate: 900, bitDepth: 16, samplingRate: 44100 };
const hires = { suffix: "flac", bitRate: 3000, bitDepth: 24, samplingRate: 96000 };
const mp3 = { suffix: "mp3", bitRate: 320 };
const smallOpus = { suffix: "opus", bitRate: 96 };

describe("requestParams", () => {
  it("asks for the original file, or Opus at a bitrate", () => {
    expect(requestParams("original")).toEqual({ format: "raw" });
    expect(requestParams("opus-128")).toEqual({ format: "opus", maxBitRate: 128 });
  });
});

describe("describeSource", () => {
  it("shows bit depth and sample rate for lossless files", () => {
    expect(describeSource(flac)).toBe("FLAC 16/44.1");
    expect(describeSource(hires)).toBe("FLAC 24/96");
  });
  it("shows the bitrate for lossy files", () => {
    expect(describeSource(mp3)).toBe("MP3 320");
  });
  it("shows what is known", () => {
    expect(describeSource({ suffix: "flac" })).toBe("FLAC");
    expect(describeSource({})).toBe("");
  });
});

describe("transcodes", () => {
  it("never for the original", () => {
    expect(transcodes(flac, "original")).toBe(false);
  });
  it("when the format differs", () => {
    expect(transcodes(mp3, "opus-192")).toBe(true);
  });
  it("only above the bitrate limit for the same format", () => {
    expect(transcodes(smallOpus, "opus-128")).toBe(false);
    expect(transcodes(smallOpus, "opus-96")).toBe(false);
    expect(transcodes({ suffix: "opus", bitRate: 160 }, "opus-128")).toBe(true);
  });
});

describe("describePlayback", () => {
  it("shows the source when it plays as is", () => {
    expect(describePlayback(hires, "original")).toBe("FLAC 24/96");
    expect(describePlayback(smallOpus, "opus-128")).toBe("OPUS 96");
  });
  it("shows source and target when transcoded", () => {
    expect(describePlayback(flac, "opus-128")).toBe("FLAC 16/44.1 → Opus 128");
    expect(describePlayback({}, "opus-96")).toBe("Opus 96");
  });
});
