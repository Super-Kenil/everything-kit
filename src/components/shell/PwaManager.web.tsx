"use client";

import { useEffect, useRef } from "react";
import { toast } from "@/components/ui/toast";
import { applyPwaUpdate, initPwa } from "@/lib/pwa";

export function PwaManager({ onLaunchFiles }: { onLaunchFiles: (files: File[]) => void }) {
  const launchRef = useRef(onLaunchFiles);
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
