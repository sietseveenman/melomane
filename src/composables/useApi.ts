// Load data from the API for a view. Re-runs when reactive values read in `key` change,
// aborts the previous request, and caches results in memory per key so going back to
// a page is instant. The cache lives until reload or logout: the library rarely changes,
// and the catalog sync (later) replaces this anyway.
//
// The cache is reactive per key: `setCached` (e.g. after editing a playlist) updates
// every view showing that key, and `invalidate` makes them refetch.

import { ref, shallowReactive, shallowRef, watch, type Ref, type ShallowRef } from "vue";
import { ApiError, type SubsonicClient } from "@/api";
import { describeError } from "@/errors";
import { reportReachable, useNetwork } from "@/stores/network";
import { useSession } from "@/stores/session";

const cache = shallowReactive(new Map<string, unknown>());

const session = useSession();
const { client } = session;
const { online } = useNetwork();
watch(client, () => cache.clear());

/**
 * Answers keys while offline (the local catalog, src/stores/catalog.ts), and is told
 * about fresh server data so it stays current. Registered by the catalog store.
 */
export interface OfflineSource {
  answer(key: string): unknown;
  remember(key: string, value: unknown): void;
}
let offline: OfflineSource | undefined;
export function setOfflineSource(source: OfflineSource) {
  offline = source;
}

export const NOT_OFFLINE = "Not available offline.";

const isNetworkError = (e: unknown) => e instanceof ApiError && e.kind === "network";

export interface ApiResult<T> {
  data: ShallowRef<T | undefined>;
  error: Ref<string | undefined>;
  loading: Ref<boolean>;
  reload(): void;
}

export function useApi<T>(
  /** Cache key; return undefined to skip loading (e.g. an empty search). */
  key: () => string | undefined,
  load: (client: SubsonicClient, signal: AbortSignal) => Promise<T>,
): ApiResult<T> {
  const data = shallowRef<T>();
  const error = ref<string>();
  const loading = ref(false);
  const bump = ref(0);

  watch(
    () => {
      const k = key();
      // Offline, the local catalog answers; reading it here re-runs this watcher when
      // the catalog loads or changes.
      const off = !online.value;
      const local = off && k ? offline?.answer(k) : undefined;
      // Reading the entry subscribes to it: setCached/invalidate re-run this watcher.
      return [k, client.value, k ? cache.get(k) : undefined, bump.value, off, local] as const;
    },
    ([k, c, hit, , off, local], _, onCleanup) => {
      error.value = undefined;
      if (!k || !c) {
        data.value = undefined;
        loading.value = false;
        return;
      }
      if (hit !== undefined) {
        data.value = hit as T;
        loading.value = false;
        return;
      }
      if (off) {
        // Not cached in memory: going back online loads fresh data.
        data.value = local as T | undefined;
        loading.value = false;
        if (local === undefined) error.value = NOT_OFFLINE;
        return;
      }
      const ctrl = new AbortController();
      onCleanup(() => ctrl.abort());
      data.value = undefined; // don't show the previous page's data while loading
      loading.value = true;
      load(c, ctrl.signal)
        .then((d) => {
          if (ctrl.signal.aborted) return;
          reportReachable(true);
          offline?.remember(k, d);
          cache.set(k, d); // re-runs this watcher with the hit
        })
        .catch((e: unknown) => {
          if (e instanceof ApiError && e.kind === "aborted") return;
          if (e instanceof ApiError && e.isAuthError) session.logout();
          // Unreachable: going offline re-runs this watcher, which then asks the catalog.
          if (isNetworkError(e)) reportReachable(false);
          error.value = describeError(e);
          loading.value = false;
        });
    },
    { immediate: true },
  );

  return {
    data,
    error,
    loading,
    reload() {
      const k = key();
      if (k) cache.delete(k);
      bump.value++;
    },
  };
}

/** Fetch through the cache outside a component (e.g. from a menu action). */
export async function cached<T>(
  key: string,
  load: (client: SubsonicClient) => Promise<T>,
): Promise<T> {
  if (cache.has(key)) return cache.get(key) as T;
  const c = client.value;
  if (!c) throw new Error("Not logged in.");
  const local = () => {
    const l = offline?.answer(key);
    if (l === undefined) throw new Error(NOT_OFFLINE);
    return l as T;
  };
  if (!online.value) return local();
  try {
    const d = await load(c);
    reportReachable(true);
    offline?.remember(key, d);
    cache.set(key, d);
    return d;
  } catch (e) {
    if (!isNetworkError(e)) throw e;
    reportReachable(false);
    return local();
  }
}

/** Read a cached value without loading it. */
export function peekCached<T>(key: string): T | undefined {
  return cache.get(key) as T | undefined;
}

/** Replace a cached value; views showing it update. */
export function setCached<T>(key: string, value: T) {
  offline?.remember(key, value);
  cache.set(key, value);
}

/** Drop a cached value; views showing it refetch. */
export function invalidate(key: string) {
  cache.delete(key);
}
