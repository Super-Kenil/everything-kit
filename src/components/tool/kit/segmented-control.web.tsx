"use client";

import type { ReactNode } from "react";
import {
  SegmentedControl as ShadcnSegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@/components/ui/segmented-control";
import { cn } from "@/lib/utils";

export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  className,
  size = "sm",
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode; disabled?: boolean; title?: string }[];
  className?: string;
  size?: "xs" | "sm";
  label: string;
}) {
  return (
    <ShadcnSegmentedControl
      aria-label={label}
      value={value}
      onValueChange={(next) => {
        if (next !== null) onChange(next as T);
      }}
      className={cn("inline-flex", className)}
    >
      <SegmentedControlIndicator />
      {options.map((opt) => (
        <SegmentedControlItem
          key={opt.value}
          value={opt.value}
          disabled={opt.disabled}
          title={opt.title}
          aria-label={typeof opt.label === "string" ? undefined : opt.title}
          className={size === "xs" ? "h-7 px-2 text-xs" : "h-7 px-2.5 text-xs"}
        >
          {opt.label}
        </SegmentedControlItem>
      ))}
    </ShadcnSegmentedControl>
  );
}
