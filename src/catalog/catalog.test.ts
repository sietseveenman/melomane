import { describe, expect, it } from "vite-plus/test";
import type { AlbumWithSongs, PlaylistWithSongs } from "@/api";
import {
  answer,
  type Catalog,
  onDevice,
  planAlbums,
  planPlaylists,
  remember,
  search,
} from "./catalog";

const album = (id: string, extra: Partial<AlbumWithSongs> = {}): AlbumWithSongs => ({
  id,
  name: `Album ${id}`,
  artist: "Artist",
  artistId: "ar1",
  songCount: 1,
  duration: 100,
  created: "2024-01-01",
  song: [{ id: `${id}-1`, title: `Song ${id}`, artist: "Artist", album: `Album ${id}` }],
  ...extra,
});
const playlist = (id: string, changed = "t1"): PlaylistWithSongs => ({
  id,
  name: `List ${id}`,
  songCount: 0,
  duration: 0,
  created: "2024-01-01",
  changed,
  entry: [],
});

const catalog: Catalog = {
  albums: [
    album("b", { name: "Zebra", created: "2024-03-01" }),
    album("a", { name: "Apple", created: "2024-01-01", sortName: "apple" }),
    album("c", {
      name: "Café Noir",
      artist: "Beyoncé",
      artistId: "ar2",
      created: "2024-02-01",
      song: [{ id: "c-1", title: "Déjà Vu", artist: "Beyoncé", album: "Café Noir" }],
    }),
  ],
  artists: [
    {
      name: "A",
      artist: [
        { id: "ar1", name: "Artist" },
        { id: "ar2", name: "Beyoncé" },
      ],
    },
  ],
  playlists: [playlist("p1")],
  syncedAt: 1,
};

describe("sync planning", () => {
  it("fetches new and changed albums, keeps unchanged ones", () => {
    const have = [album("a"), album("b")];
    const list = [album("a"), album("b", { songCount: 2 }), album("c")];
    const { fetch, keep } = planAlbums(list, have);
    expect(fetch).toEqual(["b", "c"]);
    expect([...keep.keys()]).toEqual(["a"]);
  });

  it("refetches playlists whose changed date moved", () => {
    const { fetch, keep } = planPlaylists([playlist("p1", "t2"), playlist("p2")], [playlist("p1")]);
    expect(fetch).toEqual(["p1", "p2"]);
    expect(keep.size).toBe(0);
    expect(planPlaylists([playlist("p1")], [playlist("p1")]).fetch).toEqual([]);
  });
});

describe("answer", () => {
  it("lists albums A–Z and newest first, without songs", () => {
    const az = answer(catalog, "albums:az") as AlbumWithSongs[];
    expect(az.map((a) => a.id)).toEqual(["a", "c", "b"]);
    expect(az[0]!.song).toBeUndefined();
    const newest = answer(catalog, "albums:newest") as AlbumWithSongs[];
    expect(newest.map((a) => a.id)).toEqual(["b", "c", "a"]);
    expect((answer(catalog, "home:newest") as unknown[]).length).toBe(3);
  });

  it("answers albums, playlists and artists by id", () => {
    expect((answer(catalog, "album:a") as AlbumWithSongs).song).toHaveLength(1);
    expect(answer(catalog, "playlist:p1")).toMatchObject({ id: "p1" });
    expect(answer(catalog, "playlists")).toEqual([
      expect.not.objectContaining({ entry: expect.anything() }),
    ]);
    const artist = answer(catalog, "artist:ar1") as { album: AlbumWithSongs[] };
    expect(artist.album.map((a) => a.id).sort()).toEqual(["a", "b"]);
  });

  it("doesn't answer before the first sync, or unknown keys", () => {
    expect(answer({ ...catalog, syncedAt: 0 }, "albums:az")).toBeUndefined();
    expect(answer(catalog, "server")).toBeUndefined();
    expect(answer(catalog, "album:nope")).toBeUndefined();
  });
});

describe("search", () => {
  it("matches every word, ignoring case and accents", () => {
    const r = search(catalog, "deja vu");
    expect(r.song.map((s) => s.id)).toEqual(["c-1"]);
    expect(search(catalog, "cafe beyonce").album.map((a) => a.id)).toEqual(["c"]);
    expect(search(catalog, "BEYONCE").artist.map((a) => a.id)).toEqual(["ar2"]);
  });
  it("finds nothing for an empty query", () => {
    expect(search(catalog, "  ").album).toEqual([]);
  });
  it("is answered for search keys", () => {
    expect(answer(catalog, "search:zebra")).toMatchObject({ album: [{ id: "b" }] });
  });
});

describe("remember", () => {
  it("replaces a known album and adds or replaces playlists", () => {
    const a = album("a", { name: "Renamed" });
    expect(remember(catalog, "album:a", a)!.albums.find((x) => x.id === "a")!.name).toBe("Renamed");
    expect(remember(catalog, "album:new", album("new"))).toBeUndefined();
    expect(remember(catalog, "playlist:p2", playlist("p2"))!.playlists).toHaveLength(2);
  });
});

describe("onDevice", () => {
  const songs = ["1", "2"].map((n) => ({ id: `d-${n}`, title: `Tune ${n}` }));
  const full: Catalog = {
    ...catalog,
    albums: [...catalog.albums, album("d", { songCount: 2, song: songs })],
    playlists: [playlist("p1"), { ...playlist("p2"), songCount: 2, entry: songs }],
  };
  const device = onDevice(full, (id) => id === "d-2");

  it("keeps albums and playlists with a stored song, and only those songs", () => {
    expect(device.albums.map((a) => [a.id, a.songCount, a.song?.map((s) => s.id)])).toEqual([
      ["d", 2, ["d-2"]],
    ]);
    expect(device.playlists.map((p) => [p.id, p.entry?.length])).toEqual([["p2", 1]]);
  });

  it("keeps the artists of those albums, counting only those", () => {
    expect(device.artists.flatMap((i) => i.artist?.map((a) => [a.id, a.albumCount]))).toEqual([
      ["ar1", 1],
    ]);
  });

  it("searches only stored songs", () => {
    expect(search(device, "tune").song.map((s) => s.id)).toEqual(["d-2"]);
    expect(search(device, "beyonce").artist).toEqual([]);
  });
});
