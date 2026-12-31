"use client";

import { useState, type ReactNode } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import {
  Drawer,
  DrawerBackdrop,
  DrawerClose,
  DrawerContent,
  DrawerHandle,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { cn } from "@/lib/utils";
import { ToolViewport } from "./chrome";
import { useIsDesktop } from "./hooks";

function BottomSheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  return (
    <Drawer
      side="bottom"
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DrawerBackdrop />
      <DrawerContent className="max-h-[80vh] rounded-t-xl pb-[env(safe-area-inset-bottom)]">
        <DrawerHandle />
        <DrawerHeader className="flex flex-row items-center justify-between border-b border-border px-4 py-2.5">
          <DrawerTitle>{title}</DrawerTitle>
          <DrawerClose render={<ShadcnButton variant="ghost" size="icon-xs" aria-label="Close" />}>
            <X className="size-4" aria-hidden="true" />
          </DrawerClose>
        </DrawerHeader>
        <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">{children}</div>
      </DrawerContent>
    </Drawer>
  );
}

export function ToolLayout({
  children,
  panel,
  panelTitle = "Options",
  rail,
  panelWidth = 288,
  className,
  workspaceClassName,
  mobilePanelLabel,
}: {
  children: ReactNode;
  panel?: ReactNode;
  panelTitle?: string;
  rail?: ReactNode;
  panelWidth?: number;
  className?: string;
  workspaceClassName?: string;
  mobilePanelLabel?: string;
}) {
  const isDesktop = useIsDesktop();
  const [open, setOpen] = useState(false);

  if (isDesktop) {
    return (
      <ToolViewport className={cn("flex-row", className)}>
        {rail && (
          <nav
            aria-label="Tools"
            className="flex w-14 shrink-0 flex-col items-center gap-1 overflow-x-hidden overflow-y-auto border-r border-border bg-card py-2"
          >
            {rail}
          </nav>
        )}
        <div className={cn("relative min-w-0 flex-1 overflow-auto", workspaceClassName)}>
          {children}
        </div>
        {panel && (
          <aside
            aria-label={panelTitle}
            className="min-w-0 shrink-0 overflow-x-hidden overflow-y-auto border-l border-border bg-card"
            style={{ width: panelWidth }}
          >
            {panel}
          </aside>
        )}
      </ToolViewport>
    );
  }

  return (
    <ToolViewport className={className}>
      <div className={cn("relative min-h-0 flex-1 overflow-auto", workspaceClassName)}>
        {children}
      </div>
      {(rail || panel) && (
        <div className="relative z-10 flex h-16 shrink-0 items-center gap-1 border-t border-border bg-card px-2 pb-[env(safe-area-inset-bottom)]">
          {rail && (
            <nav aria-label="Tools" className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto">
              {rail}
            </nav>
          )}
          {panel && (
            <ShadcnButton
              type="button"
              variant="outline"
              onClick={() => setOpen(true)}
              className={cn("h-10 gap-2 px-4", !rail && "mx-auto")}
            >
              <SlidersHorizontal className="size-4" strokeWidth={2.5} aria-hidden="true" />
              <span>{mobilePanelLabel ?? panelTitle}</span>
            </ShadcnButton>
          )}
        </div>
      )}
      {panel && (
        <BottomSheet open={open} onClose={() => setOpen(false)} title={panelTitle}>
          {panel}
        </BottomSheet>
      )}
    </ToolViewport>
  );
}
