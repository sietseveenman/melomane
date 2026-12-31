// Typed OpenSubsonic client. Framework-agnostic: no Vue, no storage.
// Auth uses the token scheme: every request carries `u`, `t = md5(password + salt)` and `s`.

import { md5 } from "./md5";
import type {
  AlbumListType,
  AlbumWithSongs,
  ArtistIndex,
  ArtistWithAlbums,
  Id,
  OpenSubsonicExtension,
  PlayQueue,
  Playlist,
  PlaylistWithSongs,
  RadioStation,
  RadioStationInput,
  ResponseBase,
  SearchResult3,
  Song,
  Starred2,
} from "./types";
import { APP_NAME, clientName as makeClientName } from "./device";

/** Subsonic API version we speak. Navidrome implements 1.16.1. */
export const API_VERSION = "1.16.1";
export { APP_NAME };

/** Password-equivalent for the API: store it like a password. */
export interface Credentials {
  username: string;
  token: string;
  salt: string;
}

export function createCredentials(username: string, password: string): Credentials {
  const salt = randomHex(12);
  return { username, salt, token: md5(password + salt) };
}

/** Random hex string. getRandomValues, unlike randomUUID, works without HTTPS (LAN dev). */
export function randomHex(bytes: number): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

// Subsonic error codes. https://opensubsonic.netlify.app/docs/responses/error/
export const ErrorCode = {
  Generic: 0,
  MissingParameter: 10,
  ClientTooOld: 20,
  ServerTooOld: 30,
  WrongCredentials: 40,
  TokenAuthNotSupported: 41,
  AuthMechanismNotSupported: 42,
  ConflictingAuth: 43,
  InvalidApiKey: 44,
  NotAuthorized: 50,
  NotFound: 70,
} as const;

export type ApiErrorKind =
  /** fetch itself failed: offline, DNS, server down, CORS. */
  | "network"
  /** Non-2xx HTTP status (usually the reverse proxy, since Subsonic errors come as 200). */
  | "http"
  /** Body wasn't a Subsonic JSON response. */
  | "parse"
  /** Server answered `status: "failed"`; see `code`. */
  | "subsonic"
  /** Request was aborted via its AbortSignal. */
  | "aborted";

export class ApiError extends Error {
  override name = "ApiError";

  constructor(
    readonly kind: ApiErrorKind,
    message: string,
    /** Subsonic error code (kind "subsonic") or HTTP status (kind "http"). */
    readonly code?: number,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }

  /** Credentials are wrong or no longer valid (e.g. the password was changed). */
  get isAuthError(): boolean {
    return (
      this.kind === "subsonic" &&
      (this.code === ErrorCode.WrongCredentials || this.code === ErrorCode.InvalidApiKey)
    );
  }
}

type ParamValue = string | number | boolean | undefined | readonly (string | number)[];
export type Params = Record<string, ParamValue>;

export interface RequestOptions {
  signal?: AbortSignal;
  /** Let the request outlive the page (saving the play queue when it closes). */
  keepalive?: boolean;
}

export interface ClientOptions {
  credentials: Credentials;
  /** Stable per-device id, sent as part of the client name so `changedBy` identifies the device. */
  deviceId: string;
  /** Readable device label, also in the client name (e.g. "Android · Chrome"). */
  deviceName?: string;
  /** Origin of the server; empty for same origin (the default: `/rest/` is reverse-proxied). */
  baseUrl?: string;
  fetch?: typeof fetch;
}

export type SubsonicClient = ReturnType<typeof createClient>;

/** What to star or unstar: songs go by `id`, albums by `albumId`. */
export type StarTarget = { kind: "song" | "album"; id: Id };

const starParams = ({ kind, id }: StarTarget): Params =>
  kind === "album" ? { albumId: id } : { id };

/** Keeps the order of the user's favorite songs. */
export const FAVORITES_ORDER_PLAYLIST = "melomane · favorites order";

/**
 * Playlists the app keeps for itself, by name. `getPlaylists` leaves the user's own out,
 * so they show nowhere in the app (Navidrome's own UI does list them).
 */
export const HIDDEN_PLAYLISTS = [FAVORITES_ORDER_PLAYLIST] as const;

/** Longer GET URLs are sent as a form POST instead (see `request`). */
export const MAX_GET_URL = 4000;

export function createClient(options: ClientOptions) {
  const { credentials, deviceId, deviceName, baseUrl = "" } = options;
  const doFetch = options.fetch ?? globalThis.fetch.bind(globalThis);
  const clientName = makeClientName(deviceId, deviceName);

  function buildUrl(endpoint: string, params: Params = {}): string {
    const search = new URLSearchParams({
      u: credentials.username,
      t: credentials.token,
      s: credentials.salt,
      v: API_VERSION,
      c: clientName,
      f: "json",
    });
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined) continue;
      if (Array.isArray(value)) for (const item of value) search.append(key, String(item));
      else search.set(key, String(value));
    }
    return `${baseUrl}/rest/${endpoint}?${search}`;
  }

  async function request<T extends object = object>(
    endpoint: string,
    params?: Params,
    { signal, keepalive }: RequestOptions = {},
  ): Promise<ResponseBase & Partial<T>> {
    let res: Response;
    try {
      const url = buildUrl(endpoint, params);
      // Long requests (e.g. replacing a big playlist's songs) would exceed URL limits of
      // proxies and servers: send those as a form POST (OpenSubsonic "formPost").
      if (url.length > MAX_GET_URL) {
        const [path, query] = url.split("?") as [string, string];
        res = await doFetch(path, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: query,
          signal,
          keepalive,
        });
      } else {
        res = await doFetch(url, { signal, keepalive });
      }
    } catch (cause) {
      if (signal?.aborted) throw new ApiError("aborted", "Request aborted", undefined, { cause });
      throw new ApiError("network", `Can't reach the server (${endpoint})`, undefined, { cause });
    }

    if (!res.ok) {
      throw new ApiError("http", `HTTP ${res.status} from ${endpoint}`, res.status);
    }

    let body: unknown;
    try {
      body = await res.json();
    } catch (cause) {
      throw new ApiError("parse", `Response from ${endpoint} isn't JSON`, undefined, { cause });
    }

    const data = (body as { "subsonic-response"?: ResponseBase & Partial<T> } | null)?.[
      "subsonic-response"
    ];
    if (!data || typeof data !== "object") {
      throw new ApiError("parse", `Response from ${endpoint} isn't a Subsonic response`);
    }
    if (data.status !== "ok") {
      const code = data.error?.code ?? ErrorCode.Generic;
      throw new ApiError("subsonic", data.error?.message ?? `${endpoint} failed`, code);
    }
    return data;
  }

  /** Like `request`, but returns one required key of the response. */
  async function pick<K extends string, T>(
    key: K,
    endpoint: string,
    params?: Params,
    opts?: RequestOptions,
  ): Promise<T> {
    const data = await request<Record<K, T>>(endpoint, params, opts);
    const value = data[key];
    if (value === undefined) {
      throw new ApiError("parse", `Response from ${endpoint} has no "${key}"`);
    }
    return value as T;
  }

  async function allPlaylists(opts?: RequestOptions): Promise<Playlist[]> {
    const playlists = await pick<"playlists", { playlist?: Playlist[] }>(
      "playlists",
      "getPlaylists",
      {},
      opts,
    );
    return playlists.playlist ?? [];
  }

  // Navidrome usernames are case-insensitive at login: a user who logs in as "Alice" may own "alice"'s lists.
  const isHidden = (p: Playlist) =>
    (HIDDEN_PLAYLISTS as readonly string[]).includes(p.name) &&
    p.owner?.toLowerCase() === credentials.username.toLowerCase();

  return {
    clientName,
    username: credentials.username,
    buildUrl,
    request,

    // --- System -------------------------------------------------------------

    /** Verifies the connection and credentials; returns server info. */
    async ping(opts?: RequestOptions) {
      const { version, type, serverVersion, openSubsonic } = await request("ping", {}, opts);
      return { version, type, serverVersion, openSubsonic: openSubsonic === true };
    },

    /** Empty when the server isn't OpenSubsonic. */
    async getOpenSubsonicExtensions(opts?: RequestOptions): Promise<OpenSubsonicExtension[]> {
      const data = await request<{ openSubsonicExtensions: OpenSubsonicExtension[] }>(
        "getOpenSubsonicExtensions",
        {},
        opts,
      ).catch((error: unknown) => {
        // Plain Subsonic servers don't know the endpoint.
        if (error instanceof ApiError && (error.kind === "subsonic" || error.kind === "http")) {
          return { openSubsonicExtensions: [] };
        }
        throw error;
      });
      return data.openSubsonicExtensions ?? [];
    },

    // --- Browsing -----------------------------------------------------------

    async getAlbumList2(
      params: {
        type: AlbumListType;
        size?: number;
        offset?: number;
        fromYear?: number;
        toYear?: number;
        genre?: string;
      },
      opts?: RequestOptions,
    ) {
      const list = await pick<"albumList2", { album?: AlbumWithSongs[] }>(
        "albumList2",
        "getAlbumList2",
        params,
        opts,
      );
      return list.album ?? [];
    },

    getAlbum(id: Id, opts?: RequestOptions) {
      return pick<"album", AlbumWithSongs>("album", "getAlbum", { id }, opts);
    },

    async getArtists(opts?: RequestOptions) {
      const artists = await pick<"artists", { index?: ArtistIndex[] }>(
        "artists",
        "getArtists",
        {},
        opts,
      );
      return artists.index ?? [];
    },

    getArtist(id: Id, opts?: RequestOptions) {
      return pick<"artist", ArtistWithAlbums>("artist", "getArtist", { id }, opts);
    },

    async search3(
      query: string,
      params: {
        artistCount?: number;
        artistOffset?: number;
        albumCount?: number;
        albumOffset?: number;
        songCount?: number;
        songOffset?: number;
      } = {},
      opts?: RequestOptions,
    ) {
      const result = await pick<"searchResult3", SearchResult3>(
        "searchResult3",
        "search3",
        { query, ...params },
        opts,
      );
      return {
        artist: result.artist ?? [],
        album: result.album ?? [],
        song: result.song ?? [],
      };
    },

    // --- Playlists ----------------------------------------------------------

    /** The user's playlists and others' public ones, without the app's hidden playlists. */
    async getPlaylists(opts?: RequestOptions) {
      return (await allPlaylists(opts)).filter((p) => !isHidden(p));
    },

    /** One of the app's own hidden playlists (`HIDDEN_PLAYLISTS`), if it exists. */
    async getHiddenPlaylist(
      name: (typeof HIDDEN_PLAYLISTS)[number],
      opts?: RequestOptions,
    ): Promise<Playlist | undefined> {
      return (await allPlaylists(opts)).find((p) => isHidden(p) && p.name === name);
    },

    getPlaylist(id: Id, opts?: RequestOptions) {
      return pick<"playlist", PlaylistWithSongs>("playlist", "getPlaylist", { id }, opts);
    },

    /**
     * Creates a playlist, optionally with songs. Returns it when the server includes it
     * in the response (Navidrome and OpenSubsonic servers do; Subsonic 1.16 doesn't).
     */
    async createPlaylist(
      name: string,
      songIds: readonly Id[] = [],
      opts?: RequestOptions,
    ): Promise<PlaylistWithSongs | undefined> {
      const data = await request<{ playlist: PlaylistWithSongs }>(
        "createPlaylist",
        { name, songId: songIds },
        opts,
      );
      return data.playlist;
    },

    /** Replaces all songs of a playlist (used for reordering): `createPlaylist` with an id. */
    async replacePlaylistSongs(
      id: Id,
      songIds: readonly Id[],
      opts?: RequestOptions,
    ): Promise<void> {
      await request("createPlaylist", { playlistId: id, songId: songIds }, opts);
    },

    /** Renames, re-describes, appends songs and/or removes songs by position. */
    async updatePlaylist(
      id: Id,
      changes: {
        name?: string;
        comment?: string;
        public?: boolean;
        add?: readonly Id[];
        /** Positions in the playlist as it is before this call. */
        removeIndexes?: readonly number[];
      },
      opts?: RequestOptions,
    ): Promise<void> {
      await request(
        "updatePlaylist",
        {
          playlistId: id,
          name: changes.name,
          comment: changes.comment,
          public: changes.public,
          songIdToAdd: changes.add,
          songIndexToRemove: changes.removeIndexes,
        },
        opts,
      );
    },

    async deletePlaylist(id: Id, opts?: RequestOptions): Promise<void> {
      await request("deletePlaylist", { id }, opts);
    },

    // --- Favorites (stars) ---------------------------------------------------

    /** Starred songs, albums and artists of the logged-in user. */
    /** Songs like an artist, album or song (Navidrome: needs an external agent, e.g. Last.fm). */
    async getSimilarSongs(id: Id, count = 20, opts?: RequestOptions): Promise<Song[]> {
      const r = await pick<"similarSongs", { song?: Song[] }>(
        "similarSongs",
        "getSimilarSongs",
        { id, count },
        opts,
      );
      return r.song ?? [];
    },

    async getRandomSongs(
      params: { size?: number; genre?: string } = {},
      opts?: RequestOptions,
    ): Promise<Song[]> {
      const r = await pick<"randomSongs", { song?: Song[] }>(
        "randomSongs",
        "getRandomSongs",
        params,
        opts,
      );
      return r.song ?? [];
    },

    async getStarred2(opts?: RequestOptions): Promise<Required<Starred2>> {
      const s = await pick<"starred2", Starred2>("starred2", "getStarred2", {}, opts);
      return { song: s.song ?? [], album: s.album ?? [], artist: s.artist ?? [] };
    },

    async star(target: StarTarget, opts?: RequestOptions): Promise<void> {
      await request("star", starParams(target), opts);
    },

    async unstar(target: StarTarget, opts?: RequestOptions): Promise<void> {
      await request("unstar", starParams(target), opts);
    },

    // --- Play queue (cross-device resume) -----------------------------------

    /** `undefined` when the user has no saved queue. */
    async getPlayQueue(opts?: RequestOptions): Promise<PlayQueue | undefined> {
      try {
        const data = await request<{ playQueue: PlayQueue }>("getPlayQueue", {}, opts);
        return data.playQueue;
      } catch (error) {
        // Servers differ: some answer "ok" without a playQueue, others a "not found" error.
        if (error instanceof ApiError && error.code === ErrorCode.NotFound) return undefined;
        throw error;
      }
    },

    /** `position` is in milliseconds. An empty `ids` clears the queue. */
    async savePlayQueue(
      ids: readonly Id[],
      current?: Id,
      position?: number,
      opts?: RequestOptions,
    ): Promise<void> {
      await request(
        "savePlayQueue",
        { id: ids, current, position: position === undefined ? undefined : Math.round(position) },
        opts,
      );
    },

    // --- Internet radio ------------------------------------------------------

    /** Every station, by name. */
    async getRadioStations(opts?: RequestOptions): Promise<RadioStation[]> {
      const r = await pick<"internetRadioStations", { internetRadioStation?: RadioStation[] }>(
        "internetRadioStations",
        "getInternetRadioStations",
        {},
        opts,
      );
      return (r.internetRadioStation ?? []).map(({ coverArt, ...s }) => ({
        ...s,
        // Navidrome 0.61.0 answers the image's file name instead of its cover art id.
        coverArt: coverArt && !coverArt.startsWith("ra-") ? `ra-${s.id}` : coverArt || undefined,
      }));
    },

    // For admins only: anyone else gets ErrorCode.NotAuthorized. The parameter is homepageUrl,
    // though the answer calls it homePageUrl.

    /** Doesn't return the new station: load the list again. */
    async createRadioStation({ name, streamUrl, homePageUrl }: RadioStationInput): Promise<void> {
      await request("createInternetRadioStation", { name, streamUrl, homepageUrl: homePageUrl });
    },

    /** Replaces all three: leaving out the homepage would erase it. */
    async updateRadioStation(
      id: Id,
      { name, streamUrl, homePageUrl }: RadioStationInput,
    ): Promise<void> {
      await request("updateInternetRadioStation", {
        id,
        name,
        streamUrl,
        homepageUrl: homePageUrl,
      });
    },

    async deleteRadioStation(id: Id): Promise<void> {
      await request("deleteInternetRadioStation", { id });
    },

    /** Whether the user is an admin. The answer also has their email address: only this leaves here. */
    async isAdmin(opts?: RequestOptions): Promise<boolean> {
      const user = await pick<"user", { adminRole?: boolean }>(
        "user",
        "getUser",
        { username: credentials.username },
        opts,
      );
      return user.adminRole === true;
    },

    // --- Media URLs (for <audio>/<img>, which can't send headers) ----------

    streamUrl(id: Id, params: { maxBitRate?: number; format?: string; timeOffset?: number } = {}) {
      return buildUrl("stream", { id, ...params });
    },

    downloadUrl(id: Id) {
      return buildUrl("download", { id });
    },

    coverArtUrl(id: Id, size?: number) {
      return buildUrl("getCoverArt", { id, size });
    },
  };
}
