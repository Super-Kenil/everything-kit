"use client";

import { useState } from "react";
import { Slider as ShadcnSlider, SliderControl, SliderThumb, SliderTrack } from "@/components/ui/slider";
import { cn } from "@/lib/utils";

export interface CompareViewProps {
  before: string;
  after?: string | null;
  className?: string;
  labels?: [string, string];
}

export function CompareView({
  before,
  after,
  className,
  labels = ["Original", "Result"],
}: CompareViewProps) {
  const [pos, setPos] = useState(50);

  return (
    <div
      className={cn(
        "checker relative touch-none overflow-hidden rounded-[var(--r-lg)] border border-border select-none",
        className
      )}
    >
      <img src={before} alt="Original" className="absolute inset-0 size-full object-contain" draggable={false} />
      {after && (
        <div className="absolute inset-0" style={{ clipPath: `inset(0 0 0 ${pos}%)` }}>
          <img src={after} alt="Result" className="size-full object-contain" draggable={false} />
        </div>
      )}
      <div className="pointer-events-none absolute inset-y-0" style={{ left: `${pos}%` }}>
        <div className="absolute inset-y-0 -translate-x-1/2 border-l border-white/80 shadow-[0_0_0_1px_var(--color-shadow-color)]" />
      </div>
      <ShadcnSlider
        value={pos}
        min={0}
        max={100}
        step={1}
        aria-label="Comparison divider"
        onValueChange={(next) => setPos(Array.isArray(next) ? next[0] : next)}
        className="absolute inset-0 z-10 h-full w-full"
      >
        <SliderControl className="relative h-full w-full cursor-ew-resize">
          <SliderTrack className="h-full w-full rounded-none bg-transparent">
            <SliderThumb className="top-1/2 flex size-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/70 bg-black/60 text-xs text-white">
              <span aria-hidden="true">⇆</span>
            </SliderThumb>
          </SliderTrack>
        </SliderControl>
      </ShadcnSlider>
      <span className="pointer-events-none absolute top-2 left-2 z-20 rounded-sm bg-black/60 px-1.5 py-0.5 text-2xs text-white">{labels[0]}</span>
      <span className="pointer-events-none absolute top-2 right-2 z-20 rounded-sm bg-black/60 px-1.5 py-0.5 text-2xs text-white">{labels[1]}</span>
    </div>
  );
}
