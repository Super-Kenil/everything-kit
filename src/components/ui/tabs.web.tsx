"use client";

import * as React from "react";
import {
  Tabs as UiTabs,
  TabsIndicator as UiTabsIndicator,
  TabsList as UiTabsList,
  TabsPanel as UiTabsPanel,
  TabsTab as UiTabsTab,
} from "@ui-sdk/react/tabs";
import { mergeClassName } from "@/lib/utils";

export function Tabs({
  className,
  ...props
}: React.ComponentProps<typeof UiTabs>) {
  return <UiTabs className={mergeClassName("flex min-w-0 flex-col gap-2", className)} {...props} />;
}

export function TabsList({
  className,
  ...props
}: React.ComponentProps<typeof UiTabsList>) {
  return (
    <UiTabsList
      className={mergeClassName(
        "relative inline-flex h-9 w-fit items-center justify-center rounded-lg bg-muted p-[3px] text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

export function TabsTab({
  className,
  ...props
}: React.ComponentProps<typeof UiTabsTab>) {
  return (
    <UiTabsTab
      className={mergeClassName(
        "relative z-10 inline-flex h-[calc(100%-1px)] flex-1 items-center justify-center gap-1.5 rounded-md border border-transparent px-2.5 py-1 text-sm font-medium whitespace-nowrap text-muted-foreground transition-[color,box-shadow] cursor-pointer outline-none hover:text-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 data-[selected]:text-foreground [[data-slot=tabs-list]:not(:has([data-slot=tabs-indicator]))_&[data-selected]]:bg-background [[data-slot=tabs-list]:not(:has([data-slot=tabs-indicator]))_&[data-selected]]:shadow-xs dark:[[data-slot=tabs-list]:not(:has([data-slot=tabs-indicator]))_&[data-selected]]:border-input dark:[[data-slot=tabs-list]:not(:has([data-slot=tabs-indicator]))_&[data-selected]]:bg-input/30",
        className,
      )}
      {...props}
    />
  );
}

export function TabsPanel({
  className,
  ...props
}: React.ComponentProps<typeof UiTabsPanel>) {
  return (
    <UiTabsPanel
      className={mergeClassName("flex-1 outline-none", className)}
      {...props}
    />
  );
}

export function TabsIndicator({
  className,
  ...props
}: React.ComponentProps<typeof UiTabsIndicator>) {
  return (
    <UiTabsIndicator
      className={mergeClassName("pointer-events-none rounded-md bg-background shadow-xs", className)}
      {...props}
    />
  );
}
