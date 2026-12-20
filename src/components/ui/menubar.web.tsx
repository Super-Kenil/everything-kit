"use client";

import * as React from "react";
import { Menubar as UiMenubar, createMenubarController } from "@ui-sdk/react/menubar";
import { mergeClassName } from "@/lib/utils";

export function Menubar({
  className,
  ...props
}: React.ComponentProps<typeof UiMenubar>) {
  return (
    <UiMenubar
      className={mergeClassName(
        "flex h-9 items-center gap-1 rounded-md border border-border bg-background p-1 shadow-xs",
        className,
      )}
      {...props}
    />
  );
}

export { createMenubarController };
