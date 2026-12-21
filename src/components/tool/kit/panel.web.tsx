"use client";

import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";

export function PanelSection({
  title,
  children,
  actions,
  collapsible,
  defaultOpen = true,
  className,
}: {
  title?: string;
  children: ReactNode;
  actions?: ReactNode;
  collapsible?: boolean;
  defaultOpen?: boolean;
  className?: string;
}) {
  if (collapsible) {
    return (
      <section className={cn("border-b border-border px-4 py-4 last:border-b-0", className)}>
        <Collapsible defaultOpen={defaultOpen}>
          {title && (
            <div className="flex items-center justify-between">
              <CollapsibleTrigger className="label -ml-1 flex items-center gap-1 rounded px-1 py-0.5 hover:bg-accent [&[data-open]>svg]:rotate-90">
                <ChevronRight className="size-3.5 transition-transform duration-150" strokeWidth={2.5} aria-hidden="true" />
                <span>{title}</span>
              </CollapsibleTrigger>
              {actions && <div className="flex items-center gap-1">{actions}</div>}
            </div>
          )}
          <CollapsiblePanel>
            <div className="flex flex-col gap-2.5 pt-3">{children}</div>
          </CollapsiblePanel>
        </Collapsible>
      </section>
    );
  }

  return (
    <section className={cn("border-b border-border px-4 py-4 last:border-b-0", className)}>
      {title && (
        <div className="mb-3 flex items-center justify-between">
          <h3 className="label">{title}</h3>
          {actions && <div className="flex items-center gap-1">{actions}</div>}
        </div>
      )}
      <div className="flex flex-col gap-2.5">{children}</div>
    </section>
  );
}
