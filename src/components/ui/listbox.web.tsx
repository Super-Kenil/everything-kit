"use client";

import * as React from "react";
import {
  Listbox as UiListbox,
  ListboxGroup as UiListboxGroup,
  ListboxGroupLabel as UiListboxGroupLabel,
  ListboxItem as UiListboxItem,
  ListboxItemIcon as UiListboxItemIcon,
  ListboxItemIndicator as UiListboxItemIndicator,
  ListboxSeparator as UiListboxSeparator,
  createListboxController,
} from "@ui-sdk/react/listbox";
import { CheckIcon } from "lucide-react";
import { mergeClassName } from "@/lib/utils";

const Listbox = (({
  className,
  ...props
}: React.ComponentProps<typeof UiListbox<any, any>>) => (
  <UiListbox
    className={mergeClassName(
      "flex flex-col gap-0.5 rounded-md border border-border bg-background p-1 text-foreground outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
      className,
    )}
    {...props}
  />
)) as typeof UiListbox;

export { Listbox };

export function ListboxItem({
  className,
  children,
  hideIndicator = false,
  ...props
}: React.ComponentProps<typeof UiListboxItem> & { hideIndicator?: boolean }) {
  return (
    <UiListboxItem
      className={mergeClassName(
        "relative flex items-center gap-2 rounded-sm px-2.5 py-1.5 text-sm outline-none select-none cursor-pointer hover:bg-accent/60 focus-visible:bg-accent data-[highlighted]:bg-accent data-[selected]:bg-accent data-[selected]:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
        className,
      )}
      {...props}
    >
      {(state) => (
        <>
          {typeof children === "function" ? children(state) : children}
          {!hideIndicator && (
            <span className="ml-auto flex size-4 shrink-0 items-center justify-center">
              <UiListboxItemIndicator>
                <CheckIcon className="size-4" aria-hidden="true" />
              </UiListboxItemIndicator>
            </span>
          )}
        </>
      )}
    </UiListboxItem>
  );
}

export function ListboxGroup({
  className,
  ...props
}: React.ComponentProps<typeof UiListboxGroup>) {
  return <UiListboxGroup className={mergeClassName("p-0.5", className)} {...props} />;
}

export function ListboxGroupLabel({
  className,
  ...props
}: React.ComponentProps<typeof UiListboxGroupLabel>) {
  return (
    <UiListboxGroupLabel
      className={mergeClassName("px-2 py-1.5 text-xs font-medium text-muted-foreground", className)}
      {...props}
    />
  );
}

export function ListboxSeparator({
  className,
  ...props
}: React.ComponentProps<typeof UiListboxSeparator>) {
  return (
    <UiListboxSeparator
      className={mergeClassName("-mx-1 my-1 h-px bg-border", className)}
      {...props}
    />
  );
}

export {
  UiListboxItemIcon as ListboxItemIcon,
  UiListboxItemIndicator as ListboxItemIndicator,
  createListboxController,
};
