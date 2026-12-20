"use client";

import { useState } from "react";
import { Check, Copy, Download, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  FileInput,
  FileInputDropzone,
  FileInputTrigger,
} from "@/components/ui/file-input";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@/components/ui/segmented-control";
import { Slider as ShadcnSlider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export function Workspace({
  children,
  side,
  status,
  tone = "ok",
}: {
  children: React.ReactNode;
  side?: React.ReactNode;
  status?: React.ReactNode;
  tone?: "ok" | "warn" | "error";
}) {
  return (
    <div className="border-b border-border">
      <div className={cn("grid min-h-[calc(100dvh-56px-34px)]", side ? "lg:grid-cols-[minmax(0,1fr)_320px]" : undefined)}>
        <div className="min-w-0">{children}</div>
        {side && (
          <aside className="scroll-thin min-w-0 border-t border-border bg-muted/40 lg:border-t-0 lg:border-l">
            {side}
          </aside>
        )}
      </div>
      <div className="flex h-[34px] items-center justify-between gap-3 border-t border-border bg-background px-4 text-xs">
        <span className="flex min-w-0 items-center gap-2 font-medium text-foreground">
          <span
            className={cn(
              "size-2 shrink-0 rounded-full",
              tone === "error"
                ? "bg-destructive"
                : tone === "warn"
                  ? "bg-[var(--color-warning)]"
                  : "bg-primary",
            )}
          />
          <span className="truncate">{status}</span>
        </span>
        <span className="hidden shrink-0 text-muted-foreground sm:block">
          Runs in this browser, nothing uploaded
        </span>
      </div>
    </div>
  );
}

export function Section({
  title,
  children,
  right,
}: {
  title: string;
  children: React.ReactNode;
  right?: React.ReactNode;
}) {
  return (
    <section className="border-b border-border p-4 last:border-b-0">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-medium text-foreground">{title}</h3>
        {right}
      </div>
      <div className="flex flex-col gap-3">{children}</div>
    </section>
  );
}

export function Row({
  label,
  children,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="flex items-baseline justify-between text-xs font-medium text-foreground">
        {label}
        {hint && <span className="font-mono text-[11.5px] font-medium text-muted-foreground">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

export function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 text-left text-sm font-medium text-foreground select-none">
      <span>{label}</span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  );
}

export function Seg<T extends string | number>({
  value,
  options,
  onChange,
  full = true,
}: {
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (v: T) => void;
  full?: boolean;
}) {
  return (
    <SegmentedControl
      aria-label="Options"
      value={String(value)}
      onValueChange={(next) => {
        if (next === null) return;
        const found = options.find(([v]) => String(v) === next);
        if (found) onChange(found[0]);
      }}
      className={full ? "flex w-full" : undefined}
    >
      <SegmentedControlIndicator />
      {options.map(([v, l]) => (
        <SegmentedControlItem key={String(v)} value={String(v)} className={full ? "flex-1" : undefined}>
          {l}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}

export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  unit = "",
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  unit?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="flex items-baseline justify-between text-xs font-medium text-foreground">
        <span>{label}</span>
        <span className="font-mono text-[11.5px] font-medium text-muted-foreground tabular-nums">
          {value}
          {unit}
        </span>
      </span>
      <ShadcnSlider
        aria-label={label}
        value={value}
        min={min}
        max={max}
        step={step}
        onValueChange={(next) => onChange(Array.isArray(next) ? next[0] : next)}
      />
    </div>
  );
}

export function CopyButton({
  text,
  label = "Copy",
  className,
  disabled,
}: {
  text: string | (() => string);
  label?: string;
  className?: string;
  disabled?: boolean;
}) {
  const [done, setDone] = useState(false);
  return (
    <Button
      variant="outline"
      size="sm"
      className={className}
      disabled={disabled}
      onClick={async () => {
        await navigator.clipboard.writeText(typeof text === "function" ? text() : text);
        setDone(true);
        setTimeout(() => setDone(false), 1200);
      }}
    >
      {done ? <Check className="size-3.5" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
      <span>{done ? "Copied" : label}</span>
    </Button>
  );
}

export function DownloadButton({
  onClick,
  label = "Download",
  disabled,
  primary = true,
}: {
  onClick: () => void;
  label?: string;
  disabled?: boolean;
  primary?: boolean;
}) {
  return (
    <Button variant={primary ? "default" : "outline"} onClick={onClick} disabled={disabled}>
      <Download className="size-4" aria-hidden="true" />
      <span>{label}</span>
    </Button>
  );
}

export function FileDrop({
  onFiles,
  accept,
  multiple = false,
  title,
  hint,
  cat,
  compact = false,
}: {
  onFiles: (f: File[]) => void;
  accept?: string;
  multiple?: boolean;
  title: string;
  hint?: string;
  cat?: string;
  compact?: boolean;
}) {
  return (
    <div className={compact ? "" : "grid-paper flex h-full min-h-[420px] items-center justify-center p-6 sm:p-10"}>
      <FileInput
        accept={accept}
        multiple={multiple}
        value={[]}
        onValueChange={(files) => {
          if (files.length) onFiles(multiple ? files : files.slice(0, 1));
        }}
        className="w-full max-w-[560px]"
      >
        <FileInputDropzone
          data-cat={cat}
          className={cn(
            "w-full gap-4",
            compact ? "min-h-[120px] p-5" : "min-h-[280px] p-8",
          )}
        >
          {(state) => (
            <>
              <span className="grid size-11 place-items-center rounded-lg border border-border bg-card text-muted-foreground" aria-hidden="true">
                <Upload className="size-5" strokeWidth={1.75} />
              </span>
              <div>
                <div className="text-lg font-semibold tracking-tight text-foreground">
                  {state.dragging ? "Drop it" : title}
                </div>
                {hint && <div className="mt-1 text-sm text-muted-foreground">{hint}</div>}
              </div>
              <FileInputTrigger className="border-transparent bg-primary text-primary-foreground shadow-xs hover:bg-primary/90 hover:text-primary-foreground">
                Choose {multiple ? "files" : "file"}
              </FileInputTrigger>
            </>
          )}
        </FileInputDropzone>
      </FileInput>
    </div>
  );
}

export function Toolbar({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-12 flex-wrap items-center gap-2 border-b border-border bg-background px-3 py-2">
      {children}
    </div>
  );
}

export function TextArea({
  value,
  onChange,
  placeholder,
  readOnly,
  mono = true,
  className = "",
  invalid,
}: {
  value: string;
  onChange?: (v: string) => void;
  placeholder?: string;
  readOnly?: boolean;
  mono?: boolean;
  className?: string;
  invalid?: boolean;
}) {
  return (
    <Textarea
      aria-label={placeholder ?? "Text input"}
      value={value}
      readOnly={readOnly}
      onChange={(e) => onChange?.(e.target.value)}
      placeholder={placeholder}
      spellCheck={false}
      aria-invalid={invalid || undefined}
      className={cn(
        "scroll-thin w-full resize-none rounded-md p-4 text-[13px] leading-relaxed",
        mono && "font-mono",
        className,
      )}
    />
  );
}

export function Stat({
  label,
  value,
  big = false,
}: {
  label: string;
  value: React.ReactNode;
  big?: boolean;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-3 text-card-foreground">
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      <div className={cn(big ? "text-3xl" : "text-xl", "mt-0.5 leading-tight font-bold tracking-tight tabular-nums")}>
        {value}
      </div>
    </div>
  );
}
