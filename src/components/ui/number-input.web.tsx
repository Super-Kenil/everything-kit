"use client";

import * as React from "react";
import {
  NumberInput as UiNumberInput,
  NumberInputControl as UiNumberInputControl,
  NumberInputDecrement as UiNumberInputDecrement,
  NumberInputGroup as UiNumberInputGroup,
  NumberInputIncrement as UiNumberInputIncrement,
} from "@ui-sdk/react/number-input";
import { MinusIcon, PlusIcon } from "lucide-react";
import { mergeClassName } from "@/lib/utils";

export function NumberInput({
  className,
  ...props
}: React.ComponentProps<typeof UiNumberInput>) {
  return (
    <UiNumberInput
      className={mergeClassName("inline-flex min-w-0 flex-col gap-1", className)}
      {...props}
    />
  );
}

export function NumberInputGroup({
  className,
  ...props
}: React.ComponentProps<typeof UiNumberInputGroup>) {
  return (
    <UiNumberInputGroup
      className={mergeClassName(
        "inline-flex h-9 min-w-0 items-center overflow-hidden rounded-md border border-input bg-transparent text-foreground shadow-xs dark:bg-input/30 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50",
        className,
      )}
      {...props}
    />
  );
}

export function NumberInputControl({
  className,
  ...props
}: React.ComponentProps<typeof UiNumberInputControl>) {
  return (
    <UiNumberInputControl
      className={mergeClassName(
        "h-full min-w-0 flex-1 border-0 bg-transparent px-2.5 text-center font-mono text-sm tabular-nums text-foreground outline-none focus-visible:outline-none",
        className,
      )}
      {...props}
    />
  );
}

export function NumberInputDecrement({
  className,
  children,
  ...props
}: React.ComponentProps<typeof UiNumberInputDecrement>) {
  return (
    <UiNumberInputDecrement
      aria-label={props["aria-label"] ?? "Decrease"}
      className={mergeClassName(
        "inline-flex h-full w-8 shrink-0 items-center justify-center border-0 border-r border-input bg-transparent text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer disabled:pointer-events-none disabled:opacity-50",
        className,
      )}
      {...props}
    >
      {children ?? <MinusIcon className="size-3.5" aria-hidden="true" />}
    </UiNumberInputDecrement>
  );
}

export function NumberInputIncrement({
  className,
  children,
  ...props
}: React.ComponentProps<typeof UiNumberInputIncrement>) {
  return (
    <UiNumberInputIncrement
      aria-label={props["aria-label"] ?? "Increase"}
      className={mergeClassName(
        "inline-flex h-full w-8 shrink-0 items-center justify-center border-0 border-l border-input bg-transparent text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer disabled:pointer-events-none disabled:opacity-50",
        className,
      )}
      {...props}
    >
      {children ?? <PlusIcon className="size-3.5" aria-hidden="true" />}
    </UiNumberInputIncrement>
  );
}
