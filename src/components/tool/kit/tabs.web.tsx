"use client";

import type { ReactNode } from "react";
import { Tabs as ShadcnTabs, TabsIndicator, TabsList, TabsTab } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

export function Tabs<T extends string>({
  value,
  onChange,
  items,
  label,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  items: { value: T; label: string; badge?: ReactNode }[];
  label: string;
  className?: string;
}) {
  return (
    <ShadcnTabs
      value={value}
      onValueChange={(next) => {
        if (next !== null) onChange(next as T);
      }}
      className={cn("min-w-0 gap-0", className)}
    >
      <TabsList aria-label={label} className="max-w-full overflow-x-auto">
        <TabsIndicator />
        {items.map((item) => (
          <TabsTab key={item.value} value={item.value} className="shrink-0">
            <span>{item.label}</span>
            {item.badge}
          </TabsTab>
        ))}
      </TabsList>
    </ShadcnTabs>
  );
}
