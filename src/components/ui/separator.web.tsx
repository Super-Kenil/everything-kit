"use client";

import * as React from "react";
import { Separator as UiSeparator } from "@ui-sdk/react/separator";
import { mergeClassName } from "@/lib/utils";

export function Separator({
  className,
  orientation = "horizontal",
  decorative = true,
  ...props
}: React.ComponentProps<typeof UiSeparator>) {
  return (
    <UiSeparator
      orientation={orientation}
      decorative={decorative}
      className={mergeClassName(
        "shrink-0 bg-border data-[orientation=horizontal]:h-px data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-px",
        className,
      )}
      {...props}
    />
  );
}
