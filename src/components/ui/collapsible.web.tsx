"use client";

import * as React from "react";
import {
  Collapsible as UiCollapsible,
  CollapsiblePanel as UiCollapsiblePanel,
  CollapsibleTrigger as UiCollapsibleTrigger,
  createCollapsibleController,
} from "@ui-sdk/react/collapsible";
import { mergeClassName } from "@/lib/utils";

export function Collapsible({
  className,
  ...props
}: React.ComponentProps<typeof UiCollapsible>) {
  return <UiCollapsible className={mergeClassName("w-full", className)} {...props} />;
}

export function CollapsibleTrigger({
  className,
  ...props
}: React.ComponentProps<typeof UiCollapsibleTrigger>) {
  return (
    <UiCollapsibleTrigger
      className={mergeClassName(
        "cursor-pointer outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
        className,
      )}
      {...props}
    />
  );
}

export function CollapsiblePanel({
  className,
  ...props
}: React.ComponentProps<typeof UiCollapsiblePanel>) {
  return <UiCollapsiblePanel className={className} {...props} />;
}

export { createCollapsibleController };
