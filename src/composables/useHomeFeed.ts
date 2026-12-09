// Data for Home's CRT display (src/components/home/CrtLog.vue): recently played on this
// device and recommended albums: random picks, leaving out the albums of the ~20 most
// recent plays. Offline the picks come from albums with downloaded songs.
import { computed, ref } from "vue";
import type { Album, AlbumWithSongs, Playlist } from "@/api";
import { useApi } from "@/composables/useApi";
import { useCatalog } from "@/stores/catalog";
import { useDownloads } from "@/stores/downloads";
import { useHistory } from "@/stores/history";
import { useNetwork } from "@/stores/network";
import { playAlbum, playPlaylist } from "@/stores/playback";

export interface FeedItem {
  key: string;
  cover?: string;
  title: string;
  sub: string;
  /** Recently played: when (epoch ms). */
  at?: number;
  /** Recommended: the album's year. */
  year?: number;
  kind: "album" | "playlist";
  /** Recommended items link to their album; recent ones play when chosen. */
  to?: string;
  play: () => void;
}

export function useHomeFeed(playlists: () => Playlist[] | undefined) {
  const { recent, recentAlbumIds } = useHistory();

  const recentItems = computed<FeedItem[]>(() =>
    recent.value.map(({ songId, title, at, context: c }) => {
      const from =
        c.kind === "album"
          ? [c.artist, c.name].filter(Boolean).join(" · ")
          : (playlists()?.find((p) => p.id === c.id)?.name ?? c.name);
      return {
        key: songId,
        cover: c.coverArt,
        title: title ?? c.name,
        sub: title ? from : c.kind === "album" ? (c.artist ?? "") : "Playlist",
        at,
        kind: c.kind,
        play: () => (c.kind === "album" ? playAlbum(c.id, songId) : playPlaylist(c.id, songId)),
      };
    }),
  );

  const random = useApi<AlbumWithSongs[]>(
    () => "home:random",
    (c, signal) => c.getAlbumList2({ type: "random", size: 30 }, { signal }),
  );
  // Offline: shuffled downloaded albums; reshuffling draws a new order.
  const { online } = useNetwork();
  const { catalog } = useCatalog();
  const { isStored } = useDownloads();
  const seed = ref(0);
  const offlinePicks = computed<Album[]>(() => {
    void seed.value;
    const stored = catalog.value.albums.filter((a) => a.song?.some((s) => isStored(s.id)));
    return stored
      .map((a) => ({ a, k: Math.random() }))
      .sort((x, y) => x.k - y.k)
      .map(({ a }) => a);
  });

  const recommended = computed<FeedItem[]>(() => {
    const skip = recentAlbumIds();
    const pool: Album[] = online.value ? (random.data.value ?? []) : offlinePicks.value;
    const fresh = pool.filter((a) => !skip.has(a.id));
    // A small library may have nothing left that wasn't just played: show what there is.
    return (fresh.length ? fresh : pool).slice(0, 20).map((a) => ({
      key: a.id,
      cover: a.coverArt,
      title: a.name,
      sub: a.artist ?? "",
      year: a.year,
      kind: "album" as const,
      to: `/album/${a.id}`,
      play: () => playAlbum(a.id),
    }));
  });

  function reshuffle() {
    if (online.value) random.reload();
    else seed.value++;
  }

  return { recentItems, recommended, reshuffle };
}

/** "NOW", "12M", "3H", "2D", "5W". */
export function ago(at: number, now = Date.now()): string {
  const min = Math.floor((now - at) / 60_000);
  if (min < 1) return "NOW";
  if (min < 60) return `${min}M`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h}H`;
  const d = Math.floor(h / 24);
  return d < 14 ? `${d}D` : `${Math.floor(d / 7)}W`;
}

/** "05:49". */
export function clock(at: number): string {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export const pad2 = (n: number) => String(n).padStart(2, "0");
