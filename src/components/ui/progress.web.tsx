"use client";

import * as React from "react";
import {
  Progress as UiProgress,
  ProgressIndicator as UiProgressIndicator,
  ProgressLabel as UiProgressLabel,
  ProgressTrack as UiProgressTrack,
  ProgressValue as UiProgressValue,
} from "@ui-sdk/react/progress";
import { mergeClassName } from "@/lib/utils";

export function Progress({
  className,
  children,
  ...props
}: React.ComponentProps<typeof UiProgress>) {
  return (
    <UiProgress
      className={mergeClassName("flex w-full flex-col gap-1.5", className)}
      {...props}
    >
      {children ?? (
        <ProgressTrack>
          <ProgressIndicator />
        </ProgressTrack>
      )}
    </UiProgress>
  );
}

export function ProgressTrack({
  className,
  ...props
}: React.ComponentProps<typeof UiProgressTrack>) {
  return (
    <UiProgressTrack
      className={mergeClassName(
        "relative h-2 w-full overflow-hidden rounded-full bg-primary/20",
        className,
      )}
      {...props}
    />
  );
}

export function ProgressIndicator({
  className,
  ...props
}: React.ComponentProps<typeof UiProgressIndicator>) {
  return (
    <UiProgressIndicator
      className={mergeClassName(
        "h-full bg-primary transition-[width] duration-200 ease-out data-[indeterminate]:w-1/3 data-[indeterminate]:animate-pulse",
        className,
      )}
      {...props}
    />
  );
}

export function ProgressLabel({
  className,
  ...props
}: React.ComponentProps<typeof UiProgressLabel>) {
  return (
    <UiProgressLabel
      className={mergeClassName("text-xs font-medium text-foreground", className)}
      {...props}
    />
  );
}

export function ProgressValue({
  className,
  ...props
}: React.ComponentProps<typeof UiProgressValue>) {
  return (
    <UiProgressValue
      className={mergeClassName("font-mono text-xs text-muted-foreground tabular-nums", className)}
      {...props}
    />
  );
}
