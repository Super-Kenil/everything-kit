"use client";

import * as React from "react";
import {
  Checkbox as UiCheckbox,
  CheckboxGroup as UiCheckboxGroup,
  CheckboxIndicator as UiCheckboxIndicator,
} from "@ui-sdk/react/checkbox";
import { CheckIcon, MinusIcon } from "lucide-react";
import { mergeClassName } from "@/lib/utils";

export function Checkbox({
  className,
  children,
  ...props
}: React.ComponentProps<typeof UiCheckbox>) {
  return (
    <UiCheckbox
      className={mergeClassName(
        "peer inline-flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-input bg-background text-primary-foreground shadow-xs transition-shadow outline-none cursor-pointer focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 data-[checked]:border-primary data-[checked]:bg-primary data-[indeterminate]:border-primary data-[indeterminate]:bg-primary dark:bg-input/30 dark:data-[checked]:bg-primary aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40",
        className,
      )}
      {...props}
    >
      {children ?? (
        <UiCheckboxIndicator className="flex items-center justify-center text-current">
          {(state) =>
            state.indeterminate ? (
              <MinusIcon className="size-3.5 stroke-[2.5]" aria-hidden="true" />
            ) : (
              <CheckIcon className="size-3.5 stroke-[2.5]" aria-hidden="true" />
            )
          }
        </UiCheckboxIndicator>
      )}
    </UiCheckbox>
  );
}

export function CheckboxGroup<T extends string = string>({
  className,
  ...props
}: React.ComponentProps<typeof UiCheckboxGroup<T>>) {
  return (
    <UiCheckboxGroup
      className={mergeClassName("flex flex-col gap-2", className)}
      {...props}
    />
  );
}

export { UiCheckboxIndicator as CheckboxIndicator };
