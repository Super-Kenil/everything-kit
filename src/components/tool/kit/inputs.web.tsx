"use client";

import type React from "react";
import { forwardRef, useId, type ReactNode } from "react";
import { Field as ShadcnField, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

function fieldSize(cls?: string, defaultHeight: string | null = "h-9") {
  const c = cls ?? "";
  return cn(
    !/(^|\s)(w-|min-w-|flex-1)/.test(c) && "w-full",
    defaultHeight && !/(^|\s)h-/.test(c) && defaultHeight,
    c
  );
}

function LabelText({ children, htmlFor, className }: { children: ReactNode; htmlFor?: string; className?: string }) {
  return (
    <label htmlFor={htmlFor} className={cn("text-xs font-medium text-primary", className)}>
      {children}
    </label>
  );
}

export const Input = forwardRef<
  HTMLInputElement,
  React.ComponentProps<typeof ShadcnInput>
>(function Input({ className, ...rest }, ref) {
  return (
    <ShadcnInput
      ref={ref}
      className={
        typeof className === "function"
          ? (state) => fieldSize(className(state))
          : fieldSize(className)
      }
      spellCheck={false}
      {...rest}
    />
  );
});

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  Omit<React.ComponentProps<typeof ShadcnTextarea>, "className"> & { className?: string; mono?: boolean }
>(function Textarea({ className, mono, ...rest }, ref) {
  return (
    <ShadcnTextarea
      ref={ref}
      className={cn("resize-none px-3 py-2 leading-relaxed", mono && "font-mono text-[12.5px]", fieldSize(className, null))}
      spellCheck={false}
      {...rest}
    />
  );
});

export function Field({
  label,
  hint,
  children,
  className,
  inline,
}: {
  label: string;
  hint?: string;
  children: ReactNode | ((id: string) => ReactNode);
  className?: string;
  inline?: boolean;
}) {
  const id = useId();
  if (typeof children === "function") {
    return (
      <div className={cn("min-w-0", inline ? "flex items-center justify-between gap-3" : "flex flex-col gap-1.5", className)}>
        <LabelText htmlFor={id}>{label}</LabelText>
        {children(id)}
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
    );
  }
  return (
    <ShadcnField
      className={cn(inline ? "flex flex-row items-center justify-between gap-3" : "grid grid-cols-[minmax(0,1fr)] gap-1.5", className)}
    >
      <FieldLabel className="text-xs">{label}</FieldLabel>
      {children}
      {hint && <FieldDescription>{hint}</FieldDescription>}
    </ShadcnField>
  );
}
