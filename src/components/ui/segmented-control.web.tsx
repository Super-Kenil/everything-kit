"use client";

import * as React from "react";
import {
  SegmentedControl as UiSegmentedControl,
  SegmentedControlIndicator as UiSegmentedControlIndicator,
  SegmentedControlItem as UiSegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import { mergeClassName } from "@/lib/utils";

export function SegmentedControl<T extends string = string>({
  className,
  ...props
}: React.ComponentProps<typeof UiSegmentedControl<T>>) {
  return (
    <UiSegmentedControl
      className={mergeClassName(
        "relative inline-flex w-fit max-w-full flex-wrap items-center rounded-lg bg-muted p-[3px] text-muted-foreground select-none",
        className,
      )}
      {...props}
    />
  );
}

export function SegmentedControlItem({
  className,
  ...props
}: React.ComponentProps<typeof UiSegmentedControlItem>) {
  return (
    <UiSegmentedControlItem
      className={mergeClassName(
        "relative z-10 inline-flex h-7 flex-1 items-center justify-center gap-1.5 rounded-md border border-transparent px-2.5 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors cursor-pointer outline-none select-none hover:text-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 data-[checked]:text-foreground data-[selected]:text-foreground",
        className,
      )}
      {...props}
    />
  );
}

export function SegmentedControlIndicator({
  className,
  ...props
}: React.ComponentProps<typeof UiSegmentedControlIndicator>) {
  return (
    <UiSegmentedControlIndicator
      className={mergeClassName(
        "pointer-events-none rounded-md bg-background shadow-xs",
        className,
      )}
      {...props}
    />
  );
}
