"use client";

import type { ReactNode } from "react";
import { X } from "lucide-react";
import { Badge as ShadcnBadge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { IconButton } from "./buttons";

export function Badge({
  children,
  tone = "default",
  className,
}: {
  children: ReactNode;
  tone?: "default" | "accent" | "success" | "warning" | "danger";
  className?: string;
}) {
  return (
    <ShadcnBadge
      variant={
        tone === "danger"
          ? "destructive"
          : tone === "accent"
            ? "default"
            : tone === "default"
              ? "outline"
              : "secondary"
      }
      className={cn(
        tone === "success" && "border-transparent bg-success-muted text-success",
        tone === "warning" && "border-transparent bg-[var(--warning-soft)] text-[var(--color-warning)]",
        className
      )}
    >
      {children}
    </ShadcnBadge>
  );
}

export function Divider({ vertical, className }: { vertical?: boolean; className?: string }) {
  return (
    <Separator
      orientation={vertical ? "vertical" : "horizontal"}
      decorative
      className={cn(vertical && "mx-1 h-5", className)}
    />
  );
}

export function Stat({
  label,
  value,
  sub,
  className,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-0.5", className)}>
      <span className="label">{label}</span>
      <span className="truncate font-mono text-base font-bold text-foreground tabular-nums">{value}</span>
      {sub && <span className="text-2xs text-muted-foreground">{sub}</span>}
    </div>
  );
}

export function KeyValue({ k, v, mono }: { k: string; v: ReactNode; mono?: boolean }) {
  return (
    <div className="grid grid-cols-[minmax(90px,38%)_1fr] gap-3 border-b border-subtle py-1.5 text-sm last:border-b-0">
      <dt className="truncate text-muted">{k}</dt>
      <dd className={cn("min-w-0 break-words text-primary", mono && "font-mono text-xs")}>{v}</dd>
    </div>
  );
}

export function MiniTable({
  columns,
  rows,
  numeric = [],
  caption,
  className,
  maxHeight = 420,
  onRowClick,
  selected,
}: {
  columns: string[];
  rows: ReactNode[][];
  numeric?: number[];
  caption: string;
  className?: string;
  maxHeight?: number;
  onRowClick?: (idx: number) => void;
  selected?: number;
}) {
  return (
    <div className={cn("card overflow-hidden p-0", className)}>
      <div className="overflow-auto" style={{ maxHeight }}>
        <table className="w-full border-separate border-spacing-0 text-[13px]">
          <caption className="sr-only">{caption}</caption>
          <thead className="sticky top-0 z-10">
            <tr>
              {columns.map((col, idx) => (
                <th
                  key={idx}
                  scope="col"
                  className={cn(
                    "border-b border-border bg-muted/50 px-3 py-2 text-left text-xs font-medium text-muted-foreground",
                    numeric.includes(idx) && "text-right"
                  )}
                >
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rIdx) => (
              <tr
                key={rIdx}
                onClick={onRowClick ? () => onRowClick(rIdx) : undefined}
                className={cn(
                  "[&:not(:last-child)>td]:border-b [&>td]:border-border",
                  onRowClick && "cursor-pointer hover:bg-muted/50",
                  selected === rIdx && "bg-accent"
                )}
              >
                {row.map((cell, cIdx) => (
                  <td
                    key={cIdx}
                    className={cn(
                      "px-3 py-1.5 align-top",
                      numeric.includes(cIdx) && "text-right font-mono tabular-nums"
                    )}
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function Notice({
  tone = "info",
  title,
  className,
  children,
}: {
  tone?: "info" | "warning" | "error";
  title?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "rounded-lg border px-3.5 py-2.5 text-xs",
        tone === "error"
          ? "border-destructive/30 bg-destructive/10 text-destructive"
          : tone === "warning"
            ? "border-warning/30 bg-muted/40 text-muted-foreground"
            : "border-border bg-card text-muted-foreground",
        className
      )}
    >
      {title && <p className="font-medium text-foreground">{title}</p>}
      <div className={cn(title && "mt-0.5 text-secondary")}>{children}</div>
    </div>
  );
}

export interface ErrorInfo {
  title: string;
  reason?: string;
  action?: string;
}

export function ErrorNotice({
  error,
  className,
  compact,
  onDismiss,
}: {
  error: ErrorInfo;
  className?: string;
  compact?: boolean;
  onDismiss?: () => void;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "card flex items-start gap-3 border-danger bg-danger-muted text-xs text-danger",
        compact ? "p-2.5" : "p-3.5",
        className
      )}
    >
      <div className="min-w-0 flex-1">
        <p className="font-bold">{error.title}</p>
        {error.reason && <p className="mt-0.5 text-primary">{error.reason}</p>}
        {!compact && error.action && <p className="mt-1 text-secondary">{error.action}</p>}
      </div>
      {onDismiss && <IconButton icon={X} label="Dismiss" size="xs" onClick={onDismiss} />}
    </div>
  );
}
