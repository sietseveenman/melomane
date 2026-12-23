import { describe, expect, it } from "vite-plus/test";
import {
  downloadedSongs,
  estimateBytes,
  type Pin,
  pinProgress,
  reconcile,
  requiredSongs,
} from "./pins";

const song = (id: string, extra = {}) => ({ id, title: id, ...extra });
const pin = (kind: Pin["kind"], id: string, songs: string[]): Pin => ({
  kind,
  id,
  name: id,
  songs: songs.map((s) => song(s)),
  at: 0,
});

describe("pins", () => {
  it("require the union of their songs", () => {
    const required = requiredSongs([
      pin("album", "a", ["1", "2"]),
      pin("playlist", "p", ["2", "3"]),
    ]);
    expect([...required.keys()]).toEqual(["1", "2", "3"]);
  });

  it("download what's missing and remove what no pin references", () => {
    const pins = [pin("album", "a", ["1", "2"])];
    const { download, remove } = reconcile(pins, new Set(["2", "9"]));
    expect(download.map((s) => s.id)).toEqual(["1"]);
    expect(remove).toEqual(["9"]);
  });

  it("keep a song shared with another pin when one pin goes", () => {
    const stored = new Set(["1", "2", "3"]);
    const { remove } = reconcile([pin("playlist", "p", ["2", "3"])], stored);
    expect(remove).toEqual(["1"]);
  });

  it("list the stored songs once each, latest pin first, in the pin's order", () => {
    const pins = [
      { ...pin("album", "a", ["1", "2"]), at: 1 },
      { ...pin("playlist", "p", ["4", "2", "3"]), at: 2 },
    ];
    const songs = downloadedSongs(pins, new Set(["1", "2", "4"]));
    expect(songs.map((s) => s.id)).toEqual(["4", "2", "1"]);
  });

  it("count a pin's stored songs once each", () => {
    expect(pinProgress(pin("playlist", "p", ["1", "2", "1"]), new Set(["1"]))).toEqual({
      done: 1,
      total: 2,
    });
  });
});

describe("estimateBytes", () => {
  const flac = song("f", { suffix: "flac", bitRate: 1000, duration: 200, size: 25_000_000 });
  it("uses the file size for originals", () => {
    expect(estimateBytes(flac, "original")).toBe(25_000_000);
  });
  it("uses the target bitrate when transcoding", () => {
    expect(estimateBytes(flac, "opus-128")).toBe(3_200_000);
  });
  it("is 0 when nothing is known", () => {
    expect(estimateBytes(song("x"), "original")).toBe(0);
  });
});
