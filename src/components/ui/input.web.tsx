"use client";

import * as React from "react";
import {
  Input as UiInput,
  InputClear as UiInputClear,
  InputGroup as UiInputGroup,
} from "@ui-sdk/react/input";
import { XIcon } from "lucide-react";
import { mergeClassName } from "@/lib/utils";

export function Input({
  className,
  type = "text",
  ...props
}: React.ComponentProps<typeof UiInput>) {
  return (
    <UiInput
      type={type}
      className={mergeClassName(
        "flex h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-1 text-base text-foreground shadow-xs transition-[color,box-shadow] outline-none selection:bg-primary selection:text-primary-foreground placeholder:text-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40",
        className,
      )}
      {...props}
    />
  );
}

export function InputGroup({
  className,
  ...props
}: React.ComponentProps<typeof UiInputGroup>) {
  return (
    <UiInputGroup
      className={mergeClassName(
        "relative flex w-full min-w-0 items-center",
        className,
      )}
      {...props}
    />
  );
}

export function InputClear({
  className,
  children,
  ...props
}: React.ComponentProps<typeof UiInputClear>) {
  return (
    <UiInputClear
      aria-label={props["aria-label"] ?? "Clear"}
      className={mergeClassName(
        "inline-flex size-7 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer",
        className,
      )}
      {...props}
    >
      {children ?? <XIcon className="size-3.5" aria-hidden="true" />}
    </UiInputClear>
  );
}
