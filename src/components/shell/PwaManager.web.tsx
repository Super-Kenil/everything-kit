"use client";

import { useEffect, useRef } from "react";
import { Download } from "lucide-react";
import { Logo } from "@/components/ui/icons";
import { toast, type BannerToastData } from "@/components/ui/toast";
import { applyPwaUpdate, initPwa, installPwa, usePwaState } from "@/lib/pwa";
import { site } from "@/lib/site";

const INSTALL_TOAST_ID = "ek-pwa-install";
const INSTALL_DISMISSED_KEY = site.storagePrefix + "pwa-install-dismissed-at";
const INSTALL_DISMISS_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;
const INSTALL_PROMPT_DELAY_MS = 800;

function readInstallDismissed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = window.localStorage.getItem(INSTALL_DISMISSED_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    return Number.isFinite(ts) && Date.now() - ts < INSTALL_DISMISS_COOLDOWN_MS;
  } catch {
    return false;
  }
}

function writeInstallDismissed() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(INSTALL_DISMISSED_KEY, String(Date.now()));
  } catch {}
}

export function PwaManager({ onLaunchFiles }: { onLaunchFiles: (files: File[]) => void }) {
  const launchRef = useRef(onLaunchFiles);
  const pwa = usePwaState();
  const dismissedRef = useRef(false);
  const installingRef = useRef(false);
  const shownRef = useRef(false);

  useEffect(() => {
    launchRef.current = onLaunchFiles;
  });

  useEffect(() => {
    return initPwa({
      onUpdateReady: () => {
        toast.info("Update available", {
          id: "ek-pwa-update",
          description: "Reload to get the latest tools and fixes.",
          duration: Infinity,
          action: {
            label: "Reload",
            onAction: () => {
              applyPwaUpdate();
            },
          },
        });
      },
      onOfflineChange: (offline) => {
        if (offline) {
          toast.warning("You're offline", {
            id: "ek-network",
            description: "Cached tools continue to work on this device.",
            duration: 5000,
          });
        } else {
          toast.success("Back online", {
            id: "ek-network",
            description: "Connection restored.",
            duration: 3000,
          });
        }
      },
    });
  }, []);

  useEffect(() => {
    if (pwa.installed || !pwa.canInstall) {
      // Skip dismissing mid-prompt so the Install button can hold its pending state until userChoice resolves.
      if (shownRef.current && !installingRef.current) {
        toast.dismiss(INSTALL_TOAST_ID);
      }
      return;
    }

    if (shownRef.current || dismissedRef.current || readInstallDismissed()) {
      return;
    }

    const timer = window.setTimeout(() => {
      if (shownRef.current || dismissedRef.current || readInstallDismissed()) return;
      shownRef.current = true;

      const bannerData: BannerToastData = {
        variant: "banner",
        icon: (
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-card shadow-xs">
            <Logo compact />
          </div>
        ),
        pendingLabel: "Installing…",
      };

      toast({
        id: INSTALL_TOAST_ID,
        title: `Install ${site.name}`,
        description: "Open offline and launch in its own window.",
        duration: Infinity,
        data: bannerData,
        action: {
          label: (
            <>
              <Download className="size-3.5" aria-hidden="true" />
              Install
            </>
          ),
          onAction: async () => {
            installingRef.current = true;
            try {
              const outcome = await installPwa();
              if (outcome === "accepted") {
                toast.success("App installed");
              } else if (outcome === "dismissed") {
                dismissedRef.current = true;
                writeInstallDismissed();
              }
            } finally {
              installingRef.current = false;
            }
          },
        },
        cancel: {
          label: "Not now",
        },
        onDismiss: ({ reason }) => {
          shownRef.current = false;
          if (reason === "close-press" || reason === "escape-key" || reason === "swipe") {
            dismissedRef.current = true;
            writeInstallDismissed();
          }
        },
      });
    }, INSTALL_PROMPT_DELAY_MS);

    return () => {
      window.clearTimeout(timer);
    };
  }, [pwa.canInstall, pwa.installed]);

  useEffect(() => {
    if (typeof window === "undefined" || !window.launchQueue) return;
    window.launchQueue.setConsumer(async (params) => {
      const handles = params.files;
      if (!handles?.length) return;
      const results = await Promise.allSettled(handles.map((handle) => handle.getFile()));
      const files = results
        .filter((r): r is PromiseFulfilledResult<File> => r.status === "fulfilled")
        .map((r) => r.value);
      if (files.length) {
        launchRef.current(files);
      }
    });
  }, []);

  return null;
}
