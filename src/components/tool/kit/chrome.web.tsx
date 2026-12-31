"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ComponentProps, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Tool } from "@/lib/registry";
import { cn } from "@/lib/utils";

export type ToolStatusValue =
  | string
  | { text: string; tone?: "info" | "error" | "busy" | "ok" | "success" }
  | null
  | undefined;

interface ToolChromeContextValue {
  tool?: Tool;
  actionsEl: HTMLDivElement | null;
  setStatus: (s: ToolStatusValue) => void;
}

export const ToolChromeContext = createContext<ToolChromeContextValue | null>(null);

export function useToolStatus(status: ToolStatusValue) {
  const ctx = useContext(ToolChromeContext);
  const hasStatus = Boolean(status);
  const text = typeof status === "string" ? status : status?.text ?? "";
  const tone = typeof status === "string" ? "info" : status?.tone ?? "info";

  useEffect(() => {
    if (!ctx) return;
    ctx.setStatus(hasStatus ? { text, tone } : null);
  }, [ctx, hasStatus, text, tone]);
}

export function ToolActions({ children }: { children: ReactNode }) {
  const ctx = useContext(ToolChromeContext);
  if (!ctx?.actionsEl) return null;
  return createPortal(children, ctx.actionsEl);
}

/** Declares a tool workspace that fills the remaining desktop viewport and scrolls internally. */
export function ToolViewport({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-tool-viewport=""
      className={cn("flex h-full min-h-0 flex-1 flex-col", className)}
      {...props}
    />
  );
}

export function DesignToolShell({
  tool,
  children,
}: {
  tool?: Tool;
  children: ReactNode;
}) {
  const [actionsEl, setActionsEl] = useState<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<{ text: string; tone?: "info" | "error" | "busy" | "ok" | "success" } | null>(null);

  const handleSetStatus = useCallback((next: ToolStatusValue) => {
    if (!next) {
      setStatus((prev) => (prev === null ? prev : null));
      return;
    }
    const normalized = typeof next === "string" ? { text: next, tone: "info" as const } : next;
    setStatus((prev) =>
      prev && prev.text === normalized.text && prev.tone === normalized.tone ? prev : normalized
    );
  }, []);

  const ctx = useMemo(
    () => ({ tool, actionsEl, setStatus: handleSetStatus }),
    [tool, actionsEl, handleSetStatus]
  );

  return (
    <ToolChromeContext.Provider value={ctx}>
      {/* Tools flow with the page by default so they never create nested scrollbars; ToolViewport opts studio/split workspaces into a fixed desktop height. */}
      <div className="flex min-h-[calc(100dvh-var(--header-height))] flex-col bg-background lg:has-[[data-tool-viewport]]:h-[calc(100dvh-var(--header-height))]">
        <div
          className={cn(
            "hidden shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-border bg-muted/25 px-4 py-1.5 sm:px-6",
            status ? "flex" : "has-[[data-tool-actions]:not(:empty)]:flex"
          )}
        >
          {status && (
            <div
              role="status"
              aria-live="polite"
              className={cn(
                "flex min-w-0 flex-1 basis-[12rem] items-center gap-2 text-xs",
                status.tone === "error"
                  ? "text-destructive"
                  : status.tone === "busy"
                    ? "text-foreground"
                    : "text-muted-foreground"
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "size-1.5 shrink-0 rounded-full",
                  status.tone === "error"
                    ? "bg-destructive"
                    : status.tone === "busy"
                      ? "animate-pulse bg-foreground"
                      : status.tone === "ok" || status.tone === "success"
                        ? "bg-[var(--color-success)]"
                        : "bg-muted-foreground/50"
                )}
              />
              <span className="truncate tabular-nums">{status.text}</span>
            </div>
          )}
          <div
            ref={setActionsEl}
            data-tool-actions=""
            className="ml-auto flex shrink-0 flex-wrap items-center justify-end gap-2 empty:hidden"
          />
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-visible lg:has-[[data-tool-viewport]]:overflow-hidden [&>.h-full]:grow">
          {children}
        </div>
      </div>
    </ToolChromeContext.Provider>
  );
}
