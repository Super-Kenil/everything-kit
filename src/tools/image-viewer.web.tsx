"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ImageIcon, Maximize, Minus, Plus, X } from "lucide-react";
import { Button, IconButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { FileDropZone, useDropTarget, useFilePicker } from "@/components/tool/kit/files";
import { useHotkey, useObjectUrl } from "@/components/tool/kit/hooks";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Button as ShadcnButton } from "@/components/ui/button";
import { formatBytes } from "@/lib/files/helpers";

export default function ImageViewerTool({ initial }: { initial?: { files?: File[] } }) {
  const [files, setFiles] = useState<File[]>(
    initial?.files?.filter((f) => f.type.startsWith("image/") || /\.svg$/i.test(f.name)) ?? [],
  );
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState<"fit" | number>("fit");
  const [bg, setBg] = useState<"checker" | "light" | "dark">("checker");
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  const active = files[index];
  const url = useObjectUrl(active);

  const addFiles = (incoming: File[]) => {
    setFiles((prev) => [
      ...prev,
      ...incoming.filter((f) => f.type.startsWith("image/") || /\.svg$/i.test(f.name)),
    ]);
  };
  const { open, input } = useFilePicker({ accept: "image/*", multiple: true, onFiles: addFiles });
  const { over, handlers } = useDropTarget(addFiles);

  useEffect(() => {
    setPan({ x: 0, y: 0 });
    setNatural(null);
  }, [index, files.length]);

  const step = (delta: number) => {
    setIndex((curr) => (files.length ? (curr + delta + files.length) % files.length : 0));
  };

  useHotkey("arrowright", () => step(1), { enabled: files.length > 1 });
  useHotkey("arrowleft", () => step(-1), { enabled: files.length > 1 });
  useHotkey("0", () => setZoom("fit"));
  useHotkey("1", () => setZoom(1));
  useHotkey("=", () => setZoom((z) => Math.min(16, (z === "fit" ? 1 : z) * 1.25)));
  useHotkey("-", () => setZoom((z) => Math.max(0.05, (z === "fit" ? 1 : z) / 1.25)));

  useToolStatus(
    active
      ? `${index + 1} / ${files.length} · ${active.name} · ${natural ? `${natural.w} × ${natural.h} · ` : ""}${formatBytes(active.size)} · ${zoom === "fit" ? "fit" : `${Math.round(100 * zoom)}%`}`
      : "Drop images",
  );

  if (!files.length) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <FileDropZone
          onFiles={addFiles}
          multiple
          accept="image/*,.svg"
          title="Drop images to view"
          hint="Zoom, pan and flip through photos with the arrow keys."
          icon={ImageIcon}
        />
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col" {...handlers}>
      {input}
      <ToolActions>
        <IconButton
          icon={Minus}
          label="Zoom out"
          onClick={() => setZoom((z) => Math.max(0.05, (z === "fit" ? 1 : z) / 1.25))}
        />
        <Button size="sm" variant="ghost" onClick={() => setZoom(zoom === "fit" ? 1 : "fit")}>
          {zoom === "fit" ? "100%" : "Fit"}
        </Button>
        <IconButton
          icon={Plus}
          label="Zoom in"
          onClick={() => setZoom((z) => Math.min(16, (z === "fit" ? 1 : z) * 1.25))}
        />
        <SegmentedControl
          label="Background"
          size="xs"
          value={bg}
          onChange={setBg}
          options={[
            { value: "checker", label: "▦" },
            { value: "light", label: "Light" },
            { value: "dark", label: "Dark" },
          ]}
        />
        <IconButton icon={Maximize} label="Full screen" onClick={() => void stageRef.current?.requestFullscreen?.()} />
        <Button size="sm" icon={Plus} onClick={open}>
          Add
        </Button>
        <IconButton
          icon={X}
          label="Close all"
          onClick={() => {
            setFiles([]);
            setIndex(0);
          }}
        />
      </ToolActions>
      <div
        ref={stageRef}
        data-over={over || undefined}
        className={`relative flex min-h-0 flex-1 items-center justify-center overflow-hidden ${
          bg === "checker" ? "checker" : bg === "light" ? "bg-[#f4f0e8]" : "bg-[#111]"
        } ${zoom !== "fit" ? "cursor-grab active:cursor-grabbing" : ""}`}
        onPointerDown={(e) => {
          if (zoom !== "fit") {
            dragRef.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
          }
        }}
        onPointerMove={(e) => {
          if (dragRef.current) {
            setPan({
              x: dragRef.current.px + e.clientX - dragRef.current.x,
              y: dragRef.current.py + e.clientY - dragRef.current.y,
            });
          }
        }}
        onPointerUp={() => {
          dragRef.current = null;
        }}
        onPointerLeave={() => {
          dragRef.current = null;
        }}
        onWheel={(e) => {
          if (e.ctrlKey || e.metaKey) {
            setZoom((z) => Math.min(16, Math.max(0.05, (z === "fit" ? 1 : z) * (e.deltaY < 0 ? 1.1 : 1 / 1.1))));
          }
        }}
      >
        {url && (
          <img
            src={url}
            alt={active.name}
            draggable={false}
            onLoad={(e) => setNatural({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
            className={zoom === "fit" ? "max-h-full max-w-full object-contain" : "max-w-none"}
            style={
              zoom === "fit"
                ? undefined
                : {
                    width: natural ? natural.w * zoom : undefined,
                    transform: `translate(${pan.x}px, ${pan.y}px)`,
                    imageRendering: zoom >= 3 ? "pixelated" : undefined,
                  }
            }
          />
        )}
        {files.length > 1 && (
          <>
            <IconButton
              icon={ChevronLeft}
              label="Previous image"
              className="absolute top-1/2 left-3 -translate-y-1/2"
              onClick={() => step(-1)}
            />
            <IconButton
              icon={ChevronRight}
              label="Next image"
              className="absolute top-1/2 right-3 -translate-y-1/2"
              onClick={() => step(1)}
            />
          </>
        )}
      </div>
      {files.length > 1 && (
        <ul className="flex shrink-0 gap-2 overflow-x-auto border-t border-border p-2" aria-label="Images">
          {files.map((item, idx) => (
            <li key={idx}>
              <ShadcnButton
                type="button"
                variant={idx === index ? "default" : "outline"}
                size="xs"
                onClick={() => setIndex(idx)}
                aria-current={idx === index}
                className="max-w-[160px] truncate"
              >
                {item.name}
              </ShadcnButton>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
