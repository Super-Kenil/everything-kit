"use client";

import * as React from "react";
import {
  Accordion as UiAccordion,
  AccordionHeader as UiAccordionHeader,
  AccordionItem as UiAccordionItem,
  AccordionPanel as UiAccordionPanel,
  AccordionTrigger as UiAccordionTrigger,
  createAccordionController,
} from "@ui-sdk/react/accordion";
import { ChevronDownIcon } from "lucide-react";
import { mergeClassName } from "@/lib/utils";

export function Accordion({
  className,
  ...props
}: React.ComponentProps<typeof UiAccordion>) {
  return <UiAccordion className={mergeClassName("w-full", className)} {...props} />;
}

export function AccordionItem({
  className,
  ...props
}: React.ComponentProps<typeof UiAccordionItem>) {
  return (
    <UiAccordionItem
      className={mergeClassName("border-b border-border last:border-b-0", className)}
      {...props}
    />
  );
}

export function AccordionHeader({
  className,
  ...props
}: React.ComponentProps<typeof UiAccordionHeader>) {
  return (
    <UiAccordionHeader
      className={mergeClassName("flex", className)}
      {...props}
    />
  );
}

export function AccordionTrigger({
  className,
  children,
  hideChevron = false,
  ...props
}: React.ComponentProps<typeof UiAccordionTrigger> & { hideChevron?: boolean }) {
  return (
    <UiAccordionTrigger
      className={mergeClassName(
        "flex flex-1 items-center justify-between gap-4 rounded-md py-4 text-left text-sm font-medium text-foreground transition-all outline-none cursor-pointer hover:underline focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 [&[data-open]>svg]:rotate-180",
        className,
      )}
      {...props}
    >
      {(state) => (
        <>
          <span className="min-w-0 flex-1">
            {typeof children === "function" ? children(state) : children}
          </span>
          {!hideChevron && (
            <ChevronDownIcon
              className="size-4 shrink-0 text-muted-foreground transition-transform duration-200"
              aria-hidden="true"
            />
          )}
        </>
      )}
    </UiAccordionTrigger>
  );
}

export function AccordionPanel({
  className,
  ...props
}: React.ComponentProps<typeof UiAccordionPanel>) {
  return (
    <UiAccordionPanel
      className={mergeClassName("text-sm text-muted-foreground", className)}
      {...props}
    />
  );
}

export { createAccordionController };
