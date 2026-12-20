"use client";

import * as React from "react";
import {
  Toast as UiToast,
  ToastAction as UiToastAction,
  ToastClose as UiToastClose,
  ToastDescription as UiToastDescription,
  ToastRegion as UiToastRegion,
  ToastTitle as UiToastTitle,
  toast,
} from "@ui-sdk/react/toast";
import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  InfoIcon,
  XCircleIcon,
  XIcon,
} from "lucide-react";

export {
  UiToast as Toast,
  UiToastAction as ToastAction,
  UiToastClose as ToastClose,
  UiToastDescription as ToastDescription,
  UiToastRegion as ToastRegion,
  UiToastTitle as ToastTitle,
  toast,
};

export function Toaster() {
  return (
    <UiToastRegion
      side="bottom"
      align="end"
      className="fixed right-4 bottom-4 z-50 m-0 w-[min(360px,calc(100vw-2rem))] border-0 bg-transparent p-0"
      aria-label="Notifications"
    >
      {(item) => (
        <UiToast className="flex w-full items-start gap-3 rounded-lg border border-border bg-popover p-3.5 text-popover-foreground shadow-lg transition-[opacity,transform] duration-200 data-[starting-style]:translate-y-2 data-[starting-style]:opacity-0 data-[ending-style]:opacity-0">
          {item.type === "success" && (
            <CheckCircle2Icon className="mt-0.5 size-4 shrink-0 text-[var(--color-success)]" aria-hidden="true" />
          )}
          {item.type === "error" && (
            <XCircleIcon className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
          )}
          {item.type === "warning" && (
            <AlertTriangleIcon className="mt-0.5 size-4 shrink-0 text-[var(--color-warning)]" aria-hidden="true" />
          )}
          {(item.type === "info" || item.type === "default" || !item.type) && (
            <InfoIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          )}
          <div className="min-w-0 flex-1 space-y-1">
            <UiToastTitle className="text-sm font-medium text-popover-foreground" />
            {item.description && (
              <UiToastDescription className="text-xs text-muted-foreground" />
            )}
          </div>
          {item.action && (
            <UiToastAction className="inline-flex h-7 shrink-0 items-center rounded-md bg-primary px-2.5 text-xs font-medium text-primary-foreground hover:bg-primary/90 cursor-pointer" />
          )}
          <UiToastClose
            aria-label="Dismiss notification"
            className="inline-flex size-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
          >
            <XIcon className="size-3.5" aria-hidden="true" />
          </UiToastClose>
        </UiToast>
      )}
    </UiToastRegion>
  );
}
