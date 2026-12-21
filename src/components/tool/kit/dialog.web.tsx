"use client";

import type { ReactNode } from "react";
import { X } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import {
  Dialog as ShadcnDialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export function Dialog({
  open,
  onClose,
  title,
  children,
  footer,
  className,
  labelledBy,
  position = "center",
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  labelledBy?: string;
  position?: "center" | "top";
}) {
  return (
    <ShadcnDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogBackdrop />
      <DialogContent
        aria-labelledby={labelledBy}
        className={cn(
          "max-h-[85vh] w-[calc(100%-2rem)] max-w-[520px] gap-0 overflow-hidden p-0",
          position === "top" && "top-[12vh] translate-y-0",
          className
        )}
      >
        {title ? (
          <DialogHeader className="flex h-14 shrink-0 flex-row items-center justify-between border-b border-border pr-2.5 pl-5 text-left">
            <DialogTitle className="text-base font-semibold">{title}</DialogTitle>
            <DialogClose
              render={<ShadcnButton variant="ghost" size="icon-xs" aria-label="Close" />}
            >
              <X className="size-4" aria-hidden="true" />
            </DialogClose>
          </DialogHeader>
        ) : (
          <>
            <DialogTitle className="visually-hidden">Dialog</DialogTitle>
            <DialogDescription className="visually-hidden">Dialog content</DialogDescription>
          </>
        )}
        <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">{children}</div>
        {footer && (
          <DialogFooter className="flex shrink-0 items-center justify-end gap-2 border-t border-border bg-muted/50 px-5 py-3">
            {footer}
          </DialogFooter>
        )}
      </DialogContent>
    </ShadcnDialog>
  );
}
