"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Grid3x3, Droplets, Square, Trash2, Undo2, Redo2, X } from "lucide-react";
import { Button, IconButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ColorInput } from "@/components/tool/kit/color-input";
import { ErrorNotice } from "@/components/tool/kit/display";
import { FileDropZone } from "@/components/tool/kit/files";
import { ToolLayout } from "@/components/tool/kit/layout";
import { PanelSection } from "@/components/tool/kit/panel";
import { Slider } from "@/components/tool/kit/slider";
import { Button as ShadcnButton } from "@/components/ui/button";
import { presetString, type ToolPreset } from "@/lib/design/helpers";
import { baseName, download } from "@/lib/files";

type Kind = "blur" | "pixelate" | "redact";
type Area = { id: number; x: number; y: number; w: number; h: number; type: Kind; block: number; color: string };

const TOOL_LABEL: Record<Kind, string> = { blur: "Blur", pixelate: "Pixelate", redact: "Black box" };
let nextId = 1;

export default function ImageRedact({
  initial,
  preset,
}: {
  initial?: { files?: File[] };
  preset?: ToolPreset;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tool, setTool] = useState<Kind>(
    presetString(preset, "tool", ["redact", "blur", "pixelate"] as const) ?? "blur",
  );
  const [areas, setAreas] = useState<Area[]>([]);
  const [past, setPast] = useState<Area[][]>([]);
  const [future, setFuture] = useState<Area[][]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [draft, setDraft] = useState<{ x0: number; y0: number; x: number; y: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const base = useRef<HTMLCanvasElement | null>(null);

  const commit = (next: Area[]) => {
    setPast((p) => [...p, areas]);
    setFuture([]);
    setAreas(next);
  };

  const open = (files: File[]) => {
    const f = files.find((x) => x.type.startsWith("image/"));
    if (!f) return;
    setError(null);
    const url = URL.createObjectURL(f);
    const image = new Image();
    image.onload = () => {
      const b = document.createElement("canvas");
      b.width = image.naturalWidth;
      b.height = image.naturalHeight;
      b.getContext("2d")!.drawImage(image, 0, 0);
      base.current = b;
      setFile(f);
      setImg(image);
      setAreas([]);
      setPast([]);
      setFuture([]);
      setSelected(null);
      URL.revokeObjectURL(url);
    };
    image.onerror = () => {
      setError("This browser couldn’t decode this image.");
      URL.revokeObjectURL(url);
    };
    image.src = url;
  };

  useEffect(() => {
    if (initial?.files?.length && !file) open(initial.files);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);

  const render = () => {
    const c = canvas.current;
    const b = base.current;
    if (!c || !b) return;
    c.width = b.width;
    c.height = b.height;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(b, 0, 0);
    for (const area of areas) {
      const sx = Math.round(area.x * c.width);
      const sy = Math.round(area.y * c.height);
      const sw = Math.max(1, Math.round(area.w * c.width));
      const sh = Math.max(1, Math.round(area.h * c.height));
      if (area.type === "redact") {
        ctx.fillStyle = area.color;
        ctx.fillRect(sx, sy, sw, sh);
        continue;
      }
      const temp = document.createElement("canvas");
      temp.width = sw;
      temp.height = sh;
      const tctx = temp.getContext("2d")!;
      tctx.drawImage(c, sx, sy, sw, sh, 0, 0, sw, sh);
      ctx.save();
      ctx.beginPath();
      ctx.rect(sx, sy, sw, sh);
      ctx.clip();
      if (area.type === "pixelate") {
        const blocks = Math.max(1, Math.round(area.block / 3));
        const small = document.createElement("canvas");
        small.width = Math.max(1, Math.floor(sw / blocks));
        small.height = Math.max(1, Math.floor(sh / blocks));
        small.getContext("2d")!.drawImage(temp, 0, 0, small.width, small.height);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(small, 0, 0, small.width, small.height, sx, sy, sw, sh);
      } else {
        ctx.filter = `blur(${area.block / 2}px)`;
        ctx.drawImage(temp, sx, sy);
      }
      ctx.restore();
    }
  };

  useEffect(render, [areas, img]);

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)), y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)) };
  };

  const live = draft ? { x: Math.min(draft.x0, draft.x), y: Math.min(draft.y0, draft.y), w: Math.abs(draft.x - draft.x0), h: Math.abs(draft.y - draft.y0) } : null;
  const selectedArea = areas.find((a) => a.id === selected);

  useToolStatus(img ? `${areas.length} area${areas.length === 1 ? "" : "s"} hidden · drag on the image to add more` : "Open an image");

  const exportImage = async () => {
    if (!canvas.current || !file) return;
    setBusy(true);
    try {
      const type = file.type === "image/jpeg" ? "image/jpeg" : file.type === "image/webp" ? "image/webp" : "image/png";
      const blob = await new Promise<Blob | null>((resolve) => canvas.current!.toBlob(resolve, type, 0.92));
      if (blob) download(blob, `${baseName(file.name)}-redacted.${type.split("/")[1].replace("jpeg", "jpg")}`);
    } finally {
      setBusy(false);
    }
  };

  if (!img)
    return (
      <div className="p-4 md:p-8">
        <FileDropZone onFiles={open} accept="image/*" title="Drop an image" hint="Blur, pixelate or black out faces, names, addresses and card numbers. Hidden areas are permanently removed from the exported image." />
        {error && <ErrorNotice className="mt-4" error={{ title: "Couldn’t open this image", reason: error }} />}
      </div>
    );

  const panel = (
    <>
      <PanelSection title={selectedArea ? `Selected: ${TOOL_LABEL[selectedArea.type]}` : "How it works"}>
        {selectedArea ? (
          <>
            {selectedArea.type === "redact" ? (
              <ColorInput label="Box color" value={selectedArea.color} onChange={(v) => commit(areas.map((a) => (a.id === selectedArea.id ? { ...a, color: v } : a)))} />
            ) : (
              <Slider
                label={selectedArea.type === "blur" ? "Blur strength" : "Block size"}
                min={4}
                max={120}
                value={selectedArea.block}
                onChange={(v) => setAreas(areas.map((a) => (a.id === selectedArea.id ? { ...a, block: v } : a)))}
                onCommit={(v) => commit(areas.map((a) => (a.id === selectedArea.id ? { ...a, block: v } : a)))}
                format={(v) => `${v}px`}
              />
            )}
            <Button size="sm" variant="ghost" icon={Trash2} onClick={() => (commit(areas.filter((a) => a.id !== selectedArea.id)), setSelected(null))}>
              Remove
            </Button>
          </>
        ) : (
          <p className="text-[13px] text-secondary">Pick Blur, Pixelate or Black box, then drag over what to hide. Select an area to adjust it. Use a black box for text, strong blur is safest for faces.</p>
        )}
      </PanelSection>
      <PanelSection title={`Areas (${areas.length})`}>
        {areas.length === 0 ? (
          <p className="text-xs text-secondary">Nothing hidden yet.</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {areas.map((area, i) => (
              <li key={area.id}>
                <ShadcnButton
                  type="button"
                  variant={area.id === selected ? "default" : "outline"}
                  size="xs"
                  className="w-full justify-start rounded-full"
                  onClick={() => {
                    setSelected(area.id);
                    setTool(area.type);
                  }}
                >
                  {i + 1}. {TOOL_LABEL[area.type]}
                </ShadcnButton>
              </li>
            ))}
          </ul>
        )}
      </PanelSection>
    </>
  );

  const rail = (
    <>
      <IconButton icon={Droplets} label="Blur" active={tool === "blur"} onClick={() => setTool("blur")} />
      <IconButton icon={Grid3x3} label="Pixelate" active={tool === "pixelate"} onClick={() => setTool("pixelate")} />
      <IconButton icon={Square} label="Black box" active={tool === "redact"} onClick={() => setTool("redact")} />
    </>
  );

  return (
    <ToolLayout rail={rail} panel={panel} panelTitle="Redact" workspaceClassName="overflow-hidden">
      <ToolActions>
        <IconButton icon={Undo2} label="Undo" disabled={!past.length} onClick={() => (setFuture([areas, ...future]), setAreas(past[past.length - 1]), setPast(past.slice(0, -1)))} />
        <IconButton icon={Redo2} label="Redo" disabled={!future.length} onClick={() => (setPast([...past, areas]), setAreas(future[0]), setFuture(future.slice(1)))} />
        <Button size="sm" variant="ghost" icon={X} onClick={() => setImg(null)}>
          Close
        </Button>
        <Button variant="primary" icon={Download} onClick={() => void exportImage()} loading={busy} disabled={!areas.length}>
          Export
        </Button>
      </ToolActions>
      <div className="flex h-full min-h-0 items-center justify-center overflow-auto bg-surface-2 p-4">
        <div className="relative h-max w-full max-w-[900px] border border-border bg-white shadow-sm" style={{ aspectRatio: `${img.naturalWidth} / ${img.naturalHeight}` }}>
          <canvas
            ref={canvas}
            className="block h-full w-full cursor-crosshair touch-none select-none"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture?.(e.pointerId);
              const p = point(e);
              setDraft({ x0: p.x, y0: p.y, x: p.x, y: p.y });
              setSelected(null);
            }}
            onPointerMove={(e) => draft && setDraft({ ...draft, ...point(e) })}
            onPointerUp={() => {
              if (!draft) return;
              const box = { x: Math.min(draft.x0, draft.x), y: Math.min(draft.y0, draft.y), w: Math.abs(draft.x - draft.x0), h: Math.abs(draft.y - draft.y0) };
              if (box.w > 0.005 && box.h > 0.005) {
                const area: Area = { id: nextId++, ...box, type: tool, block: 24, color: "#000000" };
                commit([...areas, area]);
                setSelected(area.id);
              }
              setDraft(null);
            }}
            aria-label="Image to redact. Drag to hide an area."
          />
          {live && <div className="pointer-events-none absolute border-2 border-cat bg-black/40" style={{ left: `${100 * live.x}%`, top: `${100 * live.y}%`, width: `${100 * live.w}%`, height: `${100 * live.h}%` }} />}
        </div>
      </div>
    </ToolLayout>
  );
}
