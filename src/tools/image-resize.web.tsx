"use client";

import { useEffect, useState } from "react";
import { Download, Link2, Link2Off, Scaling, X } from "lucide-react";
import { Button, IconButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ErrorNotice, Notice, type ErrorInfo } from "@/components/tool/kit/display";
import { FileDropZone } from "@/components/tool/kit/files";
import { canEncode, useDebounced, useObjectUrl } from "@/components/tool/kit/hooks";
import { Field } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { NumberInput } from "@/components/tool/kit/number-input";
import { PanelSection } from "@/components/tool/kit/panel";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Slider } from "@/components/tool/kit/slider";
import { Button as ShadcnButton } from "@/components/ui/button";
import { COMMON_ERRORS, describeError, downloadBlob, formatBytes } from "@/lib/files/helpers";
import { outputName, processOne } from "@/lib/images/batch";
import { imageEngine } from "@/lib/images/image-engine";
import { isAbortError } from "@/lib/workers/client";

const PRESETS: Array<[string, number, number]> = [
  ["4K", 3840, 2160],
  ["1080p", 1920, 1080],
  ["720p", 1280, 720],
  ["Square", 1080, 1080],
  ["Portrait 4:5", 1080, 1350],
  ["Story 9:16", 1080, 1920],
  ["OG image", 1200, 630],
  ["Avatar", 512, 512],
];

type ResizeFormat = "keep" | "image/png" | "image/jpeg" | "image/webp";

export default function ImageResizeTool({ initial }: { initial?: { files?: File[] } }) {
  const [file, setFile] = useState<File | null>(initial?.files?.[0] ?? null);
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null);
  const [width, setWidth] = useState(0);
  const [height, setHeight] = useState(0);
  const [lock, setLock] = useState(true);
  const [unit, setUnit] = useState<"px" | "percent">("px");
  const [percent, setPercent] = useState(50);
  const [format, setFormat] = useState<ResizeFormat>("keep");
  const [quality, setQuality] = useState(90);
  const [webpOk, setWebpOk] = useState(false);
  const [result, setResult] = useState<{ blob: Blob; width: number; height: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ErrorInfo | null>(null);

  const previewUrl = useObjectUrl(result?.blob);

  useEffect(() => {
    void canEncode("image/webp").then(setWebpOk);
  }, []);

  useEffect(() => {
    if (!file) return;
    setDims(null);
    setResult(null);
    imageEngine.call<{ width: number; height: number }>("probe", { file }).then(
      (meta) => {
        setDims({ w: meta.width, h: meta.height });
        setWidth(meta.width);
        setHeight(meta.height);
      },
      (err) => setError(describeError(err, COMMON_ERRORS.imageDecode)),
    );
  }, [file]);

  const aspect = dims ? dims.w / dims.h : 1;
  const targetW = unit === "percent" && dims ? Math.max(1, Math.round((dims.w * percent) / 100)) : width;
  const targetH = unit === "percent" && dims ? Math.max(1, Math.round((dims.h * percent) / 100)) : height;

  const jobSpec = {
    format,
    quality: quality / 100,
    resize: { mode: "exact" as const, w: targetW, h: targetH },
    background: "#ffffff",
    suffix: `-${targetW}x${targetH}`,
  };
  const debouncedSpec = useDebounced(JSON.stringify(jobSpec), 350);

  useEffect(() => {
    if (!file || !dims || !targetW || !targetH) return;
    const ctrl = new AbortController();
    setBusy(true);
    setError(null);
    processOne(file, JSON.parse(debouncedSpec), ctrl.signal)
      .then(
        (out) => {
          if (!ctrl.signal.aborted) setResult(out);
        },
        (err) => {
          if (!ctrl.signal.aborted && !isAbortError(err)) {
            setError(describeError(err, COMMON_ERRORS.imageEncode));
          }
        },
      )
      .finally(() => {
        if (!ctrl.signal.aborted) setBusy(false);
      });
    return () => ctrl.abort();
  }, [file, dims, debouncedSpec, targetW, targetH]);

  useToolStatus(
    busy
      ? { text: "Resizing…", tone: "busy" }
      : dims
        ? `${dims.w} × ${dims.h} → ${targetW} × ${targetH}${result ? ` · ${formatBytes(result.blob.size)}` : ""}`
        : "Drop an image to resize",
  );

  if (!file) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <FileDropZone
          onFiles={(files) => setFile(files[0] ?? null)}
          accept="image/*"
          title="Drop an image to resize"
          hint="High-quality downscaling with multi-step resampling"
          icon={Scaling}
          className="w-full max-w-xl"
        />
      </div>
    );
  }

  const enlarging = !!dims && (targetW > dims.w || targetH > dims.h);

  const panel = (
    <>
      <PanelSection title="Size">
        <SegmentedControl
          label="Units"
          value={unit}
          onChange={setUnit}
          options={[
            { value: "px", label: "Pixels" },
            { value: "percent", label: "Percent" },
          ]}
        />
        {unit === "px" ? (
          <div className="flex items-end gap-2">
            <Field label="Width">
              {(id) => (
                <NumberInput
                  id={id}
                  value={width}
                  min={1}
                  max={16384}
                  suffix="px"
                  onChange={(nextW) => {
                    setWidth(nextW);
                    if (lock) setHeight(Math.max(1, Math.round(nextW / aspect)));
                  }}
                />
              )}
            </Field>
            <IconButton
              icon={lock ? Link2 : Link2Off}
              label={lock ? "Unlock aspect ratio" : "Lock aspect ratio"}
              active={lock}
              onClick={() => setLock(!lock)}
              className="mb-0.5"
            />
            <Field label="Height">
              {(id) => (
                <NumberInput
                  id={id}
                  value={height}
                  min={1}
                  max={16384}
                  suffix="px"
                  onChange={(nextH) => {
                    setHeight(nextH);
                    if (lock) setWidth(Math.max(1, Math.round(nextH * aspect)));
                  }}
                />
              )}
            </Field>
          </div>
        ) : (
          <Slider label="Scale" min={1} max={400} value={percent} onChange={setPercent} format={(v) => `${v}%`} />
        )}
        {unit === "px" && (
          <div className="flex flex-wrap gap-1">
            {[25, 50, 75].map((pct) => (
              <Button
                key={pct}
                size="xs"
                variant="subtle"
                onClick={() => {
                  if (!dims) return;
                  setWidth(Math.round((dims.w * pct) / 100));
                  setHeight(Math.round((dims.h * pct) / 100));
                }}
              >
                {pct}%
              </Button>
            ))}
            <Button
              size="xs"
              variant="subtle"
              onClick={() => {
                if (!dims) return;
                setWidth(dims.w);
                setHeight(dims.h);
              }}
            >
              Original
            </Button>
          </div>
        )}
        {enlarging && <Notice tone="warning">Enlarging an image can’t add detail; it may look soft.</Notice>}
      </PanelSection>
      {unit === "px" && (
        <PanelSection title="Presets" collapsible>
          <div className="grid grid-cols-2 gap-1">
            {PRESETS.map(([name, w, h]) => (
              <ShadcnButton
                key={name}
                type="button"
                variant="ghost"
                onClick={() => {
                  setWidth(w);
                  setHeight(h);
                  setLock(false);
                }}
                className="flex h-8 flex-col items-start justify-center gap-0 rounded-md bg-muted/60 px-2 text-left font-normal hover:bg-accent"
              >
                <span className="text-xs text-foreground">{name}</span>
                <span className="font-mono text-[10px] text-muted-foreground">
                  {w}×{h}
                </span>
              </ShadcnButton>
            ))}
          </div>
          <p className="text-2xs text-muted">
            Presets ignore aspect lock; the image is stretched to fit. Crop first in the Photo Editor to avoid distortion.
          </p>
        </PanelSection>
      )}
      <PanelSection title="Output">
        <SegmentedControl
          label="Format"
          value={format}
          onChange={setFormat}
          options={[
            { value: "keep", label: "Same" },
            { value: "image/png", label: "PNG" },
            { value: "image/jpeg", label: "JPEG" },
            { value: "image/webp", label: "WebP", disabled: !webpOk },
          ]}
        />
        {format !== "image/png" && (
          <Slider label="Quality" min={1} max={100} value={quality} onChange={setQuality} format={(v) => `${v}%`} />
        )}
      </PanelSection>
    </>
  );

  return (
    <ToolLayout panel={panel} panelTitle="Resize">
      <ToolActions>
        <Button size="sm" variant="ghost" icon={X} onClick={() => setFile(null)}>
          Close
        </Button>
        <Button
          variant="primary"
          icon={Download}
          disabled={!result || busy}
          onClick={() => result && downloadBlob(result.blob, outputName(file, jobSpec))}
        >
          Download
        </Button>
      </ToolActions>
      <div className="flex h-full flex-col items-center justify-center gap-3 p-4">
        {error && <ErrorNotice error={error} onDismiss={() => setError(null)} className="w-full max-w-xl" />}
        {previewUrl && (
          <figure className="flex min-h-0 flex-1 flex-col items-center gap-2">
            <img
              src={previewUrl}
              alt="Resized preview"
              className="checker min-h-0 max-w-full flex-1 rounded-md border border-subtle object-contain"
              style={{ opacity: busy ? 0.6 : 1 }}
            />
            <figcaption className="font-mono text-xs text-muted">
              {result?.width} × {result?.height} px · {result && formatBytes(result.blob.size)}
            </figcaption>
          </figure>
        )}
      </div>
    </ToolLayout>
  );
}
