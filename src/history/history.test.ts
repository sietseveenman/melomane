import { describe, expect, it } from "vite-plus/test";
import {
  addPlay,
  contextFor,
  counts,
  MAX_PLAYS,
  parseHistory,
  type Play,
  recentAlbumIds,
  recentSongs,
} from "./history";

const song = {
  id: "s1",
  title: "Song",
  album: "Album A",
  albumId: "a1",
  artist: "X",
  coverArt: "c1",
};

describe("counts", () => {
  it("counts after 30 seconds", () => {
    expect(counts(29, 200)).toBe(false);
    expect(counts(30, 200)).toBe(true);
  });
  it("counts after half of a short track", () => {
    expect(counts(19, 40)).toBe(false);
    expect(counts(20, 40)).toBe(true);
  });
  it("uses 30 seconds when the duration is unknown", () => {
    expect(counts(29, 0)).toBe(false);
    expect(counts(30, 0)).toBe(true);
  });
});

describe("contextFor", () => {
  it("remembers the album played from", () => {
    expect(contextFor(song, { kind: "album", id: "a1", name: "Album A" })).toEqual({
      kind: "album",
      id: "a1",
      name: "Album A",
      coverArt: "c1",
      artist: "X",
    });
  });
  it("remembers the playlist played from", () => {
    expect(contextFor(song, { kind: "playlist", id: "p1", name: "Mix" })).toMatchObject({
      kind: "playlist",
      id: "p1",
      name: "Mix",
    });
  });
  it("uses the song's album for a song from another album, or other sources", () => {
    const own = { kind: "album", id: "a1", name: "Album A" };
    expect(contextFor(song, { kind: "album", id: "a2", name: "Other" })).toMatchObject(own);
    expect(contextFor(song, { kind: "search", name: "q" })).toMatchObject(own);
    expect(contextFor(song)).toMatchObject(own);
  });
  it("has no context without an album or playlist", () => {
    expect(contextFor({ id: "s" })).toBeUndefined();
  });
});

const play = (songId: string, context?: Play["context"], albumId?: string): Play => ({
  songId,
  albumId,
  context,
  at: 0,
});
const album = (id: string) => ({ kind: "album" as const, id, name: id });

describe("history", () => {
  it("keeps the newest plays first, up to the limit", () => {
    let h: readonly Play[] = [];
    for (let i = 0; i < MAX_PLAYS + 5; i++) h = addPlay(h, play(`s${i}`));
    expect(h).toHaveLength(MAX_PLAYS);
    expect(h[0]!.songId).toBe(`s${MAX_PLAYS + 4}`);
  });

  it("lists each song once, most recent first, skipping plays without a context", () => {
    const h = [play("1", album("b")), play("2", album("a")), play("1", album("a")), play("3")];
    expect(recentSongs(h).map((p) => [p.songId, p.context.id])).toEqual([
      ["1", "b"],
      ["2", "a"],
    ]);
    expect(recentSongs(h, 1).map((p) => p.songId)).toEqual(["1"]);
  });

  it("collects the albums of the most recent plays", () => {
    const h = [play("1", undefined, "a"), play("2", undefined, "b"), play("3", undefined, "c")];
    expect(recentAlbumIds(h, 2)).toEqual(new Set(["a", "b"]));
  });

  it("parses stored history defensively", () => {
    expect(parseHistory(null)).toEqual([]);
    expect(parseHistory("{nope")).toEqual([]);
    expect(parseHistory('{"a":1}')).toEqual([]);
    expect(parseHistory('[{"songId":"s","at":1},{"songId":3},null]')).toEqual([
      { songId: "s", at: 1 },
    ]);
  });
});
