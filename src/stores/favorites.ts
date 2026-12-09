// Favorites: songs and albums starred on the server, per user.
//
// What the app shows is the server's list plus this device's unsent changes, so a toggle
// shows at once, also offline; changes go out through the pending actions (last write
// wins). Read favorites from here, never from an item's own `starred`: cached albums and
// songs carry the date from when they were fetched.
//
// The song order lives in a hidden playlist of the user's (FAVORITES_ORDER_PLAYLIST),
// created on the first reorder. Reordering is online only, like playlist editing; writes
// run one after another, and a failed one reloads the server's order.
//
// The list is fetched on start, when back online, when the page is shown again (another
// device may have changed it) and every 30 minutes. Personal devices keep it in the
// catalog for offline use.

import { computed, shallowRef, watch } from "vue";
import {
  type Album,
  FAVORITES_ORDER_PLAYLIST,
  type Id,
  type Song,
  type SubsonicClient,
} from "@/api";
import { describeError } from "@/errors";
import * as F from "@/favorites";
import { rememberFavorites, useCatalog } from "./catalog";
import { useNetwork } from "./network";
import { enqueue, registerAction, usePending } from "./pending";
import { useSession } from "./session";
import { toast } from "./toast";

const REFRESH_EVERY_MS = 30 * 60_000;
const ORDER_COMMENT = "The order of your favorites in melomane. Edits here are overwritten.";

const { client } = useSession();
const { online } = useNetwork();
const { pending } = usePending();
const { catalog } = useCatalog();

/** The server's list, as last fetched (or stored in the catalog). */
const server = shallowRef<F.Favorites>(F.emptyFavorites());
/** Fetched from the server since login; until then the catalog's copy is used. */
let fetched = false;
/** Bumped when a change reaches the server: a list fetched before that is outdated. */
let generation = 0;
/** The order playlist, once found or created. */
let orderId: Id | undefined;

watch(client, () => {
  server.value = F.emptyFavorites();
  fetched = false;
  orderId = undefined;
});
watch(
  () => catalog.value.favorites,
  (stored) => {
    if (stored && !fetched) server.value = stored;
  },
  { immediate: true },
);

function setServer(f: F.Favorites) {
  server.value = f;
  rememberFavorites(f);
}

async function fetchOrder(c: SubsonicClient): Promise<string[]> {
  const p = await c.getHiddenPlaylist(FAVORITES_ORDER_PLAYLIST);
  orderId = p?.id;
  if (!p) return [];
  return ((await c.getPlaylist(p.id)).entry ?? []).map((s) => s.id);
}

export async function refreshFavorites() {
  const c = client.value;
  if (!c || !online.value) return;
  const gen = generation;
  try {
    const [{ song, album }, order] = await Promise.all([c.getStarred2(), fetchOrder(c)]);
    if (client.value !== c || gen !== generation) return;
    fetched = true;
    setServer({ song, album, order });
  } catch {
    // Keep showing what we have.
  }
}

watch([client, online], () => void refreshFavorites(), { immediate: true });
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") void refreshFavorites();
});
setInterval(() => void refreshFavorites(), REFRESH_EVERY_MS);

registerAction<F.StarChange>("star", {
  send: (c, { kind, item, on }) =>
    on ? c.star({ kind, id: item.id }) : c.unstar({ kind, id: item.id }),
  sent(change) {
    generation++;
    setServer(F.applyChange(server.value, change));
  },
  describe: ({ item }) => `the favorite “${F.itemName(item)}”`,
});

const changes = computed(() =>
  pending.value.filter((a) => a.type === "star").map((a) => a.payload as F.StarChange),
);
const favorites = computed(() => F.withChanges(server.value, changes.value));
const keys = computed(() => F.favoriteKeys(favorites.value));
/** Favorite songs in the user's order. */
const songs = computed(() => F.orderSongs(favorites.value.song, server.value.order ?? []));
/** Favorite albums, newest favorite first. */
const albums = computed(() => F.byStarred(favorites.value.album));

export function isFavorite(kind: F.FavoriteKind, id: string): boolean {
  return keys.value.has(F.starKey(kind, id));
}

export function setFavorite(kind: F.FavoriteKind, item: Song | Album, on: boolean) {
  enqueue<F.StarChange>("star", F.starKey(kind, item.id), { kind, item, on, at: Date.now() });
  if (!online.value) toast("Offline · saved on this device, syncs when back online", 3000);
}

export function toggleFavorite(kind: F.FavoriteKind, item: Song | Album) {
  setFavorite(kind, item, !isFavorite(kind, item.id));
}

// --- Order --------------------------------------------------------------------------

let writing: Promise<void> = Promise.resolve();

async function writeOrder(c: SubsonicClient, ids: readonly string[]) {
  // Not known yet (no refresh since login): look first, so it isn't created twice.
  if (!orderId) orderId = (await c.getHiddenPlaylist(FAVORITES_ORDER_PLAYLIST))?.id;
  if (orderId) {
    await c.replacePlaylistSongs(orderId, ids);
    return;
  }
  const created = await c.createPlaylist(FAVORITES_ORDER_PLAYLIST, ids);
  // Plain Subsonic servers don't return the playlist: find it.
  orderId = created?.id ?? (await c.getHiddenPlaylist(FAVORITES_ORDER_PLAYLIST))?.id;
  if (orderId) await c.updatePlaylist(orderId, { comment: ORDER_COMMENT, public: false });
}

/** Move the favorite song at `from` to `to` (positions in `songs`). */
export function moveFavorite(from: number, to: number) {
  const c = client.value;
  if (!c) return;
  if (!online.value) {
    toast("Offline · reordering needs a connection", 3000);
    return;
  }
  const ids = F.moveId(
    songs.value.map((s) => s.id),
    from,
    to,
  );
  generation++;
  setServer({ ...server.value, order: ids });
  writing = writing.then(async () => {
    try {
      await writeOrder(c, ids);
      generation++; // a refresh that started during the write read the old order
    } catch (e) {
      toast(`Couldn't save the order: ${describeError(e)}`, 5000);
      generation++;
      await refreshFavorites();
    }
  });
}

export function useFavorites() {
  return { favorites, songs, albums };
}
