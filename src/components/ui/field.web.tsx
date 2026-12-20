"use client";

import * as React from "react";
import {
  Field as UiField,
  FieldDescription as UiFieldDescription,
  FieldError as UiFieldError,
  FieldGroup as UiFieldGroup,
  FieldLabel as UiFieldLabel,
  FieldLegend as UiFieldLegend,
  FieldSet as UiFieldSet,
} from "@ui-sdk/react/field";
import { mergeClassName } from "@/lib/utils";

export function Field({
  className,
  ...props
}: React.ComponentProps<typeof UiField>) {
  return (
    <UiField
      className={mergeClassName("grid min-w-0 w-full grid-cols-[minmax(0,1fr)] items-center gap-1.5", className)}
      {...props}
    />
  );
}

export function FieldLabel({
  className,
  ...props
}: React.ComponentProps<typeof UiFieldLabel>) {
  return (
    <UiFieldLabel
      className={mergeClassName(
        "flex items-center gap-2 text-sm leading-none font-medium text-foreground select-none peer-disabled:cursor-not-allowed peer-disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

export function FieldDescription({
  className,
  ...props
}: React.ComponentProps<typeof UiFieldDescription>) {
  return (
    <UiFieldDescription
      className={mergeClassName("text-xs text-muted-foreground", className)}
      {...props}
    />
  );
}

export function FieldError({
  className,
  ...props
}: React.ComponentProps<typeof UiFieldError>) {
  return (
    <UiFieldError
      className={mergeClassName("text-xs font-medium text-destructive", className)}
      {...props}
    />
  );
}

export function FieldGroup({
  className,
  ...props
}: React.ComponentProps<typeof UiFieldGroup>) {
  return (
    <UiFieldGroup
      className={mergeClassName("flex flex-col gap-4", className)}
      {...props}
    />
  );
}

export function FieldSet({
  className,
  ...props
}: React.ComponentProps<typeof UiFieldSet>) {
  return (
    <UiFieldSet
      className={mergeClassName("flex flex-col gap-3 border-0 p-0", className)}
      {...props}
    />
  );
}

export function FieldLegend({
  className,
  ...props
}: React.ComponentProps<typeof UiFieldLegend>) {
  return (
    <UiFieldLegend
      className={mergeClassName("text-sm font-medium text-foreground", className)}
      {...props}
    />
  );
}
