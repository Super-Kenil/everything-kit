"use client";

import * as React from "react";
import {
  Radio as UiRadio,
  RadioGroup as UiRadioGroup,
  RadioIndicator as UiRadioIndicator,
} from "@ui-sdk/react/radio";
import { CircleIcon } from "lucide-react";
import { mergeClassName } from "@/lib/utils";

export function RadioGroup<T extends string = string>({
  className,
  ...props
}: React.ComponentProps<typeof UiRadioGroup<T>>) {
  return (
    <UiRadioGroup
      className={mergeClassName("grid gap-2", className)}
      {...props}
    />
  );
}

export function Radio({
  className,
  children,
  ...props
}: React.ComponentProps<typeof UiRadio>) {
  return (
    <UiRadio
      className={mergeClassName(
        "relative inline-flex aspect-square size-4 shrink-0 items-center justify-center rounded-full border border-input bg-background text-primary shadow-xs transition-[color,box-shadow] outline-none cursor-pointer focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 data-[checked]:border-primary dark:bg-input/30 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40",
        className,
      )}
      {...props}
    >
      {children ?? (
        <UiRadioIndicator className="flex items-center justify-center">
          <CircleIcon className="size-2 fill-primary text-primary" aria-hidden="true" />
        </UiRadioIndicator>
      )}
    </UiRadio>
  );
}

export { Radio as RadioGroupItem, UiRadioIndicator as RadioIndicator };
