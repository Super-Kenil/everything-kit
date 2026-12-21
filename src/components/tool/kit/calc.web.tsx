"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { CopyButton } from "./buttons";
import { Field, Input } from "./inputs";
import { ToolPage } from "./tool-page";

export function num(str: string): number {
  const clean = str.replace(/[\s,_]/g, "");
  return clean === "" ? NaN : Number(clean);
}

export function fmt(val: number, maxDp = 4): string {
  return Number.isFinite(val) ? val.toLocaleString(undefined, { maximumFractionDigits: maxDp }) : "-";
}

export function money(val: number, dp = 2): string {
  return Number.isFinite(val)
    ? val.toLocaleString(undefined, { minimumFractionDigits: dp, maximumFractionDigits: dp })
    : "-";
}

export function CalcLayout({
  inputs,
  results,
  below,
}: {
  inputs: ReactNode;
  results: ReactNode;
  below?: ReactNode;
}) {
  return (
    <ToolPage wide>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <section aria-label="Inputs" className="card flex flex-col gap-4 p-5">
          {inputs}
        </section>
        <section aria-label="Results" aria-live="polite" className="flex flex-col gap-3">
          {results}
        </section>
      </div>
      {below}
    </ToolPage>
  );
}

export function NumField({
  label,
  value,
  onChange,
  prefix,
  suffix,
  hint,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  prefix?: string;
  suffix?: string;
  hint?: string;
  placeholder?: string;
}) {
  return (
    <Field label={label} hint={hint}>
      {(id) => (
        <div className="relative">
          {prefix && (
            <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-mono text-sm text-muted">
              {prefix}
            </span>
          )}
          <Input
            id={id}
            inputMode="decimal"
            value={value}
            placeholder={placeholder}
            onChange={(e) => onChange(e.target.value)}
            aria-invalid={value.trim() !== "" && Number.isNaN(num(value))}
            className={cn("h-10 font-mono text-[15px] tabular-nums", prefix && "pl-8", suffix && "pr-14")}
          />
          {suffix && (
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted">
              {suffix}
            </span>
          )}
        </div>
      )}
    </Field>
  );
}

export function ResultCard({
  label,
  value,
  sub,
  primary,
  copy,
  className,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  primary?: boolean;
  copy?: string;
  className?: string;
}) {
  return (
    <div className={cn("card relative flex flex-col gap-1 p-5", primary && "card-accent", className)}>
      <span className="label">{label}</span>
      <span
        className={cn(
          "font-mono font-bold tracking-tight tabular-nums break-all",
          primary ? "text-[34px] leading-tight md:text-[40px]" : "text-[22px]"
        )}
      >
        {value}
      </span>
      {sub && <span className="text-[13px] text-secondary">{sub}</span>}
      {copy && (
        <span className="absolute top-3 right-3">
          <CopyButton iconOnly size="xs" text={copy} label="Copy result" />
        </span>
      )}
    </div>
  );
}

export function ResultGrid({ children }: { children: ReactNode }) {
  return <div className="grid gap-3 sm:grid-cols-2">{children}</div>;
}
