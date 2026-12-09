// Login, logout and session persistence.
//
// - Personal device: credentials persist in localStorage until logout.
// - Public device: credentials live in sessionStorage, so they're gone when the browser session ends.
// The plain password is never stored, only the token/salt pair (which is password-equivalent
// for the API, hence sessionStorage on public devices).

import {
  createClient,
  createCredentials,
  type Credentials,
  randomHex,
  type SubsonicClient,
} from "./client";
import { deviceLabel } from "./device";

const SESSION_KEY = "melomane.session";
const DEVICE_ID_KEY = "melomane.deviceId";
const LAST_SERVER_KEY = "melomane.lastServer";

export interface StoredSession {
  /** Normalized server URL (see `normalizeServerUrl`); empty for the app's own origin. */
  serverUrl: string;
  credentials: Credentials;
  /** "This is my device": personal (persisted) vs public (this browser session only). */
  personal: boolean;
}

export interface Session extends StoredSession {
  client: SubsonicClient;
}

export interface SessionEnv {
  local: Storage;
  session: Storage;
  fetch?: typeof fetch;
}

function defaultEnv(): SessionEnv {
  return { local: localStorage, session: sessionStorage };
}

/**
 * Stable id for this browser profile, sent with every request (as part of the `c` client name)
 * so the server's play queue `changedBy` tells devices apart. Not a secret.
 */
export function getDeviceId(env: SessionEnv = defaultEnv()): string {
  let id = env.local.getItem(DEVICE_ID_KEY);
  if (!id) {
    id = randomHex(4); // 8 hex chars; not randomUUID, which needs a secure context
    env.local.setItem(DEVICE_ID_KEY, id);
  }
  return id;
}

/**
 * Turns what someone typed into a base URL: `music.example.com` → `https://music.example.com`.
 * Keeps a path (Navidrome can run under a subpath) but drops trailing slashes, query and hash.
 * Empty input means the app's own origin (when `/rest/` is reverse-proxied next to the app).
 * Throws `TypeError` for anything that isn't an http(s) URL.
 */
export function normalizeServerUrl(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return "";
  const withScheme = /^[a-z][a-z\d+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    throw new TypeError(`"${trimmed}" isn't a valid server address`);
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new TypeError(`"${trimmed}" isn't an http(s) address`);
  }
  return (url.origin + url.pathname).replace(/\/+$/, "");
}

/** The server last logged in to on this device, to prefill the login form. Survives logout. */
export function getLastServerUrl(env: SessionEnv = defaultEnv()): string | undefined {
  return env.local.getItem(LAST_SERVER_KEY) ?? undefined;
}

function clientFor(stored: StoredSession, env: SessionEnv): SubsonicClient {
  return createClient({
    credentials: stored.credentials,
    deviceId: getDeviceId(env),
    deviceName: deviceLabel(globalThis.navigator?.userAgent ?? ""),
    baseUrl: stored.serverUrl,
    fetch: env.fetch,
  });
}

export interface LoginInput {
  /** As typed; normalized with `normalizeServerUrl`. */
  serverUrl: string;
  username: string;
  password: string;
  /** "This is my device". */
  personal: boolean;
}

/**
 * Verifies the credentials with a `ping` and stores the session.
 * Throws `TypeError` for an invalid server address, otherwise `ApiError`
 * (check `isAuthError` for a wrong username/password).
 */
export async function login(input: LoginInput, env: SessionEnv = defaultEnv()): Promise<Session> {
  const stored: StoredSession = {
    serverUrl: normalizeServerUrl(input.serverUrl),
    credentials: createCredentials(input.username.trim(), input.password),
    personal: input.personal,
  };
  const client = clientFor(stored, env);
  await client.ping();

  // Clear any session in the other storage, so a device never has two.
  clearStored(env);
  (stored.personal ? env.local : env.session).setItem(SESSION_KEY, JSON.stringify(stored));
  env.local.setItem(LAST_SERVER_KEY, stored.serverUrl);
  return { ...stored, client };
}

/**
 * Restores a stored session without contacting the server, so the app also starts offline.
 * Callers find out about revoked credentials from the first request failing with `isAuthError`.
 */
export function restoreSession(env: SessionEnv = defaultEnv()): Session | undefined {
  const raw = env.session.getItem(SESSION_KEY) ?? env.local.getItem(SESSION_KEY);
  if (!raw) return undefined;
  let stored: StoredSession;
  try {
    stored = JSON.parse(raw) as StoredSession;
  } catch {
    clearStored(env);
    return undefined;
  }
  const c = stored?.credentials;
  if (!c?.username || !c.token || !c.salt || typeof stored.serverUrl !== "string") {
    clearStored(env);
    return undefined;
  }
  return { ...stored, client: clientFor(stored, env) };
}

/** Forgets the credentials. Downloads are kept on personal devices. */
export function logout(env: SessionEnv = defaultEnv()): void {
  clearStored(env);
}

function clearStored(env: SessionEnv): void {
  env.local.removeItem(SESSION_KEY);
  env.session.removeItem(SESSION_KEY);
}
