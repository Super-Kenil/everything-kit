"use client";

import { useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
  prompt(): Promise<void>;
}

interface LaunchParams {
  readonly targetURL?: string;
  readonly files?: ReadonlyArray<FileSystemFileHandle>;
}

interface LaunchQueue {
  setConsumer(consumer: (params: LaunchParams) => void | Promise<void>): void;
}

declare global {
  interface Window {
    launchQueue?: LaunchQueue;
    __ekDeferredInstallPrompt?: BeforeInstallPromptEvent | null;
    __ekPwaReady?: boolean;
  }
  interface Navigator {
    standalone?: boolean;
  }
}

export interface PwaState {
  installed: boolean;
  canInstall: boolean;
  isIos: boolean;
  isMacSafari: boolean;
  updateReady: boolean;
  offline: boolean;
}

type Listener = () => void;

const listeners = new Set<Listener>();
let deferredPrompt: BeforeInstallPromptEvent | null = null;
let waitingWorker: ServiceWorker | null = null;
let initialized = false;
let reloadingForUpdate = false;

let state: PwaState = {
  installed: false,
  canInstall: false,
  isIos: false,
  isMacSafari: false,
  updateReady: false,
  offline: false,
};

function notify() {
  listeners.forEach((fn) => fn());
}

function setState(patch: Partial<PwaState>) {
  const next = { ...state, ...patch };
  if (
    next.installed === state.installed &&
    next.canInstall === state.canInstall &&
    next.isIos === state.isIos &&
    next.isMacSafari === state.isMacSafari &&
    next.updateReady === state.updateReady &&
    next.offline === state.offline
  ) {
    return;
  }
  state = next;
  notify();
}

export function isInstalledPwa(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: minimal-ui)").matches ||
    window.navigator.standalone === true
  );
}

function detectIos(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function detectMacSafari(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  return /Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|CriOS|Edg|OPR|Firefox|FxiOS/.test(ua) && !detectIos();
}

function canRegisterServiceWorker(): boolean {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return false;
  if (process.env.NODE_ENV !== "production") return false;
  const { protocol, hostname } = window.location;
  return protocol === "https:" || hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

export async function installPwa(): Promise<"accepted" | "dismissed" | "unavailable"> {
  if (!deferredPrompt) return "unavailable";
  const promptEvent = deferredPrompt;
  deferredPrompt = null;
  if (typeof window !== "undefined") {
    window.__ekDeferredInstallPrompt = null;
  }
  setState({ canInstall: false });
  try {
    await promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    if (outcome === "accepted") {
      setState({ installed: true });
    }
    return outcome;
  } catch {
    return "unavailable";
  }
}

export function applyPwaUpdate() {
  if (!waitingWorker) return;
  waitingWorker.postMessage({ type: "SKIP_WAITING" });
}

export interface InitPwaCallbacks {
  onUpdateReady?: () => void;
  onOfflineChange?: (offline: boolean) => void;
}

export function initPwa(callbacks: InitPwaCallbacks = {}): () => void {
  if (typeof window === "undefined") return () => {};

  if (!deferredPrompt && window.__ekDeferredInstallPrompt) {
    deferredPrompt = window.__ekDeferredInstallPrompt;
    window.__ekDeferredInstallPrompt = null;
  }
  window.__ekPwaReady = true;

  const installedNow = isInstalledPwa();
  setState({
    installed: installedNow,
    canInstall: !installedNow && deferredPrompt !== null,
    isIos: detectIos(),
    isMacSafari: detectMacSafari(),
    offline: !navigator.onLine,
  });

  const cleanups: Array<() => void> = [];

  if (!initialized) {
    initialized = true;

    window.addEventListener("beforeinstallprompt", (event) => {
      event.preventDefault();
      deferredPrompt = event as BeforeInstallPromptEvent;
      window.__ekDeferredInstallPrompt = null;
      setState({ canInstall: !isInstalledPwa() });
    });

    window.addEventListener("appinstalled", () => {
      deferredPrompt = null;
      window.__ekDeferredInstallPrompt = null;
      setState({ installed: true, canInstall: false });
    });

    const standaloneMq = window.matchMedia("(display-mode: standalone)");
    const onModeChange = () => {
      const installed = isInstalledPwa();
      setState({ installed, canInstall: installed ? false : deferredPrompt !== null });
    };
    standaloneMq.addEventListener("change", onModeChange);

    if (canRegisterServiceWorker()) {
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (!reloadingForUpdate && state.updateReady) {
          reloadingForUpdate = true;
          window.location.reload();
        }
      });

      const register = async () => {
        try {
          const registration = await navigator.serviceWorker.register("/sw.js", {
            scope: "/",
            updateViaCache: "none",
          });

          const markWaiting = (worker: ServiceWorker | null) => {
            if (!worker || !navigator.serviceWorker.controller) return;
            waitingWorker = worker;
            setState({ updateReady: true });
          };

          if (registration.waiting) {
            markWaiting(registration.waiting);
          }

          registration.addEventListener("updatefound", () => {
            const installing = registration.installing;
            if (!installing) return;
            installing.addEventListener("statechange", () => {
              if (installing.state === "installed") {
                markWaiting(registration.waiting ?? installing);
              }
            });
          });

          const UPDATE_INTERVAL_MS = 60 * 60 * 1000;
          let lastCheck = Date.now();
          const checkUpdate = () => {
            if (document.visibilityState !== "visible" || !navigator.onLine) return;
            if (Date.now() - lastCheck < UPDATE_INTERVAL_MS) return;
            lastCheck = Date.now();
            void registration.update().catch(() => {});
          };
          window.setInterval(checkUpdate, UPDATE_INTERVAL_MS);
          document.addEventListener("visibilitychange", checkUpdate);
        } catch {
          // Service worker registration failed or blocked by browser policy.
        }
      };

      if (document.readyState === "complete") {
        void register();
      } else {
        window.addEventListener("load", () => void register(), { once: true });
      }
    }
  }

  let prevOffline = !navigator.onLine;
  const onNetwork = () => {
    const offline = !navigator.onLine;
    setState({ offline });
    if (offline !== prevOffline) {
      prevOffline = offline;
      callbacks.onOfflineChange?.(offline);
    }
  };
  window.addEventListener("online", onNetwork);
  window.addEventListener("offline", onNetwork);
  cleanups.push(() => {
    window.removeEventListener("online", onNetwork);
    window.removeEventListener("offline", onNetwork);
  });

  if (callbacks.onUpdateReady) {
    let notified = false;
    const check = () => {
      if (state.updateReady && !notified) {
        notified = true;
        callbacks.onUpdateReady?.();
      }
    };
    listeners.add(check);
    check();
    cleanups.push(() => {
      listeners.delete(check);
    });
  }

  return () => {
    cleanups.forEach((fn) => fn());
  };
}

export function usePwaState(): PwaState {
  const [snap, setSnap] = useState<PwaState>(state);
  useEffect(() => {
    setSnap(state);
    const fn = () => setSnap(state);
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, []);
  return snap;
}
