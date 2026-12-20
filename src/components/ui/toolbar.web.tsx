"use client";

import * as React from "react";
import {
  Toolbar as UiToolbar,
  ToolbarButton as UiToolbarButton,
  ToolbarGroup as UiToolbarGroup,
  ToolbarInput as UiToolbarInput,
  ToolbarLink as UiToolbarLink,
  ToolbarSeparator as UiToolbarSeparator,
  createToolbarController,
} from "@ui-sdk/react/toolbar";
import { mergeClassName } from "@/lib/utils";

export function Toolbar({
  className,
  ...props
}: React.ComponentProps<typeof UiToolbar>) {
  return (
    <UiToolbar
      className={mergeClassName(
        "flex items-center gap-1 rounded-md border border-border bg-background p-1",
        className,
      )}
      {...props}
    />
  );
}

export function ToolbarButton({
  className,
  ...props
}: React.ComponentProps<typeof UiToolbarButton>) {
  return (
    <UiToolbarButton
      className={mergeClassName(
        "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-md border border-transparent bg-transparent px-2.5 text-sm font-medium text-foreground transition-colors outline-none cursor-pointer hover:bg-accent hover:text-accent-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

export function ToolbarGroup({
  className,
  ...props
}: React.ComponentProps<typeof UiToolbarGroup>) {
  return (
    <UiToolbarGroup
      className={mergeClassName("flex items-center gap-1", className)}
      {...props}
    />
  );
}

export function ToolbarSeparator({
  className,
  ...props
}: React.ComponentProps<typeof UiToolbarSeparator>) {
  return (
    <UiToolbarSeparator
      className={mergeClassName("mx-1 h-5 w-px shrink-0 bg-border data-[orientation=horizontal]:h-px data-[orientation=horizontal]:w-full", className)}
      {...props}
    />
  );
}

export function ToolbarInput({
  className,
  ...props
}: React.ComponentProps<typeof UiToolbarInput>) {
  return (
    <UiToolbarInput
      className={mergeClassName(
        "h-8 rounded-md border border-input bg-transparent px-2.5 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
        className,
      )}
      {...props}
    />
  );
}

export function ToolbarLink({
  className,
  ...props
}: React.ComponentProps<typeof UiToolbarLink>) {
  return (
    <UiToolbarLink
      className={mergeClassName(
        "inline-flex h-8 items-center rounded-md px-2.5 text-sm font-medium text-foreground hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50",
        className,
      )}
      {...props}
    />
  );
}

export { createToolbarController };
