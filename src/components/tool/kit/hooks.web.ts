"use client";

import type React from "react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

let encodeSupportCache: Map<string, Promise<boolean>> | null = null;

export function isMac(): boolean {
  if (typeof navigator === "undefined") return true;
  const plat = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform || navigator.platform;
  return /mac|iphone|ipad|ipod/i.test(plat || navigator.userAgent);
}

const noopSubscribe = () => () => {};

export function useIsMac(): boolean {
  return useSyncExternalStore(noopSubscribe, isMac, () => true);
}

export function canEncode(mime: string): Promise<boolean> {
  let cached = (encodeSupportCache ??= new Map()).get(mime);
  if (!cached) {
    cached = new Promise((resolve) => {
      try {
        const c = document.createElement("canvas");
        c.width = c.height = 2;
        c.getContext("2d")?.fillRect(0, 0, 2, 2);
        c.toBlob((blob) => resolve(!!blob && blob.type === mime), mime, 0.8);
      } catch {
        resolve(false);
      }
    });
    encodeSupportCache.set(mime, cached);
  }
  return cached;
}

export function deviceMemoryGB(): number {
  return (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
}

export function hasFileSystemAccess(): boolean {
  return "showOpenFilePicker" in window;
}

export function hasOffscreenCanvas(): boolean {
  return typeof OffscreenCanvas !== "undefined" && typeof OffscreenCanvas.prototype.convertToBlob === "function";
}

const MAC_KEY_LABELS: Record<string, string> = {
  mod: "⌘",
  shift: "⇧",
  alt: "⌥",
  ctrl: "⌃",
  enter: "↵",
  esc: "Esc",
  backspace: "⌫",
  delete: "⌦",
  up: "↑",
  down: "↓",
  left: "←",
  right: "→",
};

const WIN_KEY_LABELS: Record<string, string> = {
  mod: "Ctrl",
  shift: "Shift",
  alt: "Alt",
  ctrl: "Ctrl",
  enter: "Enter",
  esc: "Esc",
  backspace: "Backspace",
  delete: "Del",
  up: "↑",
  down: "↓",
  left: "←",
  right: "→",
};

export function formatShortcut(combo: string, mac = isMac()): string[] {
  const table = mac ? MAC_KEY_LABELS : WIN_KEY_LABELS;
  return combo
    .split("+")
    .map((part) => table[part] ?? (part.length === 1 ? part.toUpperCase() : part[0].toUpperCase() + part.slice(1)));
}

export function useIsDesktop(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mql = window.matchMedia("(min-width: 768px)");
      mql.addEventListener("change", cb);
      return () => mql.removeEventListener("change", cb);
    },
    () => window.matchMedia("(min-width: 768px)").matches,
    () => true
  );
}

export function useDebounced<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(id);
  }, [value, delayMs]);
  return debounced;
}

export function useAsync<T>(fn: ((signal: AbortSignal) => Promise<T>) | null, deps: React.DependencyList) {
  const [state, setState] = useState<
    | { status: "idle" }
    | { status: "loading"; prev?: T }
    | { status: "done"; value: T }
    | { status: "error"; error: unknown }
  >({ status: "idle" });
  const prevRef = useRef<T | undefined>(undefined);

  useEffect(() => {
    if (!fn) {
      setState({ status: "idle" });
      return;
    }
    const ac = new AbortController();
    setState({ status: "loading", prev: prevRef.current });
    fn(ac.signal).then(
      (value) => {
        if (!ac.signal.aborted) {
          prevRef.current = value;
          setState({ status: "done", value });
        }
      },
      (error) => {
        if (!ac.signal.aborted && (error as { name?: string })?.name !== "AbortError") {
          setState({ status: "error", error });
        }
      }
    );
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return state;
}

export function useObjectUrl(blob: Blob | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) {
      setUrl(null);
      return;
    }
    const nextUrl = URL.createObjectURL(blob);
    setUrl(nextUrl);
    return () => URL.revokeObjectURL(nextUrl);
  }, [blob]);
  return url;
}

const KEY_ALIASES: Record<string, string[]> = {
  esc: ["escape"],
  up: ["arrowup"],
  down: ["arrowdown"],
  left: ["arrowleft"],
  right: ["arrowright"],
  delete: ["delete"],
  backspace: ["backspace"],
  space: [" "],
  plus: ["+", "="],
  minus: ["-", "_"],
};

function matchesHotkey(e: KeyboardEvent, combo: string): boolean {
  const parts = combo.toLowerCase().split("+");
  const key = parts[parts.length - 1];
  const wantMod = parts.includes("mod");
  const wantShift = parts.includes("shift");
  const wantAlt = parts.includes("alt");
  const hasMod = isMac() ? e.metaKey : e.ctrlKey;
  if (wantMod !== hasMod || wantShift !== e.shiftKey || wantAlt !== e.altKey) return false;
  const pressed = e.key.toLowerCase();
  if (pressed === key || KEY_ALIASES[key]?.includes(pressed)) return true;
  if (key.length === 1 && e.code) {
    if (/[a-z]/.test(key) && e.code === `Key${key.toUpperCase()}`) return true;
    if (/[0-9]/.test(key) && e.code === `Digit${key}`) return true;
  }
  return false;
}

function isEditableTarget(el: EventTarget | null): boolean {
  if (!el || !(el instanceof HTMLElement)) return false;
  if (el.tagName === "TEXTAREA" || el.isContentEditable) return true;
  if (el.tagName === "INPUT") {
    const type = (el as HTMLInputElement).type;
    return !["checkbox", "radio", "range", "button", "submit", "color", "file"].includes(type);
  }
  return el.tagName === "SELECT";
}

export function useHotkey(
  combos: string | string[],
  handler: (e: KeyboardEvent) => void,
  options: { enabled?: boolean; preventDefault?: boolean; allowInInputs?: boolean } = {}
) {
  const ref = useRef(handler);
  ref.current = handler;
  const spec = (Array.isArray(combos) ? combos : [combos]).join("|");
  const { enabled = true, preventDefault = true, allowInInputs } = options;

  useEffect(() => {
    if (!enabled) return;
    const list = spec.split("|");
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      for (const combo of list) {
        if (matchesHotkey(e, combo)) {
          if (!(allowInInputs ?? combo.includes("mod")) && isEditableTarget(e.target)) return;
          if (preventDefault) e.preventDefault();
          ref.current(e);
          return;
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [spec, enabled, allowInInputs, preventDefault]);
}

export function useHistory<T>(initial: T) {
  const [present, setPresent] = useState(initial);
  const currentRef = useRef(initial);
  const committedRef = useRef(initial);
  const undoStack = useRef<T[]>([]);
  const redoStack = useRef<T[]>([]);
  const [, bump] = useState(0);

  const commit = useCallback(() => {
    if (currentRef.current !== committedRef.current) {
      undoStack.current.push(committedRef.current);
      if (undoStack.current.length > 100) undoStack.current.shift();
      redoStack.current = [];
      committedRef.current = currentRef.current;
      bump((n) => n + 1);
    }
  }, []);

  const set = useCallback(
    (next: T | ((prev: T) => T), shouldCommit = false) => {
      const value = typeof next === "function" ? (next as (prev: T) => T)(currentRef.current) : next;
      currentRef.current = value;
      setPresent(value);
      if (shouldCommit) commit();
    },
    [commit]
  );

  const undo = useCallback(() => {
    commit();
    const prev = undoStack.current.pop();
    if (prev !== undefined) {
      redoStack.current.push(committedRef.current);
      committedRef.current = prev;
      currentRef.current = prev;
      setPresent(prev);
    }
  }, [commit]);

  const redo = useCallback(() => {
    const next = redoStack.current.pop();
    if (next !== undefined) {
      undoStack.current.push(committedRef.current);
      committedRef.current = next;
      currentRef.current = next;
      setPresent(next);
    }
  }, []);

  const reset = useCallback((value: T) => {
    undoStack.current = [];
    redoStack.current = [];
    committedRef.current = value;
    currentRef.current = value;
    setPresent(value);
  }, []);

  return {
    present,
    get: () => currentRef.current,
    set,
    commit,
    undo,
    redo,
    reset,
    canUndo: undoStack.current.length > 0 || currentRef.current !== committedRef.current,
    canRedo: redoStack.current.length > 0,
  };
}
