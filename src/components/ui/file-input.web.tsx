"use client";

import * as React from "react";
import {
  FileInput as UiFileInput,
  FileInputDropzone as UiFileInputDropzone,
  FileInputItem as UiFileInputItem,
  FileInputItemRemove as UiFileInputItemRemove,
  FileInputList as UiFileInputList,
  FileInputTrigger as UiFileInputTrigger,
  createFileInputController,
  formatFileSize,
} from "@ui-sdk/react/file-input";
import { mergeClassName } from "@/lib/utils";

export function FileInput(props: React.ComponentProps<typeof UiFileInput>) {
  return <UiFileInput {...props} />;
}

export function FileInputDropzone({
  className,
  ...props
}: React.ComponentProps<typeof UiFileInputDropzone>) {
  return (
    <UiFileInputDropzone
      className={mergeClassName(
        "flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border bg-muted/40 p-6 text-center transition-colors data-[dragging]:border-primary data-[dragging]:bg-accent/60 data-[drag-reject]:border-destructive data-[drag-reject]:bg-destructive/10",
        className,
      )}
      {...props}
    />
  );
}

export function FileInputTrigger({
  className,
  ...props
}: React.ComponentProps<typeof UiFileInputTrigger>) {
  return (
    <UiFileInputTrigger
      className={mergeClassName(
        "inline-flex h-9 items-center justify-center gap-2 rounded-md border border-input bg-background px-4 text-sm font-medium text-foreground shadow-xs transition-colors outline-none cursor-pointer hover:bg-accent hover:text-accent-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

export function FileInputList({
  className,
  ...props
}: React.ComponentProps<typeof UiFileInputList>) {
  return (
    <UiFileInputList
      className={mergeClassName("flex flex-col gap-2", className)}
      {...props}
    />
  );
}

export function FileInputItem({
  className,
  ...props
}: React.ComponentProps<typeof UiFileInputItem>) {
  return (
    <UiFileInputItem
      className={mergeClassName(
        "flex items-center gap-2.5 rounded-md border border-border bg-card px-3 py-2 text-sm text-card-foreground",
        className,
      )}
      {...props}
    />
  );
}

export function FileInputItemRemove({
  className,
  ...props
}: React.ComponentProps<typeof UiFileInputItemRemove>) {
  return (
    <UiFileInputItemRemove
      className={mergeClassName(
        "ml-auto inline-flex size-6 items-center justify-center rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer",
        className,
      )}
      {...props}
    />
  );
}

export { createFileInputController, formatFileSize };
