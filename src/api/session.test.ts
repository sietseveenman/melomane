import { beforeEach, describe, expect, it } from "vite-plus/test";
import {
  getDeviceId,
  getLastServerUrl,
  login,
  logout,
  normalizeServerUrl,
  restoreSession,
  type SessionEnv,
} from "./session";
import { failed, MemoryStorage, ok, rejection, stubFetch } from "./test-utils";

const SERVER = "music.example.com";
let env: SessionEnv;

beforeEach(() => {
  env = { local: new MemoryStorage(), session: new MemoryStorage(), fetch: stubFetch(ok()) };
});

describe("getDeviceId", () => {
  it("is generated once and stable", () => {
    const id = getDeviceId(env);
    expect(id).toMatch(/^[0-9a-f]{8}$/);
    expect(getDeviceId(env)).toBe(id);
  });
});

describe("login", () => {
  it("stores a personal session in localStorage, without the password", async () => {
    const session = await login(
      { serverUrl: SERVER, username: " me ", password: "hunter2", personal: true },
      env,
    );
    expect(session.credentials.username).toBe("me");
    expect(env.session.length).toBe(0);
    const raw = env.local.getItem("melomane.session")!;
    expect(raw).not.toContain("hunter2");
    expect(JSON.parse(raw)).toMatchObject({ personal: true, credentials: { username: "me" } });
  });

  it("stores a public session in sessionStorage only", async () => {
    await login({ serverUrl: SERVER, username: "me", password: "pw", personal: false }, env);
    expect(env.session.getItem("melomane.session")).not.toBeNull();
    expect(env.local.getItem("melomane.session")).toBeNull();
  });

  it("replaces a session in the other storage", async () => {
    await login({ serverUrl: SERVER, username: "me", password: "pw", personal: true }, env);
    await login({ serverUrl: SERVER, username: "me", password: "pw", personal: false }, env);
    expect(env.local.getItem("melomane.session")).toBeNull();
  });

  it("stores nothing when the server rejects the credentials", async () => {
    env.fetch = stubFetch(failed(40, "Wrong username or password"));
    const error = await rejection(
      login({ serverUrl: SERVER, username: "me", password: "wrong", personal: true }, env),
    );
    expect(error.isAuthError).toBe(true);
    expect(env.local.getItem("melomane.session")).toBeNull();
  });
});

describe("restoreSession / logout", () => {
  it("restores a stored session with a working client", async () => {
    const { credentials } = await login(
      { serverUrl: SERVER, username: "me", password: "pw", personal: true },
      env,
    );
    const restored = restoreSession(env)!;
    expect(restored.credentials).toEqual(credentials);
    expect(restored.personal).toBe(true);
    expect(restored.client.username).toBe("me");
  });

  it("returns undefined when there's nothing (valid) stored", () => {
    expect(restoreSession(env)).toBeUndefined();
    env.local.setItem("melomane.session", "{not json");
    expect(restoreSession(env)).toBeUndefined();
    expect(env.local.getItem("melomane.session")).toBeNull();
  });

  it("logout forgets the session but keeps the device id", async () => {
    const deviceId = getDeviceId(env);
    await login({ serverUrl: SERVER, username: "me", password: "pw", personal: true }, env);
    logout(env);
    expect(restoreSession(env)).toBeUndefined();
    expect(getDeviceId(env)).toBe(deviceId);
  });
});

describe("server URL", () => {
  it.each([
    ["", ""],
    ["  ", ""],
    ["music.example.com", "https://music.example.com"],
    ["music.example.com/", "https://music.example.com"],
    ["https://music.example.com/navidrome//", "https://music.example.com/navidrome"],
    ["http://192.168.1.10:4533", "http://192.168.1.10:4533"],
    ["HTTPS://Music.Example.com/app?x=1#y", "https://music.example.com/app"],
  ])("normalizes %j to %j", (input, expected) => {
    expect(normalizeServerUrl(input)).toBe(expected);
  });

  it.each(["ftp://example.com", "https://", "exa mple.com"])("rejects %j", (input) => {
    expect(() => normalizeServerUrl(input)).toThrow(TypeError);
  });

  it("sends requests to the normalized server and stores it", async () => {
    const fetch = stubFetch(ok());
    env.fetch = fetch;
    const session = await login(
      { serverUrl: "music.example.com/", username: "me", password: "pw", personal: true },
      env,
    );
    expect(fetch.mock.calls[0]![0] as string).toMatch(
      /^https:\/\/music\.example\.com\/rest\/ping\?/,
    );
    expect(session.serverUrl).toBe("https://music.example.com");
    expect(restoreSession(env)!.client.coverArtUrl("c")).toMatch(
      /^https:\/\/music\.example\.com\/rest\//,
    );
  });

  it("remembers the last server across logout", async () => {
    expect(getLastServerUrl(env)).toBeUndefined();
    await login({ serverUrl: SERVER, username: "me", password: "pw", personal: false }, env);
    logout(env);
    expect(getLastServerUrl(env)).toBe("https://music.example.com");
  });

  it("drops a stored session from before server URLs existed", () => {
    env.local.setItem(
      "melomane.session",
      JSON.stringify({ credentials: { username: "me", token: "t", salt: "s" }, personal: true }),
    );
    expect(restoreSession(env)).toBeUndefined();
  });
});
