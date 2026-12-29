"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Badge as ShadcnBadge } from "@/components/ui/badge";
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
export const ToolFlowContext = createContext(false);

export function useToolFlow() {
  return useContext(ToolFlowContext);
}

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

export function DesignToolShell({
  tool,
  flow = false,
  children,
}: {
  tool?: Tool;
  flow?: boolean;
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
      <ToolFlowContext.Provider value={flow}>
        <div
          className={cn(
            "flex min-h-[calc(100dvh-var(--header-height))] flex-col bg-background",
            !flow && "lg:h-[calc(100dvh-var(--header-height))]"
          )}
        >
          <div
            ref={setActionsEl}
            className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-b border-border bg-card px-4 py-2 empty:hidden"
          />
          <div
            className={cn(
              "flex min-h-0 flex-1 flex-col",
              flow ? "overflow-visible" : "overflow-hidden"
            )}
          >
            {children}
          </div>
          <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border bg-card px-4 py-1.5 text-xs text-muted-foreground">
            <span
              className={cn(
                "truncate",
                status?.tone === "error"
                  ? "text-destructive"
                  : status?.tone === "busy"
                    ? "text-muted-foreground"
                    : "text-foreground"
              )}
            >
              {status?.text ?? "Ready"}
            </span>
            <ShadcnBadge variant="outline" className="shrink-0">Your files stay on this device</ShadcnBadge>
          </footer>
        </div>
      </ToolFlowContext.Provider>
    </ToolChromeContext.Provider>
  );
}
