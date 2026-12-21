"use client";

import { useEffect, useRef, useState } from "react";
import {
  Download,
  FlipHorizontal2,
  FlipVertical2,
  ImagePlus,
  RotateCcw,
  RotateCw,
  Trash2,
} from "lucide-react";
import { Button, IconButton } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ColorInput } from "@/components/tool/kit/color-input";
import { FileDropZone, useFilePicker } from "@/components/tool/kit/files";
import { canEncode } from "@/components/tool/kit/hooks";
import { Field } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { PanelSection } from "@/components/tool/kit/panel";
import { ProgressCard } from "@/components/tool/kit/progress";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Select } from "@/components/tool/kit/select";
import { Slider } from "@/components/tool/kit/slider";
import { toast } from "@/components/tool/kit/toast";
import { Toggle } from "@/components/ui/toggle";
import { presetString } from "@/lib/design/helpers";
import { baseName } from "@/lib/files";
import { buildZip, downloadBlob, formatBytes } from "@/lib/files/helpers";
import { effectsWorker } from "@/lib/images/effects-worker";
import { drawTransformed, IDENTITY, layout, type TransformSpec } from "@/lib/images/transform";

const ASPECT_OPTIONS: Array<{ label: string; value: number | null }> = [
  { label: "Original", value: null },
  { label: "1:1", value: 1 },
  { label: "4:5", value: 0.8 },
  { label: "4:3", value: 4 / 3 },
  { label: "3:2", value: 1.5 },
  { label: "16:9", value: 16 / 9 },
  { label: "9:16", value: 9 / 16 },
  { label: "2:3", value: 2 / 3 },
  { label: "21:9", value: 21 / 9 },
];

const FOCUS_PRESETS: Record<string, Partial<TransformSpec>> = {
  rotate: {},
  crop: { aspect: 1 },
  frame: { padding: 8, border: 1.5, radius: 3, shadow: 4, background: "#F4F0E8", borderColor: "#111111" },
  round: { radius: 8 },
};

type TransformFormat = "image/png" | "image/jpeg" | "image/webp";

export default function ImageTransformTool({
  initial,
  preset,
}: {
  initial?: { files?: File[] };
  preset?: Record<string, unknown>;
}) {
  const focus = presetString(preset, "focus", ["rotate", "crop", "frame", "round"] as const) ?? "rotate";
  const [files, setFiles] = useState<File[]>(initial?.files?.filter((f) => f.type.startsWith("image/")) ?? []);
  const [spec, setSpec] = useState<TransformSpec>({
    ...IDENTITY,
    ...FOCUS_PRESETS[focus],
    circle: presetString(preset, "shape") === "circle",
    ...(presetString(preset, "flip") === "h" ? { flipH: true } : {}),
  });
  const [format, setFormat] = useState<TransformFormat>("image/png");
  const [quality, setQuality] = useState(90);
  const [webpOk, setWebpOk] = useState(false);
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const addFiles = (incoming: File[]) => {
    setFiles((prev) => [...prev, ...incoming.filter((f) => f.type.startsWith("image/"))]);
  };
  const { open, input } = useFilePicker({ accept: "image/*", multiple: true, onFiles: addFiles });

  useEffect(() => {
    void canEncode("image/webp").then(setWebpOk);
  }, []);

  useEffect(() => {
    if (!files[0]) {
      setBitmap(null);
      return;
    }
    let alive = true;
    createImageBitmap(files[0], { imageOrientation: "from-image" }).then(
      (bmp) => {
        if (alive) setBitmap(bmp);
        else bmp.close();
      },
      () => toast(`${files[0].name} couldn’t be decoded`, "error"),
    );
    return () => {
      alive = false;
    };
  }, [files]);

  useEffect(() => {
    if (!bitmap || !canvasRef.current) return;
    const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
    const sw = Math.round(bitmap.width * scale);
    const sh = Math.round(bitmap.height * scale);
    const l = layout(sw, sh, spec);
    const canvas = canvasRef.current;
    canvas.width = l.outW;
    canvas.height = l.outH;
    const off = new OffscreenCanvas(sw, sh);
    off.getContext("2d")?.drawImage(bitmap, 0, 0, sw, sh);
    const ctx = canvas.getContext("2d");
    if (ctx) drawTransformed(ctx, off, spec, l);
  }, [bitmap, spec]);

  const outLayout = bitmap ? layout(bitmap.width, bitmap.height, spec) : null;
  useToolStatus(
    progress
      ? `Processing ${progress.done} of ${progress.total}…`
      : bitmap && outLayout
        ? `${files.length} image${files.length === 1 ? "" : "s"} · ${bitmap.width}×${bitmap.height} → ${outLayout.outW}×${outLayout.outH}`
        : "Add images",
  );

  const update = (patch: Partial<TransformSpec>) => setSpec((prev) => ({ ...prev, ...patch }));
  const rotateBy = (deg: number) => update({ rotate: (((spec.rotate + deg) % 360) + 360) % 360 });

  const handleExport = async () => {
    setProgress({ done: 0, total: files.length });
    const ext = format === "image/png" ? "png" : format === "image/jpeg" ? "jpg" : "webp";
    const outputs: Array<{ name: string; data: Blob }> = [];
    let failed = 0;
    try {
      for (let i = 0; i < files.length; i++) {
        setProgress({ done: i + 1, total: files.length });
        try {
          const res = await effectsWorker.call<{ blob: Blob }>("transform", {
            file: files[i],
            spec,
            type: format,
            quality: quality / 100,
          });
          outputs.push({ name: `${baseName(files[i].name)}-edited.${ext}`, data: res.blob });
        } catch {
          failed++;
        }
      }
      if (outputs.length === 1) {
        downloadBlob(outputs[0].data, outputs[0].name);
      } else if (outputs.length) {
        downloadBlob(await buildZip(outputs), `images-${outputs.length}.zip`);
      }
      const totalBytes = outputs.reduce((acc, item) => acc + item.data.size, 0);
      toast(
        `${outputs.length} image${outputs.length === 1 ? "" : "s"} saved (${formatBytes(totalBytes)})${
          failed ? ` · ${failed} couldn’t be read` : ""
        }`,
        failed ? "info" : "success",
      );
    } finally {
      setProgress(null);
    }
  };

  if (!files.length) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <FileDropZone
          onFiles={addFiles}
          multiple
          accept="image/*"
          title="Drop one or many images"
          hint="Everything you set applies to every image. Output is a single file or a ZIP."
          icon={ImagePlus}
        />
      </div>
    );
  }

  const panel = (
    <>
      <PanelSection title="Rotate & flip">
        <div className="flex flex-wrap gap-2">
          <IconButton icon={RotateCcw} label="Rotate left" onClick={() => rotateBy(-90)} />
          <IconButton icon={RotateCw} label="Rotate right" onClick={() => rotateBy(90)} />
          <IconButton
            icon={FlipHorizontal2}
            label="Flip horizontally"
            aria-pressed={spec.flipH}
            onClick={() => update({ flipH: !spec.flipH })}
          />
          <IconButton
            icon={FlipVertical2}
            label="Flip vertically"
            aria-pressed={spec.flipV}
            onClick={() => update({ flipV: !spec.flipV })}
          />
          <span className="self-center font-mono text-xs">
            {spec.rotate}°{spec.flipH ? " ⇋" : ""}
            {spec.flipV ? " ⇵" : ""}
          </span>
        </div>
      </PanelSection>
      <PanelSection title="Crop">
        <div className="flex flex-wrap gap-1.5">
          {ASPECT_OPTIONS.map((opt) => (
            <Toggle
              key={opt.label}
              pressed={!spec.circle && spec.aspect === opt.value}
              onPressedChange={() => update({ aspect: opt.value, circle: false })}
              variant="solid"
              size="xs"
              className="rounded-full"
            >
              {opt.label}
            </Toggle>
          ))}
          <Toggle
            pressed={spec.circle}
            onPressedChange={() => update({ circle: !spec.circle })}
            variant="solid"
            size="xs"
            className="rounded-full"
          >
            Circle
          </Toggle>
        </div>
        {(spec.aspect || spec.circle) && (
          <Field label="Keep">
            {(id) => (
              <Select
                id={id}
                value={spec.anchor}
                onChange={(e) => update({ anchor: e.target.value as TransformSpec["anchor"] })}
              >
                <option value="center">Center</option>
                <option value="top">Top</option>
                <option value="bottom">Bottom</option>
                <option value="left">Left</option>
                <option value="right">Right</option>
              </Select>
            )}
          </Field>
        )}
      </PanelSection>
      <PanelSection title="Frame">
        {!spec.circle && (
          <Slider
            label="Rounded corners"
            min={0}
            max={50}
            value={spec.radius}
            onChange={(v) => update({ radius: v })}
            format={(v) => `${v}%`}
          />
        )}
        <Slider
          label="Border"
          min={0}
          max={10}
          step={0.5}
          value={spec.border}
          onChange={(v) => update({ border: v })}
          format={(v) => `${v}%`}
        />
        {spec.border > 0 && (
          <ColorInput label="Border color" value={spec.borderColor} onChange={(v) => update({ borderColor: v })} />
        )}
        <Slider
          label="Padding"
          min={0}
          max={40}
          value={spec.padding}
          onChange={(v) => update({ padding: v })}
          format={(v) => `${v}%`}
        />
        <Slider
          label="Shadow"
          min={0}
          max={12}
          value={spec.shadow}
          onChange={(v) => update({ shadow: v })}
          format={(v) => `${v}%`}
        />
        <Checkbox
          label="Transparent background"
          checked={spec.background === "transparent"}
          onChange={(checked) => update({ background: checked ? "transparent" : "#F4F0E8" })}
        />
        {spec.background !== "transparent" && (
          <ColorInput label="Background" value={spec.background} onChange={(v) => update({ background: v })} />
        )}
      </PanelSection>
      <PanelSection title="Export">
        <SegmentedControl
          label="Format"
          size="xs"
          value={format}
          onChange={setFormat}
          options={[
            { value: "image/png", label: "PNG" },
            { value: "image/jpeg", label: "JPG" },
            ...(webpOk ? [{ value: "image/webp" as const, label: "WebP" }] : []),
          ]}
        />
        {format !== "image/png" && (
          <Slider label="Quality" min={40} max={100} value={quality} onChange={setQuality} format={(v) => `${v}%`} />
        )}
        {format === "image/jpeg" && spec.background === "transparent" && (
          <p className="text-2xs">JPG has no transparency, white is used.</p>
        )}
      </PanelSection>
    </>
  );

  return (
    <ToolLayout panel={panel} panelTitle="Transform">
      {input}
      <ToolActions>
        <Button variant="ghost" icon={RotateCcw} onClick={() => setSpec({ ...IDENTITY })}>
          Reset
        </Button>
        <Button icon={ImagePlus} onClick={open}>
          Add
        </Button>
        <Button variant="primary" icon={Download} loading={!!progress} onClick={() => void handleExport()}>
          {files.length > 1 ? `Export ${files.length} (ZIP)` : "Export"}
        </Button>
      </ToolActions>
      <div className="flex h-full min-h-0 flex-col">
        <div className="checker flex min-h-0 flex-1 items-center justify-center p-6">
          <canvas ref={canvasRef} aria-label="Preview of the first image" className="max-h-full max-w-full" />
        </div>
        {progress && (
          <ProgressCard
            title="Exporting"
            className="m-2"
            progress={{ done: progress.done, total: progress.total, label: `${progress.done} / ${progress.total}` }}
          />
        )}
        {files.length > 1 && (
          <ul className="flex shrink-0 gap-2 overflow-x-auto border-t border-border p-2" aria-label="Images in this batch">
            {files.map((item, idx) => (
              <li
                key={`${item.name}-${idx}`}
                className="flex shrink-0 items-center gap-1 rounded-md border border-border py-1 pr-1 pl-2 text-xs"
              >
                <span className="max-w-[140px] truncate">{item.name}</span>
                <IconButton
                  icon={Trash2}
                  size="xs"
                  label={`Remove ${item.name}`}
                  onClick={() => setFiles(files.filter((_, i) => i !== idx))}
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </ToolLayout>
  );
}
