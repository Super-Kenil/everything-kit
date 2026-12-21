"use client";

import { X } from "lucide-react";
import { Progress as ShadcnProgress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { Button } from "./buttons";

export function ProgressBar({
  value,
  className,
  label,
}: {
  value: number | null;
  className?: string;
  label?: string;
}) {
  const pct = value === null ? null : Math.round(100 * Math.min(1, Math.max(0, value)));
  return (
    <ShadcnProgress
      value={pct}
      min={0}
      max={100}
      aria-label={label ?? "Progress"}
      className={className}
    />
  );
}

export type Progress = { done: number; total: number; label?: string };

export function ProgressCard({
  title,
  progress,
  onCancel,
  className,
}: {
  title: string;
  progress: Progress | null;
  onCancel?: () => void;
  className?: string;
}) {
  const value = progress && progress.total > 0 ? progress.done / progress.total : null;
  return (
    <div className={cn("card w-full max-w-sm p-4", className)} aria-live="polite">
      <div className="mb-2.5 flex items-center justify-between gap-3">
        <span className="text-sm font-medium text-ink">{title}</span>
        {value !== null && <span className="font-mono text-sm font-bold text-primary tabular-nums">{Math.round(100 * value)}%</span>}
      </div>
      <ProgressBar value={value} label={title} />
      <div className="mt-2 flex items-center justify-between gap-3">
        <span className="truncate text-xs font-medium text-secondary">{progress?.label ?? (progress && progress.total > 1 ? `${progress.done} / ${progress.total}` : "Working…")}</span>
        {onCancel && (
          <Button size="xs" variant="ghost" icon={X} onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </div>
  );
}
