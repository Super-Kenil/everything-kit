"use client";

import * as React from "react";
import {
  Combobox as UiCombobox,
  ComboboxClear as UiComboboxClear,
  ComboboxContent as UiComboboxContent,
  ComboboxEmpty as UiComboboxEmpty,
  ComboboxGroup as UiComboboxGroup,
  ComboboxGroupLabel as UiComboboxGroupLabel,
  ComboboxInput as UiComboboxInput,
  ComboboxItem as UiComboboxItem,
  ComboboxItemIcon as UiComboboxItemIcon,
  ComboboxItemIndicator as UiComboboxItemIndicator,
  ComboboxItemText as UiComboboxItemText,
  ComboboxLabel as UiComboboxLabel,
  ComboboxList as UiComboboxList,
  ComboboxSeparator as UiComboboxSeparator,
  ComboboxTrigger as UiComboboxTrigger,
} from "@ui-sdk/react/combobox";
import { CheckIcon, ChevronDownIcon, XIcon } from "lucide-react";
import { mergeClassName } from "@/lib/utils";

export { UiCombobox as Combobox };

export function ComboboxLabel({
  className,
  ...props
}: React.ComponentProps<typeof UiComboboxLabel>) {
  return (
    <UiComboboxLabel
      className={mergeClassName("text-sm leading-none font-medium text-foreground", className)}
      {...props}
    />
  );
}

export function ComboboxInput({
  className,
  ...props
}: React.ComponentProps<typeof UiComboboxInput>) {
  return (
    <UiComboboxInput
      className={mergeClassName(
        "flex h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-1 text-sm text-foreground shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

export function ComboboxTrigger({
  className,
  children,
  ...props
}: React.ComponentProps<typeof UiComboboxTrigger>) {
  return (
    <UiComboboxTrigger
      aria-label={props["aria-label"] ?? "Show options"}
      className={mergeClassName(
        "inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-input bg-background text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer",
        className,
      )}
      {...props}
    >
      {children ?? <ChevronDownIcon className="size-4" aria-hidden="true" />}
    </UiComboboxTrigger>
  );
}

export function ComboboxClear({
  className,
  children,
  ...props
}: React.ComponentProps<typeof UiComboboxClear>) {
  return (
    <UiComboboxClear
      aria-label={props["aria-label"] ?? "Clear"}
      className={mergeClassName(
        "inline-flex size-7 items-center justify-center rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer",
        className,
      )}
      {...props}
    >
      {children ?? <XIcon className="size-3.5" aria-hidden="true" />}
    </UiComboboxClear>
  );
}

export function ComboboxContent({
  className,
  sideOffset = 4,
  ...props
}: React.ComponentProps<typeof UiComboboxContent>) {
  return (
    <UiComboboxContent
      sideOffset={sideOffset}
      className={mergeClassName(
        "z-50 max-h-[min(22rem,var(--available-height,22rem))] min-w-[max(8rem,var(--anchor-width))] overflow-x-hidden overflow-y-auto rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-md outline-none",
        className,
      )}
      {...props}
    />
  );
}

export function ComboboxList({
  className,
  ...props
}: React.ComponentProps<typeof UiComboboxList>) {
  return <UiComboboxList className={mergeClassName("flex flex-col gap-0.5", className)} {...props} />;
}

export function ComboboxEmpty({
  className,
  ...props
}: React.ComponentProps<typeof UiComboboxEmpty>) {
  return (
    <UiComboboxEmpty
      className={mergeClassName("py-4 text-center text-sm text-muted-foreground empty:hidden empty:p-0", className)}
      {...props}
    />
  );
}

export function ComboboxItem({
  className,
  children,
  hideIndicator = false,
  ...props
}: React.ComponentProps<typeof UiComboboxItem> & { hideIndicator?: boolean }) {
  return (
    <UiComboboxItem
      className={mergeClassName(
        "relative flex items-center gap-2 rounded-sm py-1.5 pr-8 pl-2 text-sm outline-none select-none cursor-pointer data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
        className,
      )}
      {...props}
    >
      {(state) => (
        <>
          {typeof children === "function" ? children(state) : children}
          {!hideIndicator && (
            <span className="pointer-events-none absolute right-2 flex size-3.5 items-center justify-center">
              <UiComboboxItemIndicator>
                <CheckIcon className="size-4" aria-hidden="true" />
              </UiComboboxItemIndicator>
            </span>
          )}
        </>
      )}
    </UiComboboxItem>
  );
}

export {
  UiComboboxGroup as ComboboxGroup,
  UiComboboxGroupLabel as ComboboxGroupLabel,
  UiComboboxItemIcon as ComboboxItemIcon,
  UiComboboxItemIndicator as ComboboxItemIndicator,
  UiComboboxItemText as ComboboxItemText,
  UiComboboxSeparator as ComboboxSeparator,
};
