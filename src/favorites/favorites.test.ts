import { describe, expect, it } from "vite-plus/test";
import type { Album, Song } from "@/api";
import {
  applyChange,
  emptyFavorites,
  favoriteKeys,
  moveId,
  orderSongs,
  starKey,
  withChanges,
  type Favorites,
} from "./favorites";

const song = (id: string, starred?: string): Song => ({ id, title: `Song ${id}`, starred });
const album = (id: string): Album => ({
  id,
  name: `Album ${id}`,
  songCount: 1,
  duration: 1,
  created: "2024-01-01",
  starred: "2024-01-01T00:00:00Z",
});

const server: Favorites = { song: [song("a", "2024-01-02T00:00:00Z")], album: [album("x")] };

describe("favorites", () => {
  it("applies changes on top of the server's list", () => {
    const f = withChanges(server, [
      { kind: "song", item: song("b"), on: true, at: Date.UTC(2024, 5, 1) },
      { kind: "album", item: album("x"), on: false, at: 2 },
    ]);
    expect(f.song.map((s) => s.id)).toEqual(["b", "a"]);
    expect(f.song[0]!.starred).toBe("2024-06-01T00:00:00.000Z");
    expect(f.album).toEqual([]);
  });

  it("doesn't list an item twice when starred again", () => {
    const f = applyChange(server, { kind: "song", item: song("a"), on: true, at: 1 });
    expect(f.song.map((s) => s.id)).toEqual(["a"]);
  });

  it("knows what's a favorite, per kind", () => {
    const keys = favoriteKeys(server);
    expect(keys.has(starKey("song", "a"))).toBe(true);
    expect(keys.has(starKey("album", "a"))).toBe(false);
    expect(favoriteKeys(emptyFavorites()).size).toBe(0);
  });

  it("moves an id", () => {
    expect(moveId(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"]);
    expect(moveId(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
  });

  it("keeps the order through changes", () => {
    const f = applyChange(
      { ...server, order: ["a"] },
      { kind: "song", item: song("b"), on: true, at: 1 },
    );
    expect(f.order).toEqual(["a"]);
  });

  it("orders songs by the order list, unplaced ones first and newest first", () => {
    const songs = [
      song("a", "2024-01-01"),
      song("b", "2024-01-02"),
      song("c", "2024-01-03"),
      song("d", "2024-01-04"),
    ];
    expect(orderSongs(songs, ["b", "gone", "a"]).map((s) => s.id)).toEqual(["d", "c", "b", "a"]);
    expect(orderSongs(songs, ["a", "c"]).map((s) => s.id)).toEqual(["d", "b", "a", "c"]);
  });
});
