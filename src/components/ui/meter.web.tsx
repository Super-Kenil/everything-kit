"use client";

import * as React from "react";
import {
  Meter as UiMeter,
  MeterIndicator as UiMeterIndicator,
  MeterLabel as UiMeterLabel,
  MeterTrack as UiMeterTrack,
  MeterValue as UiMeterValue,
} from "@ui-sdk/react/meter";
import { mergeClassName } from "@/lib/utils";

export function Meter({
  className,
  children,
  ...props
}: React.ComponentProps<typeof UiMeter>) {
  return (
    <UiMeter
      className={mergeClassName("flex w-full flex-col gap-1.5", className)}
      {...props}
    >
      {children ?? (
        <MeterTrack>
          <MeterIndicator />
        </MeterTrack>
      )}
    </UiMeter>
  );
}

export function MeterTrack({
  className,
  ...props
}: React.ComponentProps<typeof UiMeterTrack>) {
  return (
    <UiMeterTrack
      className={mergeClassName(
        "relative h-2 w-full overflow-hidden rounded-full bg-primary/20",
        className,
      )}
      {...props}
    />
  );
}

export function MeterIndicator({
  className,
  ...props
}: React.ComponentProps<typeof UiMeterIndicator>) {
  return (
    <UiMeterIndicator
      className={mergeClassName("h-full bg-primary transition-[width] duration-150", className)}
      {...props}
    />
  );
}

export function MeterLabel({
  className,
  ...props
}: React.ComponentProps<typeof UiMeterLabel>) {
  return (
    <UiMeterLabel
      className={mergeClassName("text-xs font-medium text-foreground", className)}
      {...props}
    />
  );
}

export function MeterValue({
  className,
  ...props
}: React.ComponentProps<typeof UiMeterValue>) {
  return (
    <UiMeterValue
      className={mergeClassName("font-mono text-xs text-muted-foreground tabular-nums", className)}
      {...props}
    />
  );
}
