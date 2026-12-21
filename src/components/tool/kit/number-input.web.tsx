"use client";

import type React from "react";
import {
  NumberInput as ShadcnNumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
} from "@/components/ui/number-input";
import { cn } from "@/lib/utils";

export function NumberInput({
  value,
  onChange,
  min,
  max,
  step = 1,
  suffix,
  className,
  disabled,
  readOnly,
  id,
  name,
  placeholder,
  "aria-label": ariaLabel,
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> & {
  value: number;
  onChange: (val: number) => void;
  suffix?: string;
}) {
  return (
    <ShadcnNumberInput
      value={Number.isFinite(value) ? value : null}
      min={min === undefined ? undefined : Number(min)}
      max={max === undefined ? undefined : Number(max)}
      step={step === undefined ? 1 : Number(step)}
      disabled={disabled}
      readOnly={readOnly}
      name={name}
      onValueChange={(next) => {
        if (next !== null && Number.isFinite(next)) onChange(next);
      }}
      className={cn("w-full", className)}
    >
      <NumberInputGroup className="w-full">
        <NumberInputDecrement />
        <NumberInputControl
          id={id}
          placeholder={placeholder}
          aria-label={ariaLabel}
          className="text-left"
        />
        {suffix && (
          <span className="pointer-events-none pr-2 text-2xs font-medium text-muted-foreground select-none">
            {suffix}
          </span>
        )}
        <NumberInputIncrement />
      </NumberInputGroup>
    </ShadcnNumberInput>
  );
}
