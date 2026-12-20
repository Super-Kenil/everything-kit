import { useCallback, useSyncExternalStore } from "react";
import { One, setUserScheme } from "one";
import { site } from "@/lib/site";

type Listener = () => void;
const listeners = new Map<string, Set<Listener>>();
const cache = new Map<string, { raw: string | null; value: unknown }>();

const k = (key: string) => site.storagePrefix + key;

const read = <T,>(key: string, fallback: T): T => {
  let raw: string | null = null;
  try {
    raw = One.Storage.getItem(k(key));
  } catch {
    raw = null;
  }
  const hit = cache.get(key);
  if (hit && hit.raw === raw) return hit.value as T;
  let value: T = fallback;
  if (raw != null) {
    try {
      value = JSON.parse(raw) as T;
    } catch {
      value = fallback;
    }
  }
  cache.set(key, { raw, value });
  return value;
};

const write = <T,>(key: string, value: T) => {
  const raw = JSON.stringify(value);
  try {
    One.Storage.setItem(k(key), raw);
  } catch {}
  cache.set(key, { raw, value });
  listeners.get(key)?.forEach((l) => l());
};

const subscribe = (key: string) => (l: Listener) => {
  if (!listeners.has(key)) listeners.set(key, new Set());
  listeners.get(key)!.add(l);
  return () => {
    listeners.get(key)?.delete(l);
  };
};

const subs = new Map<string, (l: Listener) => () => void>();
const getSub = (key: string) => {
  if (!subs.has(key)) subs.set(key, subscribe(key));
  return subs.get(key)!;
};

export function useStored<T>(key: string, fallback: T) {
  const value = useSyncExternalStore(
    getSub(key),
    () => read(key, fallback),
    () => fallback,
  );
  const set = useCallback(
    (v: T | ((prev: T) => T)) => {
      const prev = read(key, fallback);
      write(key, typeof v === "function" ? (v as (p: T) => T)(prev) : v);
    },
    [key, fallback],
  );
  return [value, set] as const;
}

const EMPTY: string[] = [];
const EMPTY_RECENT: RecentTool[] = [];
const EMPTY_FILES: RecentFile[] = [];

export type RecentTool = { slug: string; at: number };
export type RecentFile = { name: string; size: number; type: string; at: number; thumb?: string; tool?: string };

export const useFavorites = () => {
  const [favs, setFavs] = useStored<string[]>("favorites", EMPTY);
  const toggle = useCallback(
    (slug: string) => setFavs((p) => (p.includes(slug) ? p.filter((s) => s !== slug) : [slug, ...p])),
    [setFavs],
  );
  return { favs, toggle, isFav: (slug: string) => favs.includes(slug), clear: () => setFavs([]) };
};

export const useRecentTools = () => {
  const [recent, setRecent] = useStored<RecentTool[]>("recent-tools", EMPTY_RECENT);
  const push = useCallback(
    (slug: string) => setRecent((p) => [{ slug, at: Date.now() }, ...p.filter((r) => r.slug !== slug)].slice(0, 24)),
    [setRecent],
  );
  return { recent, push, clear: () => setRecent([]) };
};

export const useRecentFiles = () => {
  const [files, setFiles] = useStored<RecentFile[]>("recent-files", EMPTY_FILES);
  const push = useCallback(
    (f: RecentFile) =>
      setFiles((p) => [f, ...p.filter((x) => !(x.name === f.name && x.size === f.size))].slice(0, 12)),
    [setFiles],
  );
  return { files, push, clear: () => setFiles([]) };
};

export type ThemePref = "light" | "dark" | "system";

export const applyTheme = (pref: ThemePref) => {
  try {
    setUserScheme(pref);
  } catch {}
};

export const useTheme = () => {
  const [pref, setPref] = useStored<ThemePref>("theme", "system");
  const set = useCallback(
    (p: ThemePref) => {
      setPref(p);
      applyTheme(p);
    },
    [setPref],
  );
  return { pref, set };
};

export const formatBytes = (n: number) => {
  if (!Number.isFinite(n)) return "—";
  const u = ["B", "KB", "MB", "GB"];
  let i = 0;
  while (n >= 1024 && i < u.length - 1) {
    n /= 1024;
    i++;
  }
  return `${n.toFixed(i === 0 ? 0 : n < 10 ? 2 : 1)} ${u[i]}`;
};

export const timeAgo = (t: number) => {
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  return `${d}d ago`;
};

export { EMPTY };
