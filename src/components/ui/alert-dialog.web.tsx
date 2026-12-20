"use client";

import * as React from "react";
import {
  AlertDialog as UiAlertDialog,
  AlertDialogBackdrop as UiAlertDialogBackdrop,
  AlertDialogClose as UiAlertDialogClose,
  AlertDialogContent as UiAlertDialogContent,
  AlertDialogDescription as UiAlertDialogDescription,
  AlertDialogTitle as UiAlertDialogTitle,
  AlertDialogTrigger as UiAlertDialogTrigger,
  createConfirm,
} from "@ui-sdk/react/alert-dialog";
import { cn, mergeClassName } from "@/lib/utils";

export function AlertDialog(props: React.ComponentProps<typeof UiAlertDialog>) {
  return <UiAlertDialog {...props} />;
}

export function AlertDialogTrigger(props: React.ComponentProps<typeof UiAlertDialogTrigger>) {
  return <UiAlertDialogTrigger {...props} />;
}

export function AlertDialogBackdrop({
  className,
  ...props
}: React.ComponentProps<typeof UiAlertDialogBackdrop>) {
  return (
    <UiAlertDialogBackdrop
      className={mergeClassName(
        "fixed inset-0 z-50 bg-black/50 transition-opacity duration-200 data-[starting-style]:opacity-0 data-[ending-style]:opacity-0",
        className,
      )}
      {...props}
    />
  );
}

export function AlertDialogContent<Payload = unknown>({
  className,
  ...props
}: React.ComponentProps<typeof UiAlertDialogContent<Payload>>) {
  return (
    <UiAlertDialogContent
      className={mergeClassName(
        "fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-x-hidden overflow-y-auto rounded-lg border border-border bg-background p-6 text-foreground shadow-lg outline-none transition-[opacity,transform] duration-200 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:scale-95 data-[ending-style]:opacity-0",
        className,
      )}
      {...props}
    />
  );
}

export function AlertDialogHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("flex flex-col gap-2 text-center sm:text-left", className)}
      {...props}
    />
  );
}

export function AlertDialogFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("flex flex-col-reverse gap-2 sm:flex-row sm:justify-end", className)}
      {...props}
    />
  );
}

export function AlertDialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof UiAlertDialogTitle>) {
  return (
    <UiAlertDialogTitle
      className={mergeClassName("text-lg font-semibold text-foreground", className)}
      {...props}
    />
  );
}

export function AlertDialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof UiAlertDialogDescription>) {
  return (
    <UiAlertDialogDescription
      className={mergeClassName("text-sm text-muted-foreground", className)}
      {...props}
    />
  );
}

export function AlertDialogClose(props: React.ComponentProps<typeof UiAlertDialogClose>) {
  return <UiAlertDialogClose {...props} />;
}

export { createConfirm };
