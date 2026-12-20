"use client";

import * as React from "react";
import {
  Popover as UiPopover,
  PopoverArrow as UiPopoverArrow,
  PopoverClose as UiPopoverClose,
  PopoverContent as UiPopoverContent,
  PopoverDescription as UiPopoverDescription,
  PopoverTitle as UiPopoverTitle,
  PopoverTrigger as UiPopoverTrigger,
} from "@ui-sdk/react/popover";
import { mergeClassName } from "@/lib/utils";

export function Popover(props: React.ComponentProps<typeof UiPopover>) {
  return <UiPopover {...props} />;
}

export function PopoverTrigger(props: React.ComponentProps<typeof UiPopoverTrigger>) {
  return <UiPopoverTrigger {...props} />;
}

export function PopoverContent<Payload = unknown>({
  className,
  sideOffset = 6,
  ...props
}: React.ComponentProps<typeof UiPopoverContent<Payload>>) {
  return (
    <UiPopoverContent
      sideOffset={sideOffset}
      className={mergeClassName(
        "z-50 w-72 rounded-md border border-border bg-popover p-4 text-popover-foreground shadow-md outline-none transition-[opacity,transform] duration-150 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:scale-95 data-[ending-style]:opacity-0",
        className,
      )}
      {...props}
    />
  );
}

export function PopoverTitle({
  className,
  ...props
}: React.ComponentProps<typeof UiPopoverTitle>) {
  return (
    <UiPopoverTitle
      className={mergeClassName("text-sm font-semibold text-popover-foreground", className)}
      {...props}
    />
  );
}

export function PopoverDescription({
  className,
  ...props
}: React.ComponentProps<typeof UiPopoverDescription>) {
  return (
    <UiPopoverDescription
      className={mergeClassName("text-xs text-muted-foreground", className)}
      {...props}
    />
  );
}

export function PopoverClose(props: React.ComponentProps<typeof UiPopoverClose>) {
  return <UiPopoverClose {...props} />;
}

export function PopoverArrow(props: React.ComponentProps<typeof UiPopoverArrow>) {
  return <UiPopoverArrow {...props} />;
}
