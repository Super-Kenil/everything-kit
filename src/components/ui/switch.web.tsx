"use client";

import * as React from "react";
import { Switch as UiSwitch, SwitchThumb as UiSwitchThumb } from "@ui-sdk/react/switch";
import { mergeClassName } from "@/lib/utils";

export function Switch({
  className,
  children,
  ...props
}: React.ComponentProps<typeof UiSwitch>) {
  return (
    <UiSwitch
      className={mergeClassName(
        "peer inline-flex h-[1.15rem] w-8 shrink-0 items-center rounded-full border border-transparent bg-input shadow-xs transition-all outline-none cursor-pointer focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 data-[checked]:bg-primary dark:bg-input/80 dark:data-[checked]:bg-primary",
        className,
      )}
      {...props}
    >
      {children ?? (
        <UiSwitchThumb className="pointer-events-none block size-4 rounded-full bg-background ring-0 transition-transform data-[checked]:translate-x-[calc(100%-2px)] data-[unchecked]:translate-x-0 dark:bg-foreground dark:data-[checked]:bg-primary-foreground" />
      )}
    </UiSwitch>
  );
}

export { UiSwitchThumb as SwitchThumb };
