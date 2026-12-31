import { describe, expect, it } from "vite-plus/test";
import {
  ApiError,
  createClient,
  createCredentials,
  ErrorCode,
  FAVORITES_ORDER_PLAYLIST,
} from "./client";
import { md5 } from "./md5";
import { failed, ok, rejection, stubFetch } from "./test-utils";

const credentials = { username: "me", token: "tok", salt: "salty" };

function client(fetch: typeof globalThis.fetch) {
  return createClient({ credentials, deviceId: "dev12345", fetch });
}

function requestedUrl(fetch: ReturnType<typeof stubFetch>, call = 0): URL {
  return new URL(fetch.mock.calls[call]![0] as string, "http://localhost");
}

describe("createCredentials", () => {
  it("derives the token from password + a random salt", () => {
    const a = createCredentials("me", "secret");
    const b = createCredentials("me", "secret");
    expect(a.salt).toMatch(/^[0-9a-f]{24}$/);
    expect(a.token).toBe(md5("secret" + a.salt));
    expect(a.salt).not.toBe(b.salt);
    expect(JSON.stringify(a)).not.toContain("secret");
  });
});

describe("request", () => {
  it("sends auth, version, client name and JSON format", async () => {
    const fetch = stubFetch(ok());
    await client(fetch).ping();
    const url = requestedUrl(fetch);
    expect(url.pathname).toBe("/rest/ping");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      u: "me",
      t: "tok",
      s: "salty",
      v: "1.16.1",
      c: "melomane/dev12345",
      f: "json",
    });
  });

  it("prefixes the base URL", () => {
    const c = createClient({
      credentials,
      deviceId: "d",
      baseUrl: "https://music.test",
      fetch: stubFetch(ok()),
    });
    expect(c.coverArtUrl("al-1", 300)).toMatch(
      /^https:\/\/music\.test\/rest\/getCoverArt\?.*id=al-1.*size=300/,
    );
  });

  it("repeats array params and drops undefined ones", async () => {
    const fetch = stubFetch(ok());
    await client(fetch).savePlayQueue(["a", "b", "c"], "b", 1234.6);
    const params = requestedUrl(fetch).searchParams;
    expect(params.getAll("id")).toEqual(["a", "b", "c"]);
    expect(params.get("current")).toBe("b");
    expect(params.get("position")).toBe("1235");

    const fetch2 = stubFetch(ok());
    await client(fetch2).savePlayQueue([]);
    const params2 = requestedUrl(fetch2).searchParams;
    expect(params2.has("current")).toBe(false);
    expect(params2.has("position")).toBe(false);
  });

  it("stars songs by id and albums by albumId", async () => {
    const fetch = stubFetch(ok());
    const c = client(fetch);
    await c.star({ kind: "song", id: "s1" });
    await c.unstar({ kind: "album", id: "al1" });
    expect(requestedUrl(fetch, 0).pathname).toBe("/rest/star");
    expect(requestedUrl(fetch, 0).searchParams.get("id")).toBe("s1");
    expect(requestedUrl(fetch, 1).pathname).toBe("/rest/unstar");
    expect(requestedUrl(fetch, 1).searchParams.get("albumId")).toBe("al1");
    expect(requestedUrl(fetch, 1).searchParams.has("id")).toBe(false);
  });

  it("hides the user's own app playlists, not others' with the same name", async () => {
    const order = { id: "p1", name: FAVORITES_ORDER_PLAYLIST, owner: "Me" };
    const theirs = { id: "p2", name: FAVORITES_ORDER_PLAYLIST, owner: "you" };
    const mix = { id: "p3", name: "Mix", owner: "me" };
    const c = client(stubFetch(ok({ playlists: { playlist: [order, theirs, mix] } })));
    expect((await c.getPlaylists()).map((p) => p.id)).toEqual(["p2", "p3"]);
    expect((await c.getHiddenPlaylist(FAVORITES_ORDER_PLAYLIST))?.id).toBe("p1");
  });

  it("fills in missing starred lists", async () => {
    const starred = await client(
      stubFetch(ok({ starred2: { song: [{ id: "s1" }] } })),
    ).getStarred2();
    expect(starred).toEqual({ song: [{ id: "s1" }], album: [], artist: [] });
  });

  it("returns similar and random songs, empty when the server has none", async () => {
    const similar = await client(
      stubFetch(ok({ similarSongs: { song: [{ id: "s1" }] } })),
    ).getSimilarSongs("s0");
    expect(similar).toEqual([{ id: "s1" }]);
    expect(await client(stubFetch(ok({ similarSongs: {} }))).getSimilarSongs("s0")).toEqual([]);
    expect(
      await client(stubFetch(ok({ randomSongs: { song: [{ id: "r1" }] } }))).getRandomSongs(),
    ).toEqual([{ id: "r1" }]);
  });

  it("returns server info from ping", async () => {
    const info = await client(stubFetch(ok({ serverVersion: "0.58.0" }))).ping();
    expect(info).toEqual({
      version: "1.16.1",
      type: "navidrome",
      serverVersion: "0.58.0",
      openSubsonic: true,
    });
  });

  it("throws a subsonic ApiError for status failed, flagging auth errors", async () => {
    const error = await rejection(
      client(stubFetch(failed(ErrorCode.WrongCredentials, "Wrong username or password"))).ping(),
    );
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      kind: "subsonic",
      code: 40,
      message: "Wrong username or password",
    });
    expect(error.isAuthError).toBe(true);

    const notFound = await rejection(client(stubFetch(failed(ErrorCode.NotFound))).getAlbum("x"));
    expect(notFound.isAuthError).toBe(false);
  });

  it("throws an http ApiError for non-2xx responses", async () => {
    const error = await rejection(
      client(stubFetch("Bad Gateway", { status: 502, raw: true })).ping(),
    );
    expect(error).toMatchObject({ kind: "http", code: 502 });
  });

  it("throws a parse ApiError for non-Subsonic bodies", async () => {
    const html = await rejection(client(stubFetch("<html>", { raw: true })).ping());
    expect(html.kind).toBe("parse");
    const other = await rejection(client(stubFetch({ hello: 1 }, { raw: true })).ping());
    expect(other.kind).toBe("parse");
  });

  it("throws a network ApiError when fetch rejects", async () => {
    const fetch = async () => {
      throw new TypeError("Failed to fetch");
    };
    const error = await rejection(client(fetch).ping());
    expect(error).toMatchObject({ kind: "network" });
    expect(error.cause).toBeInstanceOf(TypeError);
  });

  it("throws an aborted ApiError when the signal aborts", async () => {
    const controller = new AbortController();
    const fetch = async (_: RequestInfo | URL, init?: RequestInit) => {
      controller.abort();
      init?.signal?.throwIfAborted();
      throw new Error("unreachable");
    };
    const error = await rejection(client(fetch).ping({ signal: controller.signal }));
    expect(error.kind).toBe("aborted");
  });
});

describe("endpoints", () => {
  it("unwraps album lists, defaulting to empty", async () => {
    const albums = [{ id: "1", name: "A", songCount: 1, duration: 60, created: "" }];
    expect(
      await client(stubFetch(ok({ albumList2: { album: albums } }))).getAlbumList2({
        type: "newest",
      }),
    ).toEqual(albums);
    expect(
      await client(stubFetch(ok({ albumList2: {} }))).getAlbumList2({ type: "newest" }),
    ).toEqual([]);
  });

  it("throws parse when a required key is missing", async () => {
    const error = await rejection(client(stubFetch(ok())).getAlbum("1"));
    expect(error).toMatchObject({ kind: "parse" });
  });

  it("returns undefined from getPlayQueue when there is none", async () => {
    expect(await client(stubFetch(ok())).getPlayQueue()).toBeUndefined();
    expect(await client(stubFetch(failed(ErrorCode.NotFound))).getPlayQueue()).toBeUndefined();
  });

  it("treats a missing getOpenSubsonicExtensions as no extensions", async () => {
    expect(await client(stubFetch(failed(ErrorCode.NotFound))).getOpenSubsonicExtensions()).toEqual(
      [],
    );
    const exts = [{ name: "formPost", versions: [1] }];
    expect(
      await client(stubFetch(ok({ openSubsonicExtensions: exts }))).getOpenSubsonicExtensions(),
    ).toEqual(exts);
  });

  it("puts auth in media URLs", () => {
    const url = new URL(
      client(stubFetch(ok())).streamUrl("s1", { maxBitRate: 128, format: "opus" }),
      "http://x",
    );
    expect(url.pathname).toBe("/rest/stream");
    expect(url.searchParams.get("t")).toBe("tok");
    expect(url.searchParams.get("format")).toBe("opus");
  });
});

describe("radio stations", () => {
  it("reads the stations, and their images' ids", async () => {
    const station = { id: "1", name: "A", streamUrl: "https://a.example/live" };
    const fetch = stubFetch(
      ok({
        internetRadioStations: {
          internetRadioStation: [
            { ...station, coverArt: "" },
            { ...station, id: "2", coverArt: "ra-2" },
            { ...station, id: "3", coverArt: "3_logo.png" },
          ],
        },
      }),
    );
    const stations = await client(fetch).getRadioStations();
    expect(requestedUrl(fetch).pathname).toBe("/rest/getInternetRadioStations");
    expect(stations.map((s) => s.coverArt)).toEqual([undefined, "ra-2", "ra-3"]);
  });

  it("is an empty list without stations", async () => {
    expect(await client(stubFetch(ok({ internetRadioStations: {} }))).getRadioStations()).toEqual(
      [],
    );
  });
});

describe("managing radio stations", () => {
  const input = { name: "A & B", streamUrl: "https://a.example/live?x=1", homePageUrl: "" };

  it("creates and updates with every field, so an empty homepage is cleared", async () => {
    const fetch = stubFetch(ok());
    await client(fetch).createRadioStation(input);
    await client(fetch).updateRadioStation("7", { ...input, homePageUrl: "https://a.example/" });
    const [create, update] = [requestedUrl(fetch, 0), requestedUrl(fetch, 1)];
    expect(create.pathname).toBe("/rest/createInternetRadioStation");
    expect(create.searchParams.get("name")).toBe("A & B");
    expect(create.searchParams.get("streamUrl")).toBe(input.streamUrl);
    expect(create.searchParams.get("homepageUrl")).toBe("");
    expect(update.pathname).toBe("/rest/updateInternetRadioStation");
    expect(update.searchParams.get("id")).toBe("7");
    expect(update.searchParams.get("homepageUrl")).toBe("https://a.example/");
  });

  it("deletes by id", async () => {
    const fetch = stubFetch(ok());
    await client(fetch).deleteRadioStation("7");
    expect(requestedUrl(fetch).pathname).toBe("/rest/deleteInternetRadioStation");
    expect(requestedUrl(fetch).searchParams.get("id")).toBe("7");
  });

  it("reports the refusal for someone who isn't an admin", async () => {
    const fetch = stubFetch(failed(ErrorCode.NotAuthorized));
    const e = await rejection(client(fetch).createRadioStation(input));
    expect(e.code).toBe(ErrorCode.NotAuthorized);
  });

  it("asks for the user's own role, and returns nothing else", async () => {
    const fetch = stubFetch(
      ok({ user: { username: "me", email: "x@y.example", adminRole: true } }),
    );
    expect(await client(fetch).isAdmin()).toBe(true);
    expect(requestedUrl(fetch).searchParams.get("username")).toBe("me");
    expect(await client(stubFetch(ok({ user: { adminRole: false } }))).isAdmin()).toBe(false);
    expect(await client(stubFetch(ok({ user: {} }))).isAdmin()).toBe(false);
  });
});

describe("playlist editing", () => {
  it("creates a playlist with songs and returns it", async () => {
    const playlist = { id: "p1", name: "Mix", songCount: 2, duration: 1, created: "", changed: "" };
    const fetch = stubFetch(ok({ playlist }));
    expect(await client(fetch).createPlaylist("Mix", ["a", "b"])).toEqual(playlist);
    const url = requestedUrl(fetch);
    expect(url.pathname).toBe("/rest/createPlaylist");
    expect(url.searchParams.get("name")).toBe("Mix");
    expect(url.searchParams.getAll("songId")).toEqual(["a", "b"]);
  });

  it("returns undefined when the server doesn't echo the new playlist", async () => {
    expect(await client(stubFetch(ok())).createPlaylist("Mix")).toBeUndefined();
  });

  it("replaces songs via createPlaylist with a playlistId", async () => {
    const fetch = stubFetch(ok());
    await client(fetch).replacePlaylistSongs("p1", ["b", "a"]);
    const params = requestedUrl(fetch).searchParams;
    expect(params.get("playlistId")).toBe("p1");
    expect(params.has("name")).toBe(false);
    expect(params.getAll("songId")).toEqual(["b", "a"]);
  });

  it("updates name, additions and removals", async () => {
    const fetch = stubFetch(ok());
    await client(fetch).updatePlaylist("p1", { name: "New", add: ["x"], removeIndexes: [0, 3] });
    const url = requestedUrl(fetch);
    expect(url.pathname).toBe("/rest/updatePlaylist");
    expect(url.searchParams.get("playlistId")).toBe("p1");
    expect(url.searchParams.get("name")).toBe("New");
    expect(url.searchParams.getAll("songIdToAdd")).toEqual(["x"]);
    expect(url.searchParams.getAll("songIndexToRemove")).toEqual(["0", "3"]);
    expect(url.searchParams.has("comment")).toBe(false);
  });

  it("deletes a playlist", async () => {
    const fetch = stubFetch(ok());
    await client(fetch).deletePlaylist("p1");
    const url = requestedUrl(fetch);
    expect(url.pathname).toBe("/rest/deletePlaylist");
    expect(url.searchParams.get("id")).toBe("p1");
  });

  it("sends long requests as a form POST", async () => {
    const fetch = stubFetch(ok());
    const ids = Array.from({ length: 300 }, (_, i) => `song-${i}-${"x".repeat(20)}`);
    await client(fetch).replacePlaylistSongs("p1", ids);
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe("/rest/createPlaylist");
    expect(init?.method).toBe("POST");
    const body = new URLSearchParams(init?.body as string);
    expect(body.get("u")).toBe("me");
    expect(body.get("playlistId")).toBe("p1");
    expect(body.getAll("songId")).toHaveLength(300);
  });

  it("keeps short requests as GET", async () => {
    const fetch = stubFetch(ok());
    await client(fetch).replacePlaylistSongs("p1", ["a"]);
    expect(fetch.mock.calls[0]![1]?.method).toBeUndefined();
  });
});
