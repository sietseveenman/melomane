// Where downloaded audio lives: files in OPFS (the origin
// private file system), played via object URLs. Browsers that can't write OPFS files
// from the page (no FileSystemFileHandle.createWritable, e.g. older Safari) store Blobs
// in IndexedDB.

import type { Db } from "./idb";

export interface AudioStore {
  put(id: string, blob: Blob): Promise<void>;
  get(id: string): Promise<Blob | undefined>;
  delete(id: string): Promise<void>;
}

/** Ids are used as file names; Subsonic ids are safe, but be strict anyway. */
const fileName = (id: string) => encodeURIComponent(id);

async function opfsStore(): Promise<AudioStore | undefined> {
  if (!navigator.storage?.getDirectory) return undefined;
  if (typeof FileSystemFileHandle === "undefined") return undefined;
  if (!("createWritable" in FileSystemFileHandle.prototype)) return undefined;
  const root = await navigator.storage.getDirectory();
  const dir = await root.getDirectoryHandle("audio", { create: true });
  return {
    async put(id, blob) {
      const handle = await dir.getFileHandle(fileName(id), { create: true });
      const writable = await handle.createWritable();
      await blob.stream().pipeTo(writable); // closes the writable
    },
    async get(id) {
      try {
        return await (await dir.getFileHandle(fileName(id))).getFile();
      } catch {
        return undefined;
      }
    },
    async delete(id) {
      await dir.removeEntry(fileName(id)).catch(() => {});
    },
  };
}

function idbStore(db: Db, store: string): AudioStore {
  return {
    put: (id, blob) => db.put(store, id, blob),
    get: (id) => db.get<Blob>(store, id),
    delete: (id) => db.delete(store, id),
  };
}

export async function createAudioStore(db: Db, fallbackStore: string): Promise<AudioStore> {
  try {
    const opfs = await opfsStore();
    if (opfs) return opfs;
  } catch {
    // OPFS unavailable (e.g. private browsing): fall through.
  }
  return idbStore(db, fallbackStore);
}
