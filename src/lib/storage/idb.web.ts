const STORE_NAMES = ["kv", "favorites", "recents", "projects", "files", "pdfSessions", "pdfBlobs"] as const;
export type LocalStoreName = (typeof STORE_NAMES)[number];

export interface LocalStore {
  readonly persistent: boolean;
  get<T = unknown>(store: LocalStoreName, key: IDBValidKey): Promise<T | undefined>;
  getAll<T = unknown>(store: LocalStoreName): Promise<T[]>;
  put(store: LocalStoreName, key: IDBValidKey, value: unknown): Promise<void>;
  delete(store: LocalStoreName, key: IDBValidKey): Promise<void>;
  clear(store: LocalStoreName): Promise<void>;
}

function reqPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new DOMException("AbortError", "AbortError"));
  });
}

class IdbStore implements LocalStore {
  readonly persistent = true;
  constructor(private db: IDBDatabase) {}

  get<T = unknown>(store: LocalStoreName, key: IDBValidKey): Promise<T | undefined> {
    const tx = this.db.transaction(store, "readonly");
    return reqPromise(tx.objectStore(store).get(key)) as Promise<T | undefined>;
  }

  getAll<T = unknown>(store: LocalStoreName): Promise<T[]> {
    const tx = this.db.transaction(store, "readonly");
    return reqPromise(tx.objectStore(store).getAll()) as Promise<T[]>;
  }

  async put(store: LocalStoreName, key: IDBValidKey, value: unknown): Promise<void> {
    const tx = this.db.transaction(store, "readwrite");
    tx.objectStore(store).put(value, key);
    await txDone(tx);
  }

  async delete(store: LocalStoreName, key: IDBValidKey): Promise<void> {
    const tx = this.db.transaction(store, "readwrite");
    tx.objectStore(store).delete(key);
    await txDone(tx);
  }

  async clear(store: LocalStoreName): Promise<void> {
    const tx = this.db.transaction(store, "readwrite");
    tx.objectStore(store).clear();
    await txDone(tx);
  }
}

class MemoryStore implements LocalStore {
  readonly persistent = false;
  private data = new Map<LocalStoreName, Map<IDBValidKey, unknown>>(STORE_NAMES.map((s) => [s, new Map()]));

  async get<T = unknown>(store: LocalStoreName, key: IDBValidKey): Promise<T | undefined> {
    return this.data.get(store)?.get(key) as T | undefined;
  }

  async getAll<T = unknown>(store: LocalStoreName): Promise<T[]> {
    return [...(this.data.get(store)?.values() ?? [])] as T[];
  }

  async put(store: LocalStoreName, key: IDBValidKey, value: unknown): Promise<void> {
    this.data.get(store)?.set(key, value);
  }

  async delete(store: LocalStoreName, key: IDBValidKey): Promise<void> {
    this.data.get(store)?.delete(key);
  }

  async clear(store: LocalStoreName): Promise<void> {
    this.data.get(store)?.clear();
  }
}

let storePromise: Promise<LocalStore> | null = null;

async function openStore(): Promise<LocalStore> {
  if (typeof indexedDB === "undefined") return new MemoryStore();
  try {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open("everything-local", 3);
      req.onupgradeneeded = () => {
        const d = req.result;
        for (const name of STORE_NAMES) {
          if (!d.objectStoreNames.contains(name)) d.createObjectStore(name);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return new IdbStore(db);
  } catch {
    return new MemoryStore();
  }
}

export function getStore(): Promise<LocalStore> {
  return (storePromise ??= openStore());
}

export async function clearAllLocalData(): Promise<void> {
  const store = await getStore();
  await Promise.all(STORE_NAMES.map((name) => store.clear(name)));
}

export async function estimateStorage() {
  if (typeof navigator === "undefined" || !navigator.storage?.estimate) return null;
  const est = await navigator.storage.estimate();
  const persisted = (await navigator.storage.persisted?.()) ?? false;
  return { usage: est.usage ?? 0, quota: est.quota ?? 0, persisted };
}
