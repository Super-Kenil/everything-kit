"use client";

import * as React from "react";
import {
  Tooltip as UiTooltip,
  TooltipArrow as UiTooltipArrow,
  TooltipContent as UiTooltipContent,
  TooltipShortcut as UiTooltipShortcut,
  TooltipTrigger as UiTooltipTrigger,
  createTooltipController,
} from "@ui-sdk/react/tooltip";
import { mergeClassName } from "@/lib/utils";

export function Tooltip({
  delay = 250,
  ...props
}: React.ComponentProps<typeof UiTooltip>) {
  return <UiTooltip delay={delay} {...props} />;
}

export function TooltipTrigger(props: React.ComponentProps<typeof UiTooltipTrigger>) {
  return <UiTooltipTrigger {...props} />;
}

export function TooltipContent<Payload = unknown>({
  className,
  sideOffset = 6,
  ...props
}: React.ComponentProps<typeof UiTooltipContent<Payload>>) {
  return (
    <UiTooltipContent
      sideOffset={sideOffset}
      className={mergeClassName(
        "z-50 inline-flex w-fit items-center gap-1.5 rounded-md bg-foreground px-3 py-1.5 text-xs font-medium text-background shadow-md select-none transition-[opacity,transform] duration-150 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[instant]:transition-none",
        className,
      )}
      {...props}
    />
  );
}

export function TooltipShortcut({
  className,
  ...props
}: React.ComponentProps<typeof UiTooltipShortcut>) {
  return (
    <UiTooltipShortcut
      className={mergeClassName("font-mono text-[10px] opacity-75", className)}
      {...props}
    />
  );
}

export { UiTooltipArrow as TooltipArrow, createTooltipController };
