"use client";

import type React from "react";
import { Checkbox as ShadcnCheckbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

export function Checkbox({
  checked,
  onChange,
  label,
  className,
  disabled,
  id,
  name,
  "aria-label": ariaLabel,
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, "checked" | "onChange" | "type"> & {
  checked: boolean;
  onChange: (v: boolean) => void;
  label?: string;
}) {
  return (
    <label
      className={cn(
        "inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-foreground select-none",
        disabled && "cursor-not-allowed opacity-50",
        className
      )}
    >
      <ShadcnCheckbox
        id={id}
        name={name}
        aria-label={label ? undefined : ariaLabel}
        checked={checked}
        disabled={disabled}
        onCheckedChange={(next) => onChange(next === true)}
      />
      {label}
    </label>
  );
}
