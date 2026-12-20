"use client";

import * as React from "react";
import {
  Command as UiCommand,
  CommandEmpty as UiCommandEmpty,
  CommandGroup as UiCommandGroup,
  CommandGroupLabel as UiCommandGroupLabel,
  CommandInput as UiCommandInput,
  CommandItem as UiCommandItem,
  CommandItemIcon as UiCommandItemIcon,
  CommandItemText as UiCommandItemText,
  CommandList as UiCommandList,
  CommandPage as UiCommandPage,
  CommandSeparator as UiCommandSeparator,
  CommandShortcut as UiCommandShortcut,
  CommandStatus as UiCommandStatus,
  createCommandController,
} from "@ui-sdk/react/command";
import { SearchIcon } from "lucide-react";
import {
  Dialog,
  DialogBackdrop,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn, mergeClassName } from "@/lib/utils";

export function Command({
  className,
  ...props
}: React.ComponentProps<typeof UiCommand>) {
  return (
    <UiCommand
      className={mergeClassName(
        "flex h-full w-full flex-col overflow-hidden rounded-md bg-popover text-popover-foreground",
        className,
      )}
      {...props}
    />
  );
}

export function CommandDialog({
  title = "Command Palette",
  description = "Search for a command or tool to run.",
  children,
  className,
  ...props
}: React.ComponentProps<typeof Dialog> & {
  title?: string;
  description?: string;
  className?: string;
}) {
  return (
    <Dialog {...props}>
      <DialogBackdrop />
      <DialogContent className={cn("overflow-hidden p-0 max-w-xl gap-0", className)}>
        <DialogTitle className="visually-hidden">{title}</DialogTitle>
        <DialogDescription className="visually-hidden">{description}</DialogDescription>
        {children}
      </DialogContent>
    </Dialog>
  );
}

export function CommandInput({
  className,
  trailing,
  ...props
}: React.ComponentProps<typeof UiCommandInput> & { trailing?: React.ReactNode }) {
  return (
    <div className="flex h-12 items-center gap-2 border-b border-border px-3">
      <SearchIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <UiCommandInput
        className={mergeClassName(
          "flex h-10 w-full min-w-0 flex-1 rounded-md border-0 bg-transparent py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none",
          className,
        )}
        {...props}
      />
      {trailing}
    </div>
  );
}

export function CommandList({
  className,
  ...props
}: React.ComponentProps<typeof UiCommandList>) {
  return (
    <UiCommandList
      className={mergeClassName(
        "max-h-[340px] scroll-py-1 overflow-x-hidden overflow-y-auto p-1",
        className,
      )}
      {...props}
    />
  );
}

export function CommandEmpty({
  className,
  ...props
}: React.ComponentProps<typeof UiCommandEmpty>) {
  return (
    <UiCommandEmpty
      className={mergeClassName("py-8 text-center text-sm text-muted-foreground empty:hidden empty:p-0", className)}
      {...props}
    />
  );
}

export function CommandGroup({
  className,
  ...props
}: React.ComponentProps<typeof UiCommandGroup>) {
  return (
    <UiCommandGroup
      className={mergeClassName("overflow-hidden p-1 text-foreground", className)}
      {...props}
    />
  );
}

export function CommandGroupLabel({
  className,
  ...props
}: React.ComponentProps<typeof UiCommandGroupLabel>) {
  return (
    <UiCommandGroupLabel
      className={mergeClassName("px-2 py-1.5 text-xs font-medium text-muted-foreground", className)}
      {...props}
    />
  );
}

export function CommandItem({
  className,
  ...props
}: React.ComponentProps<typeof UiCommandItem>) {
  return (
    <UiCommandItem
      className={mergeClassName(
        "relative flex items-center gap-2 rounded-sm px-2.5 py-2 text-sm outline-none select-none cursor-pointer data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      {...props}
    />
  );
}

export function CommandSeparator({
  className,
  ...props
}: React.ComponentProps<typeof UiCommandSeparator>) {
  return (
    <UiCommandSeparator
      className={mergeClassName("-mx-1 my-1 h-px bg-border", className)}
      {...props}
    />
  );
}

export function CommandShortcut({
  className,
  ...props
}: React.ComponentProps<typeof UiCommandShortcut>) {
  return (
    <UiCommandShortcut
      className={mergeClassName("kbd ml-auto", className)}
      {...props}
    />
  );
}

export {
  UiCommandItemIcon as CommandItemIcon,
  UiCommandItemText as CommandItemText,
  UiCommandPage as CommandPage,
  UiCommandStatus as CommandStatus,
  createCommandController,
};
