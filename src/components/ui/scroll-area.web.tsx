"use client";

import * as React from "react";
import {
  ScrollArea as UiScrollArea,
  ScrollAreaContent as UiScrollAreaContent,
  ScrollAreaCorner as UiScrollAreaCorner,
  ScrollAreaScrollbar as UiScrollAreaScrollbar,
  ScrollAreaThumb as UiScrollAreaThumb,
  ScrollAreaViewport as UiScrollAreaViewport,
  createScrollAreaController,
} from "@ui-sdk/react/scroll-area";
import { mergeClassName } from "@/lib/utils";

export function ScrollArea({
  className,
  children,
  ...props
}: React.ComponentProps<typeof UiScrollArea>) {
  return (
    <UiScrollArea className={mergeClassName("relative overflow-hidden", className)} {...props}>
      <UiScrollAreaViewport className="size-full rounded-[inherit] outline-none">
        <UiScrollAreaContent>{children}</UiScrollAreaContent>
      </UiScrollAreaViewport>
      <UiScrollAreaScrollbar
        orientation="vertical"
        className="flex w-2 touch-none p-0.5 select-none"
      >
        <UiScrollAreaThumb className="relative flex-1 rounded-full bg-border" />
      </UiScrollAreaScrollbar>
      <UiScrollAreaCorner />
    </UiScrollArea>
  );
}

export {
  UiScrollAreaContent as ScrollAreaContent,
  UiScrollAreaCorner as ScrollAreaCorner,
  UiScrollAreaScrollbar as ScrollAreaScrollbar,
  UiScrollAreaThumb as ScrollAreaThumb,
  UiScrollAreaViewport as ScrollAreaViewport,
  createScrollAreaController,
};
