"use client";

import { Slider as ShadcnSlider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";

export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  onCommit,
  defaultValue,
  format,
  disabled,
  className,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  onCommit?: (v: number) => void;
  defaultValue?: number;
  format?: (v: number) => string;
  disabled?: boolean;
  className?: string;
}) {
  const reset = () => {
    if (defaultValue !== undefined) {
      onChange(defaultValue);
      onCommit?.(defaultValue);
    }
  };

  return (
    <div className={cn("flex flex-col gap-1.5", disabled && "opacity-50", className)}>
      <div className="flex items-center justify-between">
        <span
          className="cursor-default text-xs font-medium text-foreground select-none"
          onDoubleClick={reset}
          title={defaultValue !== undefined ? "Double-click to reset" : undefined}
        >
          {label}
        </span>
        <span className="font-mono text-xs font-medium text-muted-foreground tabular-nums">
          {format ? format(value) : value}
        </span>
      </div>
      <ShadcnSlider
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onValueChange={(next) => onChange(Array.isArray(next) ? next[0] : next)}
        onValueCommit={(next) => onCommit?.(Array.isArray(next) ? next[0] : next)}
        onDoubleClick={reset}
      />
    </div>
  );
}
