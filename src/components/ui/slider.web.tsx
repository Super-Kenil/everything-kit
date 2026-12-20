"use client";

import * as React from "react";
import {
  Slider as UiSlider,
  SliderControl as UiSliderControl,
  SliderIndicator as UiSliderIndicator,
  SliderThumb as UiSliderThumb,
  SliderTrack as UiSliderTrack,
  SliderValue as UiSliderValue,
} from "@ui-sdk/react/slider";
import { mergeClassName } from "@/lib/utils";

export function Slider<Value extends number | number[] = number | number[]>({
  className,
  children,
  ...props
}: React.ComponentProps<typeof UiSlider<Value>>) {
  const thumbCount = Array.isArray(props.value ?? props.defaultValue)
    ? ((props.value ?? props.defaultValue) as number[]).length
    : 1;

  return (
    <UiSlider
      className={mergeClassName("relative flex w-full touch-none items-center select-none data-[disabled]:opacity-50", className)}
      {...props}
    >
      {children ?? (
        <SliderControl>
          <SliderTrack>
            <SliderIndicator />
            {Array.from({ length: thumbCount }, (_, i) => (
              <SliderThumb key={i} index={thumbCount > 1 ? i : undefined} />
            ))}
          </SliderTrack>
        </SliderControl>
      )}
    </UiSlider>
  );
}

export function SliderControl({
  className,
  ...props
}: React.ComponentProps<typeof UiSliderControl>) {
  return (
    <UiSliderControl
      className={mergeClassName(
        "relative flex h-5 w-full touch-none items-center select-none cursor-pointer",
        className,
      )}
      {...props}
    />
  );
}

export function SliderTrack({
  className,
  ...props
}: React.ComponentProps<typeof UiSliderTrack>) {
  return (
    <UiSliderTrack
      className={mergeClassName(
        "relative h-1.5 w-full grow rounded-full bg-muted ring-1 ring-inset ring-border",
        className,
      )}
      {...props}
    />
  );
}

export function SliderIndicator({
  className,
  ...props
}: React.ComponentProps<typeof UiSliderIndicator>) {
  return (
    <UiSliderIndicator
      className={mergeClassName("absolute h-full rounded-full bg-primary", className)}
      {...props}
    />
  );
}

export function SliderThumb({
  className,
  ...props
}: React.ComponentProps<typeof UiSliderThumb>) {
  return (
    <UiSliderThumb
      className={mergeClassName(
        "block size-4 shrink-0 rounded-full border border-primary bg-background shadow-sm ring-ring/50 transition-[color,box-shadow] outline-none hover:ring-4 has-[:focus-visible]:ring-4 disabled:pointer-events-none",
        className,
      )}
      {...props}
    />
  );
}

export function SliderValue({
  className,
  ...props
}: React.ComponentProps<typeof UiSliderValue>) {
  return (
    <UiSliderValue
      className={mergeClassName("font-mono text-xs text-muted-foreground tabular-nums", className)}
      {...props}
    />
  );
}
