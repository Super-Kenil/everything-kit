"use client";

import * as React from "react";
import {
  Menu as UiMenu,
  MenuCheckboxItem as UiMenuCheckboxItem,
  MenuContent as UiMenuContent,
  MenuContextTrigger as UiMenuContextTrigger,
  MenuGroup as UiMenuGroup,
  MenuGroupLabel as UiMenuGroupLabel,
  MenuItem as UiMenuItem,
  MenuItemIcon as UiMenuItemIcon,
  MenuItemIndicator as UiMenuItemIndicator,
  MenuRadioGroup as UiMenuRadioGroup,
  MenuRadioItem as UiMenuRadioItem,
  MenuSeparator as UiMenuSeparator,
  MenuShortcut as UiMenuShortcut,
  MenuSub as UiMenuSub,
  MenuSubContent as UiMenuSubContent,
  MenuSubTrigger as UiMenuSubTrigger,
  MenuTrigger as UiMenuTrigger,
  createMenuController,
} from "@ui-sdk/react/menu";
import { CheckIcon, ChevronRightIcon, CircleIcon } from "lucide-react";
import { mergeClassName } from "@/lib/utils";

export function Menu(props: React.ComponentProps<typeof UiMenu>) {
  return <UiMenu {...props} />;
}

export function MenuTrigger(props: React.ComponentProps<typeof UiMenuTrigger>) {
  return <UiMenuTrigger {...props} />;
}

export function MenuContextTrigger(props: React.ComponentProps<typeof UiMenuContextTrigger>) {
  return <UiMenuContextTrigger {...props} />;
}

export function MenuContent<Payload = unknown>({
  className,
  sideOffset = 4,
  ...props
}: React.ComponentProps<typeof UiMenuContent<Payload>>) {
  return (
    <UiMenuContent
      sideOffset={sideOffset}
      className={mergeClassName(
        "z-50 max-h-[min(24rem,var(--available-height,24rem))] min-w-[10rem] overflow-x-hidden overflow-y-auto rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-md outline-none transition-[opacity,transform] duration-150 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:scale-95 data-[ending-style]:opacity-0",
        className,
      )}
      {...props}
    />
  );
}

export function MenuGroup({
  className,
  ...props
}: React.ComponentProps<typeof UiMenuGroup>) {
  return <UiMenuGroup className={mergeClassName("p-0.5", className)} {...props} />;
}

export function MenuGroupLabel({
  className,
  ...props
}: React.ComponentProps<typeof UiMenuGroupLabel>) {
  return (
    <UiMenuGroupLabel
      className={mergeClassName("px-2 py-1.5 text-xs font-medium text-muted-foreground", className)}
      {...props}
    />
  );
}

export function MenuItem({
  className,
  destructive,
  ...props
}: React.ComponentProps<typeof UiMenuItem>) {
  return (
    <UiMenuItem
      destructive={destructive}
      className={mergeClassName(
        "relative flex items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none select-none cursor-pointer data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[destructive]:text-destructive data-[destructive]:data-[highlighted]:bg-destructive/10 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      {...props}
    />
  );
}

export function MenuCheckboxItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof UiMenuCheckboxItem>) {
  return (
    <UiMenuCheckboxItem
      className={mergeClassName(
        "relative flex items-center gap-2 rounded-sm py-1.5 pr-2 pl-8 text-sm outline-none select-none cursor-pointer data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
        className,
      )}
      {...props}
    >
      {(state) => (
        <>
          <span className="pointer-events-none absolute left-2 flex size-3.5 items-center justify-center">
            <UiMenuItemIndicator>
              <CheckIcon className="size-4" aria-hidden="true" />
            </UiMenuItemIndicator>
          </span>
          {typeof children === "function" ? children(state) : children}
        </>
      )}
    </UiMenuCheckboxItem>
  );
}

export function MenuRadioGroup<T extends string = string>(
  props: React.ComponentProps<typeof UiMenuRadioGroup<T>>,
) {
  return <UiMenuRadioGroup {...props} />;
}

export function MenuRadioItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof UiMenuRadioItem>) {
  return (
    <UiMenuRadioItem
      className={mergeClassName(
        "relative flex items-center gap-2 rounded-sm py-1.5 pr-2 pl-8 text-sm outline-none select-none cursor-pointer data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
        className,
      )}
      {...props}
    >
      {(state) => (
        <>
          <span className="pointer-events-none absolute left-2 flex size-3.5 items-center justify-center">
            <UiMenuItemIndicator>
              <CircleIcon className="size-2 fill-current" aria-hidden="true" />
            </UiMenuItemIndicator>
          </span>
          {typeof children === "function" ? children(state) : children}
        </>
      )}
    </UiMenuRadioItem>
  );
}

export function MenuSeparator({
  className,
  ...props
}: React.ComponentProps<typeof UiMenuSeparator>) {
  return (
    <UiMenuSeparator
      className={mergeClassName("-mx-1 my-1 h-px bg-border pointer-events-none", className)}
      {...props}
    />
  );
}

export function MenuShortcut({
  className,
  ...props
}: React.ComponentProps<typeof UiMenuShortcut>) {
  return (
    <UiMenuShortcut
      className={mergeClassName("ml-auto font-mono text-xs tracking-widest text-muted-foreground", className)}
      {...props}
    />
  );
}

export function MenuSub(props: React.ComponentProps<typeof UiMenuSub>) {
  return <UiMenuSub {...props} />;
}

export function MenuSubTrigger({
  className,
  children,
  ...props
}: React.ComponentProps<typeof UiMenuSubTrigger>) {
  return (
    <UiMenuSubTrigger
      className={mergeClassName(
        "flex items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none select-none cursor-pointer data-[highlighted]:bg-accent data-[open]:bg-accent data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
        className,
      )}
      {...props}
    >
      {(state) => (
        <>
          {typeof children === "function" ? children(state) : children}
          <ChevronRightIcon className="ml-auto size-4" aria-hidden="true" />
        </>
      )}
    </UiMenuSubTrigger>
  );
}

export function MenuSubContent({
  className,
  ...props
}: React.ComponentProps<typeof UiMenuSubContent>) {
  return (
    <UiMenuSubContent
      className={mergeClassName(
        "z-50 min-w-[8rem] overflow-hidden rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-lg outline-none transition-[opacity,transform] duration-150 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:scale-95 data-[ending-style]:opacity-0",
        className,
      )}
      {...props}
    />
  );
}

export { UiMenuItemIcon as MenuItemIcon, UiMenuItemIndicator as MenuItemIndicator, createMenuController };
