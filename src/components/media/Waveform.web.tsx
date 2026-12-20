"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { computePeaks } from "@/lib/media/audio";
import { cn } from "@/lib/design/helpers";

export function Waveform({
  channels,
  duration,
  selection,
  onSelection,
  playhead,
  height = 180,
  className,
}: {
  channels: Float32Array[];
  duration: number;
  selection?: [number, number];
  onSelection?: (range: [number, number]) => void;
  playhead?: number | null;
  height?: number;
  className?: string;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<null | "start" | "end" | "new">(null);
  const anchorRef = useRef(0);
  const [width, setWidth] = useState(800);

  useLayoutEffect(() => {
    const element = wrapRef.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setWidth(element.clientWidth));
    observer.observe(element);
    setWidth(element.clientWidth);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    const ctx = canvas.getContext("2d")!;
    ctx.scale(ratio, ratio);
    const styles = getComputedStyle(canvas);
    const ink = styles.getPropertyValue("--ink").trim() || "#111";
    const accent = styles.getPropertyValue("--cat").trim() || "#e35bff";
    const soft = styles.getPropertyValue("--line-soft").trim() || "rgba(0,0,0,.15)";
    ctx.clearRect(0, 0, width, height);
    const mid = height / 2;
    ctx.fillStyle = soft;
    ctx.fillRect(0, mid, width, 1);
    const { min, max } = computePeaks(channels, Math.max(1, Math.floor(width / 2)));
    const bar = width / min.length;
    for (let index = 0; index < min.length; index++) {
      const time = ((index + 0.5) / min.length) * duration;
      ctx.fillStyle = !selection || (time >= selection[0] && time <= selection[1]) ? ink : soft;
      const top = mid - max[index] * (mid - 4);
      const bottom = mid - min[index] * (mid - 4);
      ctx.fillRect(index * bar, top, Math.max(1, bar - 0.6), Math.max(1, bottom - top));
    }
    if (selection) {
      const from = (selection[0] / duration) * width;
      const to = (selection[1] / duration) * width;
      ctx.fillStyle = accent;
      ctx.globalAlpha = 0.22;
      ctx.fillRect(from, 0, to - from, height);
      ctx.globalAlpha = 1;
      for (const x of [from, to]) {
        ctx.fillStyle = ink;
        ctx.fillRect(x - 1.5, 0, 3, height);
        ctx.fillRect(x - 6, 0, 12, 10);
      }
    }
    if (playhead != null) {
      ctx.fillStyle = accent;
      ctx.fillRect((playhead / duration) * width - 1, 0, 2, height);
    }
  }, [channels, duration, selection, playhead, width, height]);

  const timeAt = (event: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return Math.max(0, Math.min(duration, ((event.clientX - rect.left) / rect.width) * duration));
  };

  return (
    <div ref={wrapRef} className={cn("min-w-0", className)}>
      <canvas
        ref={canvasRef}
        style={{ width, height }}
        className={cn("block", onSelection && "touch-none cursor-ew-resize")}
        role="img"
        aria-label={selection ? `Waveform, selection ${selection[0].toFixed(2)}s to ${selection[1].toFixed(2)}s` : "Audio waveform"}
        onPointerDown={(event) => {
          if (!onSelection || !selection) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          const time = timeAt(event);
          if (Math.abs(((time - selection[0]) / duration) * width) < 10) dragRef.current = "start";
          else if (Math.abs(((time - selection[1]) / duration) * width) < 10) dragRef.current = "end";
          else {
            dragRef.current = "new";
            anchorRef.current = time;
            onSelection([time, time]);
          }
        }}
        onPointerMove={(event) => {
          if (!dragRef.current || !selection || !onSelection) return;
          const time = timeAt(event);
          if (dragRef.current === "start") onSelection([Math.min(time, selection[1] - 0.01), selection[1]]);
          else if (dragRef.current === "end") onSelection([selection[0], Math.max(time, selection[0] + 0.01)]);
          else onSelection([Math.min(anchorRef.current, time), Math.max(anchorRef.current, time)]);
        }}
        onPointerUp={() => (dragRef.current = null)}
      />
    </div>
  );
}
