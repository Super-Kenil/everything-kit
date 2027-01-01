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
import { buttonVariants } from "@/components/ui/button";

export interface BannerToastData {
  variant: "banner";
  icon?: React.ReactNode;
  pendingLabel?: string;
}

function isBannerToastData(data: unknown): data is BannerToastData {
  return (
    typeof data === "object" &&
    data !== null &&
    "variant" in data &&
    (data as { variant?: unknown }).variant === "banner"
  );
}

function ToastTypeIcon({ type }: { type?: string }) {
  if (type === "success") {
    return <CheckCircle2Icon className="mt-0.5 size-4 shrink-0 text-[var(--color-success)]" aria-hidden="true" />;
  }
  if (type === "error") {
    return <XCircleIcon className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />;
  }
  if (type === "warning") {
    return <AlertTriangleIcon className="mt-0.5 size-4 shrink-0 text-[var(--color-warning)]" aria-hidden="true" />;
  }
  return <InfoIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />;
}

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
      className="fixed right-4 bottom-4 z-50 m-0 w-[min(400px,calc(100vw-2rem))] border-0 bg-transparent p-0"
      aria-label="Notifications"
    >
      {(item) => {
        const banner = isBannerToastData(item.data) ? item.data : null;

        if (banner) {
          return (
            <UiToast className="flex w-full flex-col gap-3 rounded-lg border border-border bg-popover p-4 text-popover-foreground shadow-lg transition-[opacity,transform] duration-200 select-none data-[starting-style]:translate-y-2 data-[starting-style]:opacity-0 data-[ending-style]:opacity-0">
              <div className="flex items-start gap-3">
                {banner.icon ?? (
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-secondary">
                    <ToastTypeIcon type={item.type} />
                  </div>
                )}
                <div className="min-w-0 flex-1 space-y-0.5">
                  <UiToastTitle className="text-sm leading-snug font-semibold text-popover-foreground" />
                  {item.description && (
                    <UiToastDescription className="text-xs leading-relaxed text-muted-foreground" />
                  )}
                </div>
              </div>
              {(item.cancel || item.action) && (
                <div className="flex items-center justify-end gap-2">
                  {item.cancel && (
                    <UiToastClose
                      action={item.cancel.onCancel}
                      className={buttonVariants({
                        variant: "outline",
                        size: "sm",
                        className: "data-[pending]:pointer-events-none data-[pending]:opacity-70",
                      })}
                    >
                      {item.cancel.label}
                    </UiToastClose>
                  )}
                  {item.action && (
                    <UiToastAction
                      className={buttonVariants({
                        variant: "default",
                        size: "sm",
                        className: "data-[pending]:pointer-events-none data-[pending]:opacity-70",
                      })}
                    >
                      {(state) =>
                        state.pending && banner.pendingLabel
                          ? banner.pendingLabel
                          : item.action?.label
                      }
                    </UiToastAction>
                  )}
                </div>
              )}
            </UiToast>
          );
        }

        return (
          <UiToast className="flex w-full max-w-[360px] items-start gap-3 rounded-lg border border-border bg-popover p-3.5 text-popover-foreground shadow-lg transition-[opacity,transform] duration-200 data-[starting-style]:translate-y-2 data-[starting-style]:opacity-0 data-[ending-style]:opacity-0">
            <ToastTypeIcon type={item.type} />
            <div className="min-w-0 flex-1 space-y-1">
              <UiToastTitle className="text-sm font-medium text-popover-foreground" />
              {item.description && (
                <UiToastDescription className="text-xs text-muted-foreground" />
              )}
            </div>
            {item.cancel && (
              <UiToastClose
                action={item.cancel.onCancel}
                className={buttonVariants({
                  variant: "outline",
                  size: "xs",
                  className: "shrink-0 data-[pending]:pointer-events-none data-[pending]:opacity-70",
                })}
              >
                {item.cancel.label}
              </UiToastClose>
            )}
            {item.action && (
              <UiToastAction
                className={buttonVariants({
                  variant: "default",
                  size: "xs",
                  className: "shrink-0 data-[pending]:pointer-events-none data-[pending]:opacity-70",
                })}
              />
            )}
            {!item.cancel && (
              <UiToastClose
                aria-label="Dismiss notification"
                className="inline-flex size-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
              >
                <XIcon className="size-3.5" aria-hidden="true" />
              </UiToastClose>
            )}
          </UiToast>
        );
      }}
    </UiToastRegion>
  );
}
