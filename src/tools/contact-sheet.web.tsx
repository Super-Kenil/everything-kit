"use client";

import { useEffect, useState } from "react";
import { Download, LayoutGrid, Plus } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ColorInput } from "@/components/tool/kit/color-input";
import { FileDropZone, useFilePicker } from "@/components/tool/kit/files";
import { useDebounced, useObjectUrl } from "@/components/tool/kit/hooks";
import { Field, Input } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { NumberInput } from "@/components/tool/kit/number-input";
import { PanelSection } from "@/components/tool/kit/panel";
import { ProgressBar } from "@/components/tool/kit/progress";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Slider } from "@/components/tool/kit/slider";
import { useIncomingFiles } from "@/lib/use-files";
import { downloadBlob, formatBytes, timestampSuffix } from "@/lib/files/helpers";

async function buildSheet(images: { file: File; bitmap: ImageBitmap }[], options: { cols: number; cell: number; gap: number; background: string; captions: boolean; title: string; format: string }, onProgress: (done: number) => void) {
  const rows = Math.ceil(images.length / options.cols);
  const captionHeight = options.captions ? 24 : 0;
  const titleHeight = options.title ? 56 : 0;
  const width = options.gap + options.cols * (options.cell + options.gap);
  const rowHeight = options.cell + captionHeight + options.gap;
  const height = titleHeight + options.gap + rows * rowHeight;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = options.background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (options.title) {
    ctx.fillStyle = "#111111";
    ctx.font = "700 28px ui-sans-serif, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(options.title, canvas.width / 2, titleHeight / 2);
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  let done = 0;
  for (let index = 0; index < images.length; index++) {
    const { file, bitmap } = images[index];
    const col = index % options.cols;
    const row = Math.floor(index / options.cols);
    const x = options.gap + col * (options.cell + options.gap);
    const y = titleHeight + options.gap + row * rowHeight;
    const scale = Math.min(options.cell / bitmap.width, options.cell / bitmap.height);
    const drawWidth = bitmap.width * scale;
    const drawHeight = bitmap.height * scale;
    ctx.drawImage(bitmap, x + (options.cell - drawWidth) / 2, y + (options.cell - drawHeight) / 2, drawWidth, drawHeight);
    if (options.captions) {
      ctx.fillStyle = "#444444";
      ctx.font = "500 11px ui-monospace, monospace";
      ctx.fillText(file.name.length > 28 ? `${file.name.slice(0, 25)}…` : file.name, x + options.cell / 2, y + options.cell + 6);
    }
    done++;
    onProgress(done);
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, options.format, 0.9));
  if (!blob) throw new Error("The contact sheet could not be exported.");
  return { blob, width: canvas.width, height: canvas.height };
}

export default function ContactSheet() {
  const [files, setFiles] = useState<File[]>([]);
  const [cols, setCols] = useState(4);
  const [cell, setCell] = useState(360);
  const [gap, setGap] = useState(24);
  const [background, setBackground] = useState("#f4f0e8");
  const [captions, setCaptions] = useState(true);
  const [title, setTitle] = useState("");
  const [format, setFormat] = useState("image/jpeg");
  const [result, setResult] = useState<{ blob: Blob; width: number; height: number } | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const url = useObjectUrl(result?.blob);
  const settings = useDebounced(JSON.stringify([files.length, files.map((file) => file.name + file.size).join(), cols, cell, gap, background, captions, title, format]), 400);
  const { open, input } = useFilePicker({ accept: "image/*", multiple: true, onFiles: (next) => setFiles((previous) => [...previous, ...next.filter((file) => file.type.startsWith("image/"))]) });

  useIncomingFiles((incoming) => {
    setFiles((previous) => [...previous, ...incoming.filter((file) => file.type.startsWith("image/"))]);
  });

  useEffect(() => {
    if (!files.length) {
      setResult(null);
      return;
    }
    let active = true;
    setProgress({ done: 0, total: files.length });
    setError(null);
    (async () => {
      const bitmaps = await Promise.all(files.map(async (file) => ({ file, bitmap: await createImageBitmap(file) })));
      if (!active) return;
      const sheet = await buildSheet(bitmaps, { cols, cell, gap, background, captions, title, format }, (done) => active && setProgress({ done, total: files.length }));
      bitmaps.forEach(({ bitmap }) => bitmap.close());
      if (active) setResult(sheet);
    })().catch((cause) => active && setError((cause as Error)?.message ?? "The contact sheet could not be built.")).finally(() => active && setProgress(null));
    return () => {
      active = false;
    };
  }, [settings]);

  useToolStatus(progress ? { text: `Laying out ${progress.done}/${progress.total}…`, tone: "busy" } : result ? `${files.length} images · ${result.width} × ${result.height} · ${formatBytes(result.blob.size)}` : "Add images");

  if (!files.length) {
    return (
      <div className="p-4 md:p-8">
        <FileDropZone onFiles={(next) => setFiles(next.filter((file) => file.type.startsWith("image/")))} multiple accept="image/*" title="Drop images" hint="Build a captioned grid, great for proofs, catalogs and visual overviews." icon={LayoutGrid} />
      </div>
    );
  }

  const panel = (
    <>
      <PanelSection title="Grid">
        <Field label="Columns">{(id) => <NumberInput id={id} value={cols} min={1} max={20} onChange={(value) => setCols(Math.min(20, Math.max(1, value)))} />}</Field>
        <Slider label="Cell size" min={120} max={1000} step={20} value={cell} onChange={setCell} format={(value) => `${value}px`} />
        <Slider label="Spacing" min={0} max={120} value={gap} onChange={setGap} format={(value) => `${value}px`} />
        <Checkbox label="Show file names" checked={captions} onChange={setCaptions} />
        <Field label="Title (optional)">{(id) => <Input id={id} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Shoot · 12 March" />}</Field>
        <ColorInput label="Background" value={background} onChange={setBackground} />
      </PanelSection>
      <PanelSection title="Output">
        <SegmentedControl
          label="Format"
          value={format}
          onChange={setFormat}
          options={[
            { value: "image/jpeg", label: "JPEG" },
            { value: "image/png", label: "PNG" },
            { value: "image/webp", label: "WebP" },
          ]}
        />
        <Button size="sm" variant="ghost" icon={Plus} onClick={open}>
          Add images ({files.length})
        </Button>
        {input}
      </PanelSection>
    </>
  );

  return (
    <ToolLayout panel={panel} panelTitle="Contact sheet">
      <ToolActions>
        <Button size="sm" variant="ghost" onClick={() => setFiles([])}>
          Clear
        </Button>
        <Button variant="primary" icon={Download} disabled={!result || !!progress} onClick={() => result && downloadBlob(result.blob, `contact-sheet-${timestampSuffix()}.${format === "image/jpeg" ? "jpg" : format.split("/")[1]}`)}>
          Download
        </Button>
      </ToolActions>
      <div className="flex min-h-full flex-col items-center justify-center gap-3 p-6">
        {progress && <ProgressBar value={progress.total ? progress.done / progress.total : null} label="Building contact sheet" className="max-w-sm" />}
        {error && <p className="card p-3 text-sm text-danger">{error}</p>}
        {url && <img src={url} alt="Contact sheet preview" className="card max-w-full p-0" style={{ opacity: progress ? 0.5 : 1 }} />}
      </div>
    </ToolLayout>
  );
}
