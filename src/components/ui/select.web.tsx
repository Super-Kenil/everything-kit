"use client";

import * as React from "react";
import {
  Select as UiSelect,
  SelectClear as UiSelectClear,
  SelectContent as UiSelectContent,
  SelectEmpty as UiSelectEmpty,
  SelectGroup as UiSelectGroup,
  SelectGroupLabel as UiSelectGroupLabel,
  SelectInput as UiSelectInput,
  SelectItem as UiSelectItem,
  SelectItemIcon as UiSelectItemIcon,
  SelectItemIndicator as UiSelectItemIndicator,
  SelectItemText as UiSelectItemText,
  SelectLabel as UiSelectLabel,
  SelectList as UiSelectList,
  SelectSeparator as UiSelectSeparator,
  SelectTrigger as UiSelectTrigger,
  SelectValue as UiSelectValue,
  SelectValueIcon as UiSelectValueIcon,
} from "@ui-sdk/react/select";
import { CheckIcon, ChevronDownIcon, XIcon } from "lucide-react";
import { mergeClassName } from "@/lib/utils";

export { UiSelect as Select };

export function SelectLabel({
  className,
  ...props
}: React.ComponentProps<typeof UiSelectLabel>) {
  return (
    <UiSelectLabel
      className={mergeClassName("text-sm leading-none font-medium text-foreground", className)}
      {...props}
    />
  );
}

export function SelectTrigger({
  className,
  children,
  ...props
}: React.ComponentProps<typeof UiSelectTrigger>) {
  return (
    <UiSelectTrigger
      className={mergeClassName(
        "flex h-9 w-full min-w-0 items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 py-2 text-sm whitespace-nowrap text-foreground shadow-xs transition-[color,box-shadow] outline-none cursor-pointer data-[placeholder]:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:bg-input/30 dark:hover:bg-input/50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      {...props}
    >
      {(state) => (
        <>
          {typeof children === "function" ? children(state) : (children ?? <SelectValue />)}
          <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground opacity-60" aria-hidden="true" />
        </>
      )}
    </UiSelectTrigger>
  );
}

export function SelectValue({
  className,
  ...props
}: React.ComponentProps<typeof UiSelectValue>) {
  return (
    <UiSelectValue
      className={mergeClassName("min-w-0 truncate text-left", className)}
      {...props}
    />
  );
}

export function SelectContent({
  className,
  sideOffset = 4,
  ...props
}: React.ComponentProps<typeof UiSelectContent>) {
  return (
    <UiSelectContent
      sideOffset={sideOffset}
      className={mergeClassName(
        "z-50 max-h-[min(24rem,var(--available-height,24rem))] min-w-[max(8rem,var(--anchor-width))] overflow-x-hidden overflow-y-auto rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-md outline-none transition-[opacity,transform] duration-150 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:scale-95 data-[ending-style]:opacity-0",
        className,
      )}
      {...props}
    />
  );
}

export function SelectList({
  className,
  ...props
}: React.ComponentProps<typeof UiSelectList>) {
  return <UiSelectList className={mergeClassName("flex flex-col gap-0.5", className)} {...props} />;
}

export function SelectItem({
  className,
  children,
  hideIndicator = false,
  ...props
}: React.ComponentProps<typeof UiSelectItem> & { hideIndicator?: boolean }) {
  return (
    <UiSelectItem
      className={mergeClassName(
        "relative flex w-full items-center gap-2 rounded-sm py-1.5 pr-8 pl-2 text-sm text-popover-foreground outline-none select-none cursor-pointer data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
        className,
      )}
      {...props}
    >
      {(state) => (
        <>
          {typeof children === "function" ? children(state) : children}
          {!hideIndicator && (
            <span className="pointer-events-none absolute right-2 flex size-3.5 items-center justify-center">
              <UiSelectItemIndicator>
                <CheckIcon className="size-4" aria-hidden="true" />
              </UiSelectItemIndicator>
            </span>
          )}
        </>
      )}
    </UiSelectItem>
  );
}

export function SelectGroup({
  className,
  ...props
}: React.ComponentProps<typeof UiSelectGroup>) {
  return <UiSelectGroup className={mergeClassName("p-0.5", className)} {...props} />;
}

export function SelectGroupLabel({
  className,
  ...props
}: React.ComponentProps<typeof UiSelectGroupLabel>) {
  return (
    <UiSelectGroupLabel
      className={mergeClassName("px-2 py-1.5 text-xs font-medium text-muted-foreground", className)}
      {...props}
    />
  );
}

export function SelectSeparator({
  className,
  ...props
}: React.ComponentProps<typeof UiSelectSeparator>) {
  return (
    <UiSelectSeparator
      className={mergeClassName("-mx-1 my-1 h-px bg-border pointer-events-none", className)}
      {...props}
    />
  );
}

export function SelectInput({
  className,
  ...props
}: React.ComponentProps<typeof UiSelectInput>) {
  return (
    <UiSelectInput
      className={mergeClassName(
        "mb-1 flex h-8 w-full rounded-sm border border-input bg-transparent px-2.5 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring",
        className,
      )}
      {...props}
    />
  );
}

export function SelectEmpty({
  className,
  ...props
}: React.ComponentProps<typeof UiSelectEmpty>) {
  return (
    <UiSelectEmpty
      className={mergeClassName("py-4 text-center text-sm text-muted-foreground empty:hidden empty:p-0", className)}
      {...props}
    />
  );
}

export function SelectClear({
  className,
  children,
  ...props
}: React.ComponentProps<typeof UiSelectClear>) {
  return (
    <UiSelectClear
      aria-label={props["aria-label"] ?? "Clear selection"}
      className={mergeClassName(
        "inline-flex size-6 items-center justify-center rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer",
        className,
      )}
      {...props}
    >
      {children ?? <XIcon className="size-3.5" aria-hidden="true" />}
    </UiSelectClear>
  );
}

export {
  UiSelectItemIcon as SelectItemIcon,
  UiSelectItemIndicator as SelectItemIndicator,
  UiSelectItemText as SelectItemText,
  UiSelectValueIcon as SelectValueIcon,
};
