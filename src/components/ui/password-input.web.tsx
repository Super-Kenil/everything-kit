"use client";

import * as React from "react";
import {
  PasswordInput as UiPasswordInput,
  PasswordInputControl as UiPasswordInputControl,
  PasswordInputToggle as UiPasswordInputToggle,
} from "@ui-sdk/react/password-input";
import { EyeIcon, EyeOffIcon } from "lucide-react";
import { mergeClassName } from "@/lib/utils";

export function PasswordInput({
  className,
  ...props
}: React.ComponentProps<typeof UiPasswordInput>) {
  return (
    <UiPasswordInput
      className={mergeClassName(
        "relative flex h-9 w-full min-w-0 items-center overflow-hidden rounded-md border border-input bg-transparent shadow-xs focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50 dark:bg-input/30",
        className,
      )}
      {...props}
    />
  );
}

export function PasswordInputControl({
  className,
  ...props
}: React.ComponentProps<typeof UiPasswordInputControl>) {
  return (
    <UiPasswordInputControl
      className={mergeClassName(
        "h-full min-w-0 flex-1 border-0 bg-transparent px-3 py-1 text-base text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50 md:text-sm focus-visible:outline-none",
        className,
      )}
      {...props}
    />
  );
}

export function PasswordInputToggle({
  className,
  children,
  ...props
}: React.ComponentProps<typeof UiPasswordInputToggle>) {
  return (
    <UiPasswordInputToggle
      className={mergeClassName(
        "inline-flex h-full w-9 shrink-0 items-center justify-center border-0 bg-transparent text-muted-foreground hover:text-foreground cursor-pointer outline-none focus-visible:text-foreground",
        className,
      )}
      {...props}
    >
      {children ??
        ((state) =>
          state.visible ? (
            <EyeOffIcon className="size-4" aria-hidden="true" />
          ) : (
            <EyeIcon className="size-4" aria-hidden="true" />
          ))}
    </UiPasswordInputToggle>
  );
}
