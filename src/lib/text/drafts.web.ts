const DB_NAME = "everything-local";
const DB_VERSION = 3;
const STORES = ["kv", "favorites", "recents", "projects", "files", "pdfSessions", "pdfBlobs"];

type DraftRecord = { text: string; updatedAt: number };

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  if (!dbPromise) {
    dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          for (const name of STORES) {
            if (!db.objectStoreNames.contains(name)) db.createObjectStore(name);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  return dbPromise;
}

export async function loadDraft(id: string): Promise<DraftRecord | null> {
  const key = `draft:${id}`;
  const db = await openDb();
  if (db) {
    try {
      const rec = await new Promise<unknown>((resolve) => {
        const tx = db.transaction("kv", "readonly");
        const req = tx.objectStore("kv").get(key);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      });
      if (rec && typeof (rec as DraftRecord).text === "string") return rec as DraftRecord;
    } catch {
      // Fallback below
    }
  }
  try {
    const raw = window.localStorage.getItem(`ek:${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DraftRecord;
    return typeof parsed?.text === "string" ? parsed : null;
  } catch {
    return null;
  }
}

export async function saveDraft(id: string, text: string): Promise<void> {
  const key = `draft:${id}`;
  const value: DraftRecord = { text, updatedAt: Date.now() };
  const db = await openDb();
  if (db) {
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction("kv", "readwrite");
        tx.objectStore("kv").put(value, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      return;
    } catch {
      // Fallback below
    }
  }
  try {
    window.localStorage.setItem(`ek:${key}`, JSON.stringify(value));
  } catch {}
}
