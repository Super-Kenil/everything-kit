"use client";

import * as React from "react";
import {
  ColorPicker as UiColorPicker,
  ColorPickerArea as UiColorPickerArea,
  ColorPickerAreaCanvas as UiColorPickerAreaCanvas,
  ColorPickerAreaThumb as UiColorPickerAreaThumb,
  ColorPickerChannelInput as UiColorPickerChannelInput,
  ColorPickerEyeDropper as UiColorPickerEyeDropper,
  ColorPickerInput as UiColorPickerInput,
  ColorPickerSlider as UiColorPickerSlider,
  ColorPickerSliderThumb as UiColorPickerSliderThumb,
  ColorPickerSwatch as UiColorPickerSwatch,
  ColorPickerSwatches as UiColorPickerSwatches,
  ColorPickerSwatchItem as UiColorPickerSwatchItem,
  createColorPickerController,
} from "@ui-sdk/react/color-picker";
import { mergeClassName } from "@/lib/utils";

export function ColorPicker({
  className,
  ...props
}: React.ComponentProps<typeof UiColorPicker>) {
  return (
    <UiColorPicker
      className={mergeClassName("flex flex-col gap-2", className)}
      {...props}
    />
  );
}

export function ColorPickerArea({
  className,
  ...props
}: React.ComponentProps<typeof UiColorPickerArea>) {
  return (
    <UiColorPickerArea
      className={mergeClassName(
        "relative h-40 w-full cursor-crosshair overflow-hidden rounded-md border border-border",
        className,
      )}
      style={{ background: "var(--color-area-background)", ...props.style }}
      {...props}
    />
  );
}

export function ColorPickerAreaThumb({
  className,
  ...props
}: React.ComponentProps<typeof UiColorPickerAreaThumb>) {
  return (
    <UiColorPickerAreaThumb
      className={mergeClassName(
        "size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-sm ring-1 ring-black/30 focus-visible:ring-[3px] focus-visible:ring-ring",
        className,
      )}
      {...props}
    />
  );
}

export function ColorPickerSlider({
  className,
  ...props
}: React.ComponentProps<typeof UiColorPickerSlider>) {
  return (
    <UiColorPickerSlider
      className={mergeClassName(
        "relative h-3 w-full cursor-pointer rounded-full border border-border",
        className,
      )}
      style={{ background: "var(--color-slider-background)", ...props.style }}
      {...props}
    />
  );
}

export function ColorPickerSliderThumb({
  className,
  ...props
}: React.ComponentProps<typeof UiColorPickerSliderThumb>) {
  return (
    <UiColorPickerSliderThumb
      className={mergeClassName(
        "size-4 rounded-full border-2 border-white shadow-sm ring-1 ring-black/30 focus-visible:ring-[3px] focus-visible:ring-ring",
        className,
      )}
      {...props}
    />
  );
}

export function ColorPickerInput({
  className,
  ...props
}: React.ComponentProps<typeof UiColorPickerInput>) {
  return (
    <UiColorPickerInput
      className={mergeClassName(
        "flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 font-mono text-xs text-foreground shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
        className,
      )}
      {...props}
    />
  );
}

export function ColorPickerChannelInput({
  className,
  ...props
}: React.ComponentProps<typeof UiColorPickerChannelInput>) {
  return (
    <UiColorPickerChannelInput
      className={mergeClassName(
        "flex h-8 w-full rounded-md border border-input bg-transparent px-2 py-1 font-mono text-xs text-foreground shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
        className,
      )}
      {...props}
    />
  );
}

export function ColorPickerSwatch({
  className,
  ...props
}: React.ComponentProps<typeof UiColorPickerSwatch>) {
  return (
    <UiColorPickerSwatch
      className={mergeClassName(
        "size-7 shrink-0 rounded-md border border-input shadow-xs",
        className,
      )}
      style={{ background: "var(--color-picker-color)", ...props.style }}
      {...props}
    />
  );
}

export function ColorPickerSwatches({
  className,
  ...props
}: React.ComponentProps<typeof UiColorPickerSwatches>) {
  return (
    <UiColorPickerSwatches
      className={mergeClassName("flex flex-wrap gap-1.5", className)}
      {...props}
    />
  );
}

export function ColorPickerSwatchItem({
  className,
  ...props
}: React.ComponentProps<typeof UiColorPickerSwatchItem>) {
  return (
    <UiColorPickerSwatchItem
      className={mergeClassName(
        "size-6 shrink-0 rounded-md border border-input shadow-xs cursor-pointer outline-none data-[selected]:ring-2 data-[selected]:ring-foreground data-[selected]:ring-offset-1 focus-visible:ring-[3px] focus-visible:ring-ring/50",
        className,
      )}
      style={{ background: "var(--color-picker-color)", ...props.style }}
      {...props}
    />
  );
}

export {
  UiColorPickerAreaCanvas as ColorPickerAreaCanvas,
  UiColorPickerEyeDropper as ColorPickerEyeDropper,
  createColorPickerController,
};
