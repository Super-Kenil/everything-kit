"use client";

import type { ReactNode } from "react";
import { useToolFlow } from "./chrome";
import { cn } from "@/lib/utils";

export function ToolPage({
  children,
  className,
  wide,
}: {
  children: ReactNode;
  className?: string;
  wide?: boolean;
}) {
  const flow = useToolFlow();
  return (
    <div className={flow ? "overflow-x-hidden" : "h-full overflow-x-hidden overflow-y-auto"}>
      <div className={cn("mx-auto flex w-full flex-col gap-5 px-4 py-6 md:px-8 md:py-8", wide ? "max-w-6xl" : "max-w-4xl", className)}>
        {children}
      </div>
    </div>
  );
}
