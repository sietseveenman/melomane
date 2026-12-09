// Minimal promise wrapper around IndexedDB: one database, key-value object stores.

export interface Db {
  get<T>(store: string, key: IDBValidKey): Promise<T | undefined>;
  getAll<T>(store: string): Promise<T[]>;
  put(store: string, key: IDBValidKey, value: unknown): Promise<void>;
  delete(store: string, key: IDBValidKey): Promise<void>;
}

const done = <T>(req: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

/** Open `name`, creating any of `stores` that don't exist yet (bump `version` to add one). */
export async function openDb(name: string, version: number, stores: string[]): Promise<Db> {
  const req = indexedDB.open(name, version);
  req.onupgradeneeded = () => {
    for (const s of stores) {
      if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s);
    }
  };
  const db = await done(req);

  const run = <T>(
    store: string,
    mode: IDBTransactionMode,
    fn: (s: IDBObjectStore) => IDBRequest<T>,
  ) => done(fn(db.transaction(store, mode).objectStore(store)));

  return {
    get: <T>(store: string, key: IDBValidKey) =>
      run(store, "readonly", (s) => s.get(key)) as Promise<T | undefined>,
    getAll: <T>(store: string) => run(store, "readonly", (s) => s.getAll()) as Promise<T[]>,
    async put(store, key, value) {
      await run(store, "readwrite", (s) => s.put(value, key));
    },
    async delete(store, key) {
      await run(store, "readwrite", (s) => s.delete(key));
    },
  };
}
