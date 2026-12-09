// Catalog sync: keeps the library (albums with songs,
// artists, playlists) in IndexedDB on personal devices, and answers useApi keys from it while offline.
// Stored per server and user (playlists differ per user). Syncs on start, when back
// online and every 30 minutes; later syncs only fetch new or changed albums/playlists.

import { computed, ref, shallowRef, watch } from "vue";
import { type Album, ApiError, type SubsonicClient } from "@/api";
import * as C from "@/catalog";
import type { Favorites } from "@/favorites";
import { setOfflineSource } from "@/composables/useApi";
import { type Db, openDb } from "@/offline";
import { followAlbums } from "./downloads";
import { reportReachable, useNetwork } from "./network";
import { useSession } from "./session";

const SYNC_EVERY_MS = 30 * 60_000;
const PARALLEL = 4;

const { session, client } = useSession();
const { online } = useNetwork();

const catalog = shallowRef<C.Catalog>(C.emptyCatalog());
const syncing = ref(false);
const lastError = ref<string>();

let db: Db | undefined;
const dbReady = openDb("melomane-catalog", 1, ["catalog"]).then(
  (d) => (db = d),
  () => undefined, // IndexedDB unavailable: the catalog lives in memory only.
);

/** Personal devices only: public devices stream and keep nothing. */
const storeKey = computed(() => {
  const s = session.value;
  return s?.personal ? `${s.serverUrl}|${s.credentials.username}` : undefined;
});

let saveTimer: ReturnType<typeof setTimeout> | undefined;
function save(now = false) {
  clearTimeout(saveTimer);
  const key = storeKey.value;
  if (!key) return;
  const write = () => void db?.put("catalog", key, catalog.value).catch(() => {});
  if (now) write();
  else saveTimer = setTimeout(write, 2000); // edits come in bursts
}

watch(
  storeKey,
  async (key) => {
    catalog.value = C.emptyCatalog();
    if (!key) return;
    await dbReady;
    const saved = await db?.get<C.Catalog>("catalog", key).catch(() => undefined);
    if (storeKey.value !== key) return;
    if (saved) catalog.value = saved;
    void syncCatalog();
  },
  { immediate: true },
);

setOfflineSource({
  answer: (key) => C.answer(catalog.value, key),
  remember(key, value) {
    if (!storeKey.value) return;
    const next = C.remember(catalog.value, key, value);
    if (!next) return;
    catalog.value = next;
    save();
  },
});

/** Keep the user's favorites for offline use (personal devices). */
export function rememberFavorites(favorites: Favorites) {
  if (!storeKey.value) return;
  catalog.value = { ...catalog.value, favorites };
  save();
}

/** Run `fn` over `items`, at most `limit` at a time. */
async function mapLimit<T, R>(items: readonly T[], limit: number, fn: (t: T) => Promise<R>) {
  const out: R[] = [];
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

async function allAlbums(c: SubsonicClient): Promise<Album[]> {
  const out: Album[] = [];
  for (let offset = 0; ; offset += 500) {
    const page = await c.getAlbumList2({ type: "alphabeticalByName", size: 500, offset });
    out.push(...page);
    if (page.length < 500) return out;
  }
}

export async function syncCatalog() {
  const c = client.value;
  const key = storeKey.value;
  if (!c || !key || syncing.value || !online.value) return;
  syncing.value = true;
  lastError.value = undefined;
  try {
    const before = catalog.value;
    const list = await allAlbums(c);
    const albumPlan = C.planAlbums(list, before.albums);
    const fetchedAlbums = await mapLimit(albumPlan.fetch, PARALLEL, (id) => c.getAlbum(id));
    const albumById = new Map([...albumPlan.keep, ...fetchedAlbums.map((a) => [a.id, a] as const)]);

    const artists = await c.getArtists();

    const lists = await c.getPlaylists();
    const playlistPlan = C.planPlaylists(lists, before.playlists);
    const fetchedPlaylists = await mapLimit(playlistPlan.fetch, PARALLEL, (id) =>
      c.getPlaylist(id),
    );
    const playlistById = new Map([
      ...playlistPlan.keep,
      ...fetchedPlaylists.map((p) => [p.id, p] as const),
    ]);

    if (storeKey.value !== key) return; // logged out or switched user meanwhile
    catalog.value = {
      albums: list.map((a) => albumById.get(a.id)).filter((a) => a !== undefined),
      artists,
      playlists: lists.map((p) => playlistById.get(p.id)).filter((p) => p !== undefined),
      favorites: catalog.value.favorites, // kept current by the favorites store
      syncedAt: Date.now(),
    };
    save(true);
    reportReachable(true);
    if (fetchedAlbums.length) void followAlbums(fetchedAlbums);
  } catch (e) {
    if (e instanceof ApiError && e.kind === "network") reportReachable(false);
    lastError.value = e instanceof Error ? e.message : String(e);
  } finally {
    syncing.value = false;
  }
}

watch(online, (on) => on && void syncCatalog());
setInterval(() => void syncCatalog(), SYNC_EVERY_MS);

export function useCatalog() {
  return {
    catalog,
    syncing,
    lastError,
    enabled: computed(() => storeKey.value !== undefined),
  };
}
