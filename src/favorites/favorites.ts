// Favorites: songs and albums the user starred on the server.
// Framework-agnostic and immutable. The server's list (`getStarred2`) plus this device's
// unsent changes (src/offline/pending.ts) give what the app shows.

import type { Album, Song } from "@/api";

export type FavoriteKind = "song" | "album";

/** Each item carries its `starred` date. */
export interface Favorites {
  song: Song[];
  album: Album[];
  /** Song ids in the user's order (the order playlist, see `orderSongs`). */
  order?: string[];
}

/** One change of a favorite: the payload of a pending "star" action. */
export interface StarChange {
  kind: FavoriteKind;
  /** The item itself, so a favorite added offline can be listed before the server has it. */
  item: Song | Album;
  on: boolean;
  /** Epoch milliseconds. */
  at: number;
}

export const emptyFavorites = (): Favorites => ({ song: [], album: [] });

/** Pending-action key: later changes of the same item replace earlier ones. */
export const starKey = (kind: FavoriteKind, id: string) => `star:${kind}:${id}`;

export const itemName = (item: Song | Album) => ("title" in item ? item.title : item.name);

/** Favorites with one change applied; a new favorite goes first. */
export function applyChange(f: Favorites, change: StarChange): Favorites {
  const { kind, item, on, at } = change;
  const rest = (f[kind] as (Song | Album)[]).filter((x) => x.id !== item.id);
  const list = on ? [{ ...item, starred: new Date(at).toISOString() }, ...rest] : rest;
  return { ...f, [kind]: list };
}

export function withChanges(f: Favorites, changes: readonly StarChange[]): Favorites {
  return changes.reduce(applyChange, f);
}

/** Keys (`starKey`) of all favorites, for quick "is it a favorite?" checks. */
export function favoriteKeys(f: Favorites): Set<string> {
  return new Set([
    ...f.song.map((s) => starKey("song", s.id)),
    ...f.album.map((a) => starKey("album", a.id)),
  ]);
}

const starredAt = (x: { starred?: string }) => x.starred ?? "";

/** Newest favorite first. */
export function byStarred<T extends { starred?: string }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => starredAt(b).localeCompare(starredAt(a)));
}

/** Song ids after moving the song at `from` to `to`. */
export function moveId(ids: readonly string[], from: number, to: number): string[] {
  const next = [...ids];
  const [id] = next.splice(from, 1);
  if (id !== undefined) next.splice(to, 0, id);
  return next;
}

/**
 * Favorite songs in the user's order (`order`: song ids, from the order playlist). Songs
 * not in it yet (starred since the last reorder, or elsewhere) go first, newest first.
 */
export function orderSongs(songs: readonly Song[], order: readonly string[]): Song[] {
  const pos = new Map(order.map((id, i) => [id, i]));
  const unplaced = byStarred(songs.filter((s) => !pos.has(s.id)));
  const placed = songs.filter((s) => pos.has(s.id)).sort((a, b) => pos.get(a.id)! - pos.get(b.id)!);
  return [...unplaced, ...placed];
}
