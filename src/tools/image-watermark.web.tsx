"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Plus, Stamp } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ColorInput } from "@/components/tool/kit/color-input";
import { FileDropZone, useFilePicker } from "@/components/tool/kit/files";
import { Field, Input } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { PanelSection } from "@/components/tool/kit/panel";
import { ProgressCard } from "@/components/tool/kit/progress";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Slider } from "@/components/tool/kit/slider";
import { toast } from "@/components/tool/kit/toast";
import { Toggle, ToggleGroup } from "@/components/ui/toggle";
import { baseName } from "@/lib/files";
import { buildZip, downloadBlob, timestampSuffix } from "@/lib/files/helpers";
import { drawWatermark, type WatermarkOpts } from "@/lib/images/compose";
import { imageEngine } from "@/lib/images/image-engine";

type WatermarkFormat = "keep" | "image/jpeg" | "image/png" | "image/webp";

const PLACEMENTS: WatermarkOpts["position"][] = [
  "top-left",
  "center",
  "top-right",
  "bottom-left",
  "tile",
  "bottom-right",
];

export default function ImageWatermarkTool({ initial }: { initial?: { files?: File[] } }) {
  const [files, setFiles] = useState<File[]>([]);
  const [opts, setOpts] = useState<WatermarkOpts>({
    text: "© Your Name",
    size: 0.05,
    opacity: 0.6,
    color: "#ffffff",
    position: "bottom-right",
    angle: -30,
    weight: 700,
    shadow: true,
  });
  const [format, setFormat] = useState<WatermarkFormat>("keep");
  const [progress, setProgress] = useState<{ done: number; total: number; label?: string } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);

  const addFiles = (incoming: File[]) => {
    setFiles((prev) => [...prev, ...incoming.filter((f) => f.type.startsWith("image/"))]);
  };
  const { open, input } = useFilePicker({ accept: "image/*", multiple: true, onFiles: addFiles });
  const initRef = useRef(false);

  useEffect(() => {
    if (!initRef.current && initial?.files?.length) {
      initRef.current = true;
      addFiles(initial.files);
    }
  }, [initial]);

  useEffect(() => {
    if (!files[0]) {
      setBitmap(null);
      return;
    }
    let alive = true;
    createImageBitmap(files[0]).then((bmp) => {
      if (alive) setBitmap(bmp);
      else bmp.close();
    });
    return () => {
      alive = false;
    };
  }, [files]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !bitmap) return;
    const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    drawWatermark(ctx, canvas.width, canvas.height, opts);
  }, [bitmap, opts]);

  useToolStatus(
    progress
      ? { text: progress.label ?? "Watermarking…", tone: "busy" }
      : `${files.length} image${files.length === 1 ? "" : "s"}`,
  );

  const run = async () => {
    const outputs: Array<{ name: string; data: Blob }> = [];
    try {
      for (let i = 0; i < files.length; i++) {
        setProgress({ done: i, total: files.length, label: `${i + 1} of ${files.length}` });
        const f = files[i];
        const mime =
          format === "keep"
            ? f.type === "image/jpeg"
              ? "image/jpeg"
              : f.type === "image/webp"
                ? "image/webp"
                : "image/png"
            : format;
        const rendered = await imageEngine.call<{ blob: Blob }>("watermark", { file: f, opts, format: mime, quality: 0.92 });
        const ext = mime === "image/jpeg" ? "jpg" : mime.split("/")[1];
        outputs.push({ name: `${baseName(f.name)}-watermarked.${ext}`, data: rendered.blob });
      }
      if (outputs.length === 1) {
        downloadBlob(outputs[0].data, outputs[0].name);
      } else {
        downloadBlob(await buildZip(outputs), `watermarked-${timestampSuffix()}.zip`);
      }
      toast(`Watermarked ${outputs.length} image${outputs.length === 1 ? "" : "s"}`);
    } catch {
      toast("An image couldn’t be processed", "error");
    } finally {
      setProgress(null);
    }
  };

  if (!files.length) {
    return (
      <div className="p-4 md:p-8">
        <FileDropZone
          onFiles={addFiles}
          multiple
          accept="image/*"
          title="Drop images to watermark"
          hint="Stamp your name or brand across one photo or a whole batch."
          icon={Stamp}
        />
      </div>
    );
  }

  const update = (patch: Partial<WatermarkOpts>) => setOpts((prev) => ({ ...prev, ...patch }));

  const panel = (
    <>
      <PanelSection title="Text">
        <Field label="Watermark text">
          {(id) => <Input id={id} value={opts.text} onChange={(e) => update({ text: e.target.value })} />}
        </Field>
        <ColorInput label="Color" value={opts.color ?? "#ffffff"} onChange={(v) => update({ color: v })} />
        <Slider
          label="Size"
          min={1}
          max={30}
          value={Math.round((opts.size ?? 0.05) * 100)}
          onChange={(v) => update({ size: v / 100 })}
          format={(v) => `${v}%`}
        />
        <Slider
          label="Opacity"
          min={5}
          max={100}
          value={Math.round((opts.opacity ?? 0.6) * 100)}
          onChange={(v) => update({ opacity: v / 100 })}
          format={(v) => `${v}%`}
        />
        <SegmentedControl
          label="Weight"
          size="xs"
          value={String(opts.weight ?? 700)}
          onChange={(v) => update({ weight: Number(v) })}
          options={[
            { value: "400", label: "Regular" },
            { value: "700", label: "Bold" },
            { value: "900", label: "Black" },
          ]}
        />
        <Checkbox label="Drop shadow" checked={opts.shadow ?? true} onChange={(v) => update({ shadow: v })} />
      </PanelSection>
      <PanelSection title="Placement">
        <ToggleGroup
          aria-label="Watermark placement"
          className="grid grid-cols-3 gap-1.5"
          value={[opts.position ?? "bottom-right"]}
          onValueChange={(next) => {
            if (next[0]) update({ position: next[0] as WatermarkOpts["position"] });
          }}
        >
          {PLACEMENTS.map((pos) => (
            <Toggle key={pos} value={pos} variant="solid" size="xs" className="w-full justify-center rounded-full text-2xs">
              {pos.replace("-", " ")}
            </Toggle>
          ))}
        </ToggleGroup>
        {(opts.position === "center" || opts.position === "tile") && (
          <Slider
            label="Angle"
            min={-90}
            max={90}
            value={opts.angle ?? -30}
            onChange={(v) => update({ angle: v })}
            format={(v) => `${v}°`}
          />
        )}
      </PanelSection>
      <PanelSection title="Output">
        <SegmentedControl
          label="Format"
          size="xs"
          value={format}
          onChange={setFormat}
          options={[
            { value: "keep", label: "Same" },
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
    <ToolLayout panel={panel} panelTitle="Watermark">
      <ToolActions>
        <Button size="sm" variant="ghost" onClick={() => setFiles([])}>
          Clear
        </Button>
        <Button variant="primary" icon={Download} onClick={run} disabled={!!progress || !opts.text.trim()}>
          {files.length > 1 ? `Watermark ${files.length} images` : "Download"}
        </Button>
      </ToolActions>
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6">
        {progress && <ProgressCard title="Watermarking" progress={progress} className="max-w-sm" />}
        <canvas
          ref={canvasRef}
          className="card max-h-full max-w-full p-0"
          style={{ objectFit: "contain" }}
          aria-label="Watermark preview"
        />
        {files.length > 1 && (
          <p className="text-xs text-secondary">
            Previewing the first image. The same settings apply to all {files.length}.
          </p>
        )}
      </div>
    </ToolLayout>
  );
}
