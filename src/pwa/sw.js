// @ts-check
/// <reference lib="webworker" />
// Service worker: app shell cache, so the app opens offline.
// Built by the `serviceWorker` plugin in vite.config.ts, which prepends:
//   VERSION   build number (ms), names this build's cache
//   PRECACHE  every file of the build, relative to this script
// API calls and audio (/rest/) are not touched (downloads live in OPFS), except cover
// art: cached on first view so offline pages keep their covers. Wood backgrounds likewise.

/** @type {ServiceWorkerGlobalScope} */
const sw = /** @type {any} */ (self);
/** @type {number} */ const version = /** @type {any} */ (self).VERSION;
/** @type {string[]} */ const precache = /** @type {any} */ (self).PRECACHE;

const PREFIX = "melomane-shell-";
const COVERS = "melomane-covers";
const WOODS = "melomane-woods";
const CACHE = PREFIX + version;
/** Page loads wait this long for the network before using the cached shell. */
const NAVIGATION_TIMEOUT_MS = 3000;

sw.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(precache))
      .then(() => sw.skipWaiting()),
  );
});

// Keep this build's cache and the one before it: a tab still running the previous
// build can then load its lazy chunks even after the server has dropped them.
sw.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const shells = (await caches.keys())
        .filter((k) => k.startsWith(PREFIX))
        .sort((a, b) => Number(b.slice(PREFIX.length)) - Number(a.slice(PREFIX.length)));
      const keep = new Set([CACHE, ...shells.filter((k) => k !== CACHE).slice(0, 1)]);
      await Promise.all(shells.filter((k) => !keep.has(k)).map((k) => caches.delete(k)));
      await sw.clients.claim();
    })(),
  );
});

sw.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (/\/rest\/getCoverArt(\.view)?$/.test(url.pathname)) {
    event.respondWith(coverArt(request, url));
    return;
  }
  if (url.origin !== location.origin || url.pathname.includes("/rest/")) return;

  if (request.mode === "navigate") {
    event.respondWith(pageLoad(request));
    return;
  }
  if (/\/assets\/wood-[^/]+\.webp$/.test(url.pathname)) {
    event.respondWith(wood(request));
    return;
  }
  // Build files are hashed, so a cached copy is always right.
  event.respondWith(caches.match(request).then((hit) => hit ?? fetch(request)));
});

/**
 * Cover art, cache first. Keyed by id and size only: the URL's auth parameters differ
 * per session. Covers rarely change; a new one shows after the cache is cleared.
 * @param {Request} request
 * @param {URL} url
 */
async function coverArt(request, url) {
  const key = `${url.origin}${url.pathname}?id=${url.searchParams.get("id")}&size=${url.searchParams.get("size") ?? ""}`;
  const cache = await caches.open(COVERS);
  const hit = await cache.match(key);
  if (hit) return hit;
  const response = await fetch(request);
  // Only real images: opaque responses (no CORS) would cost megabytes of quota each.
  if (
    response.ok &&
    response.type !== "opaque" &&
    response.headers.get("content-type")?.startsWith("image/")
  ) {
    void cache.put(key, response.clone());
  }
  return response;
}

/**
 * A wood background's scan: not precached (big, and only the chosen one is needed), but
 * kept once used, so it's there offline.
 * @param {Request} request
 */
async function wood(request) {
  const cache = await caches.open(WOODS);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok) void cache.put(request, response.clone());
  return response;
}

/**
 * Network first, so an online load gets the latest deploy; the cached shell when
 * offline or slow. Any path gets the shell: routing happens in the app.
 * @param {Request} request
 */
async function pageLoad(request) {
  const shell = () =>
    caches.match(new URL("index.html", sw.registration.scope)).then((r) => r ?? Response.error());
  try {
    const response = await Promise.race([
      fetch(request),
      new Promise((_, reject) => setTimeout(reject, NAVIGATION_TIMEOUT_MS)),
    ]);
    return /** @type {Response} */ (response).ok ? /** @type {Response} */ (response) : shell();
  } catch {
    return shell();
  }
}
