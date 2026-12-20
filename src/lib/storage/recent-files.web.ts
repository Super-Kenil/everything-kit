import { useEffect, useState } from "react";
import { detectFile } from "@/lib/files/detect";
import { getStore } from "./idb";
import { Observable } from "./observable";
import { loadPreferences, preferences } from "./preferences";

export interface StoredRecentFile {
  id: string;
  name: string;
  size: number;
  type: string;
  kind: string;
  format: string;
  toolId: string;
  openedAt: number;
  thumb?: Blob;
  blob?: Blob;
}

export const recentFiles = new Observable<StoredRecentFile[]>([]);
let loaded = false;

const sortNewest = (list: StoredRecentFile[]) => [...list].sort((a, b) => b.openedAt - a.openedAt);

export async function loadRecentFiles(): Promise<StoredRecentFile[]> {
  try {
    const items = await (await getStore()).getAll<StoredRecentFile>("files");
    recentFiles.set(sortNewest(items.filter((x) => x && typeof x.id === "string")));
  } catch {
    recentFiles.set([]);
  }
  loaded = true;
  return recentFiles.get();
}

export function ensureRecentFilesLoaded() {
  if (!loaded) void loadRecentFiles();
}

async function makeThumb(file: File, kind: string): Promise<Blob | undefined> {
  if (kind !== "image" || typeof createImageBitmap === "undefined" || file.size > 0x3c00000) return undefined;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 240 / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const c = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(w, h) : Object.assign(document.createElement("canvas"), { width: w, height: h });
    const ctx = c.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
    ctx?.drawImage(bmp, 0, 0, w, h);
    bmp.close();
    return "convertToBlob" in c
      ? await c.convertToBlob({ type: "image/jpeg", quality: 0.72 })
      : await new Promise<Blob | undefined>((res) => c.toBlob((b) => res(b ?? undefined), "image/jpeg", 0.72));
  } catch {
    return undefined;
  }
}

export async function recordRecentFiles(files: File[], toolId: string) {
  if (!files.length) return;
  if (!loaded) await loadRecentFiles();
  const prefs = (await loadPreferences().catch(() => preferences.get())) ?? preferences.get();
  if (!prefs.rememberFiles) return;

  const store = await getStore();
  let ts = Math.max(Date.now(), (recentFiles.get()[0]?.openedAt ?? 0) + 1);
  const incoming: StoredRecentFile[] = [];

  for (const file of files.slice(0, 12)) {
    const detected = await detectFile(file).catch(() => null);
    const kind = detected?.kind ?? "unknown";
    const id = `${file.name}:${file.size}:${file.lastModified}`;
    incoming.push({
      id,
      name: file.name,
      size: file.size,
      type: file.type,
      kind,
      format: detected?.format ?? "",
      toolId,
      openedAt: ts++,
      thumb: await makeThumb(file, kind),
      blob: prefs.keepFileCopies && file.size <= 0x1900000 ? file : undefined,
    });
  }

  const seenIds = new Set(incoming.map((f) => f.id));
  const merged = sortNewest([...incoming, ...recentFiles.get().filter((f) => !seenIds.has(f.id))]);
  recentFiles.set(merged.slice(0, 24));
  await Promise.all(incoming.map((item) => store.put("files", item.id, item)));
  await Promise.all(merged.slice(24).map((item) => store.delete("files", item.id)));
}

export async function removeRecentFile(id: string) {
  recentFiles.set(recentFiles.get().filter((f) => f.id !== id));
  await (await getStore()).delete("files", id);
}

export async function clearRecentFiles() {
  recentFiles.set([]);
  await (await getStore()).clear("files");
}

export function useStoredRecentFiles(): StoredRecentFile[] {
  const [items, setItems] = useState<StoredRecentFile[]>(() => recentFiles.get());
  useEffect(() => {
    ensureRecentFilesLoaded();
    setItems(recentFiles.get());
    return recentFiles.subscribe(() => setItems(recentFiles.get()));
  }, []);
  return items;
}

export async function dropFileCopies() {
  const store = await getStore();
  const stripped = recentFiles.get().map((f) => ({ ...f, blob: undefined }));
  recentFiles.set(stripped);
  await Promise.all(stripped.map((item) => store.put("files", item.id, item)));
}
