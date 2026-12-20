"use client";

import * as React from "react";
import {
  Drawer as UiDrawer,
  DrawerBackdrop as UiDrawerBackdrop,
  DrawerClose as UiDrawerClose,
  DrawerContent as UiDrawerContent,
  DrawerDescription as UiDrawerDescription,
  DrawerHandle as UiDrawerHandle,
  DrawerTitle as UiDrawerTitle,
  DrawerTrigger as UiDrawerTrigger,
} from "@ui-sdk/react/drawer";
import { cn, mergeClassName } from "@/lib/utils";

export function Drawer(props: React.ComponentProps<typeof UiDrawer>) {
  return <UiDrawer {...props} />;
}

export function DrawerTrigger(props: React.ComponentProps<typeof UiDrawerTrigger>) {
  return <UiDrawerTrigger {...props} />;
}

export function DrawerBackdrop({
  className,
  ...props
}: React.ComponentProps<typeof UiDrawerBackdrop>) {
  return (
    <UiDrawerBackdrop
      className={mergeClassName("fixed inset-0 z-50 bg-black/50", className)}
      {...props}
    />
  );
}

export function DrawerContent({
  className,
  ...props
}: React.ComponentProps<typeof UiDrawerContent>) {
  return (
    <UiDrawerContent
      className={mergeClassName(
        "relative z-50 flex flex-col bg-background text-foreground shadow-lg outline-none data-[side=left]:h-full data-[side=left]:w-80 data-[side=left]:max-w-[85vw] data-[side=left]:border-r data-[side=left]:border-border data-[side=right]:h-full data-[side=right]:w-80 data-[side=right]:max-w-[85vw] data-[side=right]:border-l data-[side=right]:border-border data-[side=bottom]:mx-auto data-[side=bottom]:w-full data-[side=bottom]:max-w-lg data-[side=bottom]:max-h-[85dvh] data-[side=bottom]:rounded-t-xl data-[side=bottom]:border-t data-[side=bottom]:border-x data-[side=bottom]:border-border data-[side=top]:mx-auto data-[side=top]:w-full data-[side=top]:max-w-lg data-[side=top]:max-h-[85dvh] data-[side=top]:rounded-b-xl data-[side=top]:border-b data-[side=top]:border-x data-[side=top]:border-border",
        className,
      )}
      {...props}
    />
  );
}

export function DrawerHandle({
  className,
  ...props
}: React.ComponentProps<typeof UiDrawerHandle>) {
  return (
    <UiDrawerHandle
      className={mergeClassName(
        "mx-auto mt-3 mb-2 h-1.5 w-12 shrink-0 rounded-full bg-muted-foreground/30",
        className,
      )}
      {...props}
    />
  );
}

export function DrawerHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex flex-col gap-1.5 p-4", className)} {...props} />;
}

export function DrawerFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("mt-auto flex flex-col gap-2 p-4", className)} {...props} />;
}

export function DrawerTitle({
  className,
  ...props
}: React.ComponentProps<typeof UiDrawerTitle>) {
  return (
    <UiDrawerTitle
      className={mergeClassName("text-base font-semibold text-foreground", className)}
      {...props}
    />
  );
}

export function DrawerDescription({
  className,
  ...props
}: React.ComponentProps<typeof UiDrawerDescription>) {
  return (
    <UiDrawerDescription
      className={mergeClassName("text-sm text-muted-foreground", className)}
      {...props}
    />
  );
}

export function DrawerClose(props: React.ComponentProps<typeof UiDrawerClose>) {
  return <UiDrawerClose {...props} />;
}
