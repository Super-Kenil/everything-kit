"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Archive, Images, Plus, Trash2, X } from "lucide-react";
import { Button, CopyButton, IconButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { FileDropZone, useFilePicker } from "@/components/tool/kit/files";
import { Field, Input } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { NumberInput } from "@/components/tool/kit/number-input";
import { PanelSection } from "@/components/tool/kit/panel";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Slider } from "@/components/tool/kit/slider";
import { Tabs } from "@/components/tool/kit/tabs";
import { toast } from "@/components/tool/kit/toast";
import { buildZip, downloadBlob } from "@/lib/design/helpers";
import { cssName, packSprites, spriteCss } from "@/lib/design/sprite";
import { useIncomingFiles } from "@/lib/use-files";

interface SpriteItem {
  id: string;
  name: string;
  w: number;
  h: number;
  bitmap: ImageBitmap;
}

export default function SpriteSheetGenerator() {
  const [sprites, setSprites] = useState<SpriteItem[]>([]);
  const [mode, setMode] = useState<"grid" | "packed">("packed");
  const [cols, setCols] = useState(0);
  const [padding, setPadding] = useState(2);
  const [prefix, setPrefix] = useState("sprite");
  const [codeTab, setCodeTab] = useState<"css" | "json">("css");
  const [skipped, setSkipped] = useState(0);
  const [busy, setBusy] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const spritesRef = useRef<SpriteItem[]>([]);
  spritesRef.current = sprites;

  useEffect(() => {
    return () => {
      for (const s of spritesRef.current) {
        try {
          s.bitmap.close();
        } catch {
          // already closed
        }
      }
    };
  }, []);

  const addFiles = useCallback(async (files: File[]) => {
    const incoming: SpriteItem[] = [];
    let skipCount = 0;

    for (const file of files) {
      if (!file.type.startsWith("image/") && !/\.(png|jpe?g|webp|gif|svg|avif|bmp)$/i.test(file.name)) {
        skipCount++;
        continue;
      }
      try {
        const bitmap = await createImageBitmap(file);
        if (bitmap.width <= 0 || bitmap.height <= 0) {
          bitmap.close();
          skipCount++;
          continue;
        }
        incoming.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          name: cssName(file.name),
          w: bitmap.width,
          h: bitmap.height,
          bitmap,
        });
      } catch {
        skipCount++;
      }
    }

    if (incoming.length) {
      setSprites((prev) => {
        const used = new Set(prev.map((s) => s.name));
        const deduped = incoming.map((item) => {
          let candidate = item.name;
          let i = 2;
          while (used.has(candidate)) {
            candidate = `${item.name}-${i++}`;
          }
          used.add(candidate);
          return { ...item, name: candidate };
        });
        return [...prev, ...deduped];
      });
    }
    if (skipCount > 0) {
      setSkipped((n) => n + skipCount);
      toast(`Skipped ${skipCount} unreadable file${skipCount === 1 ? "" : "s"}`, "error");
    }
  }, []);

  useIncomingFiles(addFiles);

  const { open: openMore, input: moreInput } = useFilePicker({
    accept: "image/*",
    multiple: true,
    onFiles: addFiles,
  });

  const cleanPrefix = useMemo(
    () => prefix.trim().replace(/[^a-z0-9_-]/gi, "") || "sprite",
    [prefix]
  );

  const layout = useMemo(
    () => packSprites(sprites, { padding, mode, cols }),
    [sprites, padding, mode, cols]
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !sprites.length || !layout.width || !layout.height) return;
    canvas.width = layout.width;
    canvas.height = layout.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, layout.width, layout.height);
    sprites.forEach((item, idx) => {
      const pos = layout.positions[idx];
      if (pos) ctx.drawImage(item.bitmap, pos.x, pos.y);
    });
  }, [sprites, layout]);

  const placed = useMemo(
    () =>
      sprites.map((s, idx) => ({
        name: s.name,
        x: layout.positions[idx]?.x ?? 0,
        y: layout.positions[idx]?.y ?? 0,
        w: s.w,
        h: s.h,
      })),
    [sprites, layout]
  );

  const cssOutput = useMemo(
    () => spriteCss("sprites.png", cleanPrefix, placed),
    [cleanPrefix, placed]
  );

  const jsonOutput = useMemo(
    () =>
      JSON.stringify(
        {
          meta: {
            image: "sprites.png",
            size: { w: layout.width, h: layout.height },
          },
          frames: Object.fromEntries(
            placed.map((s) => [s.name, { frame: { x: s.x, y: s.y, w: s.w, h: s.h } }])
          ),
        },
        null,
        2
      ),
    [layout, placed]
  );

  const removeSprite = (id: string) => {
    setSprites((prev) => {
      const target = prev.find((s) => s.id === id);
      if (target) {
        try {
          target.bitmap.close();
        } catch {
          // ignore
        }
      }
      return prev.filter((s) => s.id !== id);
    });
  };

  const clearAll = () => {
    setSprites((prev) => {
      for (const s of prev) {
        try {
          s.bitmap.close();
        } catch {
          // ignore
        }
      }
      return [];
    });
    setSkipped(0);
  };

  const downloadZip = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !sprites.length) return;
    setBusy(true);
    try {
      const pngBlob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not encode PNG"))), "image/png")
      );
      const enc = new TextEncoder();
      const zipBlob = await buildZip([
        { name: "sprites.png", data: pngBlob },
        { name: "sprites.css", data: enc.encode(cssOutput) },
        { name: "sprites.json", data: enc.encode(jsonOutput) },
      ]);
      downloadBlob(zipBlob, "sprite-sheet.zip");
      toast("Downloaded sprite-sheet.zip", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not export ZIP", "error");
    } finally {
      setBusy(false);
    }
  };

  useToolStatus(
    sprites.length
      ? {
          text: `${sprites.length} sprite${sprites.length === 1 ? "" : "s"} · ${layout.width} × ${layout.height} px${
            skipped ? ` · ${skipped} skipped` : ""
          }`,
          tone: skipped ? "error" : "info",
        }
      : skipped
        ? { text: `${skipped} unreadable file${skipped === 1 ? "" : "s"} skipped`, tone: "error" }
        : "Drop multiple images to pack into a sprite sheet"
  );

  if (!sprites.length) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <FileDropZone
          onFiles={addFiles}
          accept="image/*"
          multiple
          icon={Images}
          title="Drop images to build a sprite sheet"
          hint="PNG, WebP, SVG or JPEG sprites packed into one image with CSS & JSON maps."
          className="w-full max-w-xl"
        />
      </div>
    );
  }

  return (
    <>
      <ToolActions>
        <Button variant="ghost" icon={Trash2} onClick={clearAll}>
          Clear
        </Button>
        <Button variant="primary" icon={Archive} loading={busy} onClick={downloadZip}>
          Download ZIP
        </Button>
      </ToolActions>

      <ToolLayout
        panelWidth={304}
        panel={
          <>
            <PanelSection title="Layout">
              <SegmentedControl
                label="Packing layout"
                value={mode}
                onChange={setMode}
                options={[
                  { value: "packed", label: "Packed rows" },
                  { value: "grid", label: "Uniform grid" },
                ]}
              />
              {mode === "grid" && (
                <Field label="Columns (0 = auto)">
                  <NumberInput
                    value={cols}
                    onChange={(v) => setCols(Math.max(0, Math.min(100, Math.round(v))))}
                    min={0}
                    max={100}
                  />
                </Field>
              )}
              <Slider
                label="Padding"
                value={padding}
                min={0}
                max={32}
                defaultValue={2}
                format={(v) => `${v}px`}
                onChange={setPadding}
              />
              <Field label="CSS prefix" hint={`Generates .${cleanPrefix}-<name>`}>
                <Input
                  value={prefix}
                  onChange={(e) => setPrefix(e.target.value)}
                  placeholder="sprite"
                />
              </Field>
            </PanelSection>

            <PanelSection
              title={`Sprites (${sprites.length})`}
              actions={
                <>
                  {moreInput}
                  <Button size="xs" icon={Plus} onClick={openMore}>
                    Add
                  </Button>
                </>
              }
            >
              <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto pr-0.5">
                {sprites.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-md border border-subtle bg-inset px-2.5 py-1.5 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-mono font-semibold text-primary">.{cleanPrefix}-{item.name}</div>
                      <div className="font-mono text-[11px] text-muted tabular-nums">
                        {item.w} × {item.h} px
                      </div>
                    </div>
                    <IconButton
                      icon={X}
                      label={`Remove ${item.name}`}
                      size="xs"
                      onClick={() => removeSprite(item.id)}
                    />
                  </li>
                ))}
              </ul>
            </PanelSection>
          </>
        }
      >
        <div className="flex h-full min-h-0 flex-col gap-4 p-4 md:p-6">
          <div className="card checker flex min-h-[220px] flex-1 items-center justify-center overflow-auto p-4">
            <canvas
              ref={canvasRef}
              aria-label="Generated sprite sheet preview"
              className="max-h-full max-w-full border border-ink/30 shadow-sm"
              style={{ imageRendering: "pixelated" }}
            />
          </div>

          <div className="card-flat flex flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-border bg-surface px-3">
              <Tabs
                label="Output format"
                value={codeTab}
                onChange={setCodeTab}
                items={[
                  { value: "css", label: "sprites.css" },
                  { value: "json", label: "sprites.json" },
                ]}
              />
              <CopyButton
                size="xs"
                text={codeTab === "css" ? cssOutput : jsonOutput}
                label={codeTab === "css" ? "Copy CSS" : "Copy JSON"}
              />
            </div>
            <pre className="max-h-56 overflow-auto bg-inset p-3 font-mono text-xs leading-relaxed text-primary">
              {codeTab === "css" ? cssOutput : jsonOutput}
            </pre>
          </div>
        </div>
      </ToolLayout>
    </>
  );
}
