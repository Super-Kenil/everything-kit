"use client";

import { Button as ShadcnButton } from "@/components/ui/button";
import {
  ColorPicker,
  ColorPickerArea,
  ColorPickerAreaThumb,
  ColorPickerSlider,
  ColorPickerSliderThumb,
  ColorPickerSwatch,
  ColorPickerSwatches,
  ColorPickerSwatchItem,
} from "@/components/ui/color-picker";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { Input } from "./inputs";

const COLOR_PRESETS = ["#000000", "#ffffff", "#ef4444", "#f97316", "#eab308", "#22c55e", "#0ea5e9", "#6366f1", "#ec4899"];

export function ColorInput({
  value,
  onChange,
  label,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  className?: string;
}) {
  const safeHex = /^#[0-9a-f]{3,8}$/i.test(value.trim()) ? value.trim() : "#000000";
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <ColorPicker
        aria-label={label}
        space="hsv"
        format="hex"
        value={safeHex}
        onValueChange={onChange}
      >
        <Popover>
          <PopoverTrigger
            render={
              <ShadcnButton
                variant="outline"
                size="icon"
                aria-label={label}
                className="shrink-0 p-1"
              />
            }
          >
            <ColorPickerSwatch className="size-full rounded-[4px] border-0" />
          </PopoverTrigger>
          <PopoverContent className="w-60 space-y-3 p-3" align="start">
            <ColorPickerArea>
              <ColorPickerAreaThumb />
            </ColorPickerArea>
            <ColorPickerSlider channel="hue">
              <ColorPickerSliderThumb />
            </ColorPickerSlider>
            <ColorPickerSwatches>
              {COLOR_PRESETS.map((preset) => (
                <ColorPickerSwatchItem key={preset} value={preset} />
              ))}
            </ColorPickerSwatches>
          </PopoverContent>
        </Popover>
      </ColorPicker>
      <Input
        aria-label={`${label} hex value`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="font-mono text-xs"
        maxLength={24}
      />
    </div>
  );
}
