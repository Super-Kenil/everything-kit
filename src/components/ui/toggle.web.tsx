"use client";

import * as React from "react";
import {
  Toggle as UiToggle,
  ToggleGroup as UiToggleGroup,
  ToggleIcon as UiToggleIcon,
} from "@ui-sdk/react/toggle";
import { cn, mergeClassName } from "@/lib/utils";

export type ToggleVariant = "default" | "outline" | "solid";
export type ToggleSize = "default" | "xs" | "sm" | "lg";

const BASE =
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-md text-sm font-medium whitespace-nowrap transition-[color,box-shadow,background-color,border-color] outline-none select-none cursor-pointer disabled:pointer-events-none disabled:opacity-50 data-[disabled]:pointer-events-none data-[disabled]:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4";

const VARIANTS: Record<ToggleVariant, string> = {
  default:
    "border border-transparent bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground data-[pressed]:bg-accent data-[pressed]:text-accent-foreground",
  outline:
    "border border-input bg-transparent text-foreground shadow-xs hover:bg-accent hover:text-accent-foreground data-[pressed]:bg-accent data-[pressed]:text-accent-foreground",
  solid:
    "border border-input bg-background text-foreground shadow-xs hover:bg-accent hover:text-accent-foreground data-[pressed]:border-primary data-[pressed]:bg-primary data-[pressed]:text-primary-foreground data-[pressed]:hover:bg-primary/90",
};

const SIZES: Record<ToggleSize, string> = {
  default: "h-9 min-w-9 px-2.5",
  xs: "h-7 min-w-7 px-2 text-xs",
  sm: "h-8 min-w-8 px-2.5 text-xs",
  lg: "h-10 min-w-10 px-3",
};

export type ToggleProps = React.ComponentProps<typeof UiToggle> & {
  variant?: ToggleVariant;
  size?: ToggleSize;
};

export function Toggle({
  variant = "default",
  size = "default",
  className,
  ...props
}: ToggleProps) {
  return (
    <UiToggle
      className={mergeClassName(cn(BASE, VARIANTS[variant], SIZES[size]), className)}
      {...props}
    />
  );
}

export function ToggleGroup<T extends string = string>({
  className,
  ...props
}: React.ComponentProps<typeof UiToggleGroup<T>>) {
  return (
    <UiToggleGroup
      className={mergeClassName(
        "inline-flex flex-wrap items-center gap-1 rounded-md",
        className,
      )}
      {...props}
    />
  );
}

export function ToggleIcon({
  className,
  ...props
}: React.ComponentProps<typeof UiToggleIcon>) {
  return (
    <UiToggleIcon
      className={mergeClassName("inline-flex shrink-0 items-center justify-center", className)}
      {...props}
    />
  );
}
