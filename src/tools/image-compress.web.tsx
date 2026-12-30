"use client";

import { useEffect, useState } from "react";
import { Download, ImageDown, X } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { CompareView } from "@/components/tool/kit/compare-view";
import { ErrorNotice, Notice } from "@/components/tool/kit/display";
import { FileDropZone } from "@/components/tool/kit/files";
import { canEncode, useDebounced, useObjectUrl } from "@/components/tool/kit/hooks";
import { Field } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { PanelSection } from "@/components/tool/kit/panel";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Slider } from "@/components/tool/kit/slider";
import { cn } from "@/lib/utils";
import { formatPercent, presetNumber, presetString, type ToolPreset } from "@/lib/design/helpers";
import { COMMON_ERRORS, describeError, downloadBlob, formatBytes, type ErrorInfo } from "@/lib/files/helpers";
import { outputName, processOne, type BatchOptions, type ProcessResult } from "@/lib/images/batch";
import { FORMATS, type ImageMime } from "@/lib/images/core";
import { isAbortError } from "@/lib/workers/client";

const MAX_DIM_PRESETS = [0, 4096, 2560, 1920, 1280, 800];

export default function ImageCompressTool({
  initial,
  preset,
}: {
  initial?: { files?: File[] };
  preset?: ToolPreset;
}) {
  const [file, setFile] = useState<File | null>(initial?.files?.[0] ?? null);
  const accept = presetString(preset, "accept") ?? "image/*";
  const dropTitle = presetString(preset, "dropTitle") ?? "Drop an image to compress";
  const dropHint = presetString(preset, "dropHint") ?? "JPEG, PNG, WebP, AVIF, for many images, use Batch Images";
  const [format, setFormat] = useState<"keep" | ImageMime>(
    presetString(preset, "format", ["image/jpeg", "image/webp", "image/avif", "keep"] as const) ?? "image/jpeg",
  );
  const [quality, setQuality] = useState(presetNumber(preset, "quality") ?? 75);
  const [maxSide, setMaxSide] = useState(presetNumber(preset, "maxSide") ?? 0);
  const [encodable, setEncodable] = useState<Set<ImageMime>>(() => new Set(["image/jpeg", "image/png"]));
  const [result, setResult] = useState<ProcessResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ErrorInfo | null>(null);

  const beforeUrl = useObjectUrl(file);
  const afterUrl = useObjectUrl(result?.blob);

  useEffect(() => {
    void Promise.all((["image/webp", "image/avif"] as const).map(async (m) => [m, await canEncode(m)] as const)).then(
      (entries) => {
        setEncodable(
          new Set<ImageMime>(["image/jpeg", "image/png", ...entries.filter(([, ok]) => ok).map(([m]) => m)]),
        );
      },
    );
  }, []);

  useEffect(() => {
    if (file?.type === "image/webp" && encodable.has("image/webp")) {
      setFormat("image/webp");
    }
  }, [file, encodable]);

  const opts: BatchOptions = {
    format,
    quality: quality / 100,
    resize: maxSide ? { mode: "fit", maxW: maxSide, maxH: maxSide } : { mode: "none" },
    background: "#ffffff",
    suffix: "-compressed",
  };
  const debouncedKey = useDebounced(JSON.stringify(opts), 300);

  useEffect(() => {
    if (!file) return;
    const ctrl = new AbortController();
    setBusy(true);
    setError(null);
    processOne(file, JSON.parse(debouncedKey) as BatchOptions, ctrl.signal)
      .then(
        (res) => {
          if (!ctrl.signal.aborted) setResult(res);
        },
        (err) => {
          if (ctrl.signal.aborted || isAbortError(err)) return;
          const code = (err as { code?: string })?.code;
          const message = (err as Error)?.message;
          setError(
            describeError(
              err,
              code === "unsupported-format"
                ? { ...COMMON_ERRORS.imageEncode, reason: message }
                : COMMON_ERRORS.imageDecode,
            ),
          );
        },
      )
      .finally(() => {
        if (!ctrl.signal.aborted) setBusy(false);
      });
    return () => ctrl.abort();
  }, [file, debouncedKey]);

  const savings = file && result ? 1 - result.blob.size / file.size : 0;

  useToolStatus(
    busy
      ? { text: "Compressing…", tone: "busy" }
      : result && file
        ? `${formatBytes(file.size)} → ${formatBytes(result.blob.size)} (${savings >= 0 ? "−" : "+"}${formatPercent(Math.abs(savings))})`
        : "Drop an image to compress",
  );

  if (!file) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <FileDropZone
          onFiles={(files) => setFile(files[0])}
          accept={accept}
          title={dropTitle}
          hint={dropHint}
          icon={ImageDown}
          className="w-full max-w-xl"
        />
      </div>
    );
  }

  const currentTypeKey: ImageMime =
    file.type in FORMATS ? (file.type as ImageMime) : "image/png";
  const showQuality = format !== "keep" ? FORMATS[format].lossy : FORMATS[currentTypeKey].lossy;
  const outputFormatLabel =
    result && result.blob.type in FORMATS
      ? FORMATS[result.blob.type as ImageMime].label
      : FORMATS["image/jpeg"].label;

  const panel = (
    <>
      <PanelSection title="Result">
        <div className="grid grid-cols-3 gap-3">
          <div>
            <p className="text-2xs tracking-wider text-muted uppercase">Original</p>
            <p className="text-lg font-semibold tabular-nums">{formatBytes(file.size)}</p>
          </div>
          <div>
            <p className="text-2xs tracking-wider text-muted uppercase">Output</p>
            <p className={cn("text-lg font-semibold tabular-nums", busy && "opacity-50")}>
              {result ? formatBytes(result.blob.size) : "-"}
            </p>
          </div>
          <div>
            <p className="text-2xs tracking-wider text-muted uppercase">Savings</p>
            <p
              className={cn(
                "text-lg font-semibold tabular-nums",
                savings > 0 ? "text-success" : "text-warning",
                busy && "opacity-50",
              )}
            >
              {result ? formatPercent(savings) : "-"}
            </p>
          </div>
        </div>
        {result && (
          <p className="text-2xs text-muted">
            {result.sourceWidth} × {result.sourceHeight} → {result.width} × {result.height} px
          </p>
        )}
        {result && savings < 0 && (
          <Notice tone="warning">
            The compressed file is larger than the original. Lower the quality, choose another format, or keep the original.
          </Notice>
        )}
      </PanelSection>

      <PanelSection title="Settings">
        <Field label="Format">
          <SegmentedControl
            label="Format"
            value={format}
            onChange={setFormat}
            options={[
              { value: "image/jpeg", label: "JPEG" },
              { value: "image/webp", label: "WebP", disabled: !encodable.has("image/webp") },
              { value: "image/avif", label: "AVIF", disabled: !encodable.has("image/avif") },
              { value: "keep", label: "Same" },
            ]}
          />
        </Field>
        {showQuality && (
          <Slider label="Quality" min={1} max={100} value={quality} onChange={setQuality} format={(v) => `${v}%`} />
        )}
        <Field label="Max dimension">
          <SegmentedControl
            label="Max dimension"
            size="xs"
            value={String(maxSide)}
            onChange={(v) => setMaxSide(Number(v))}
            options={MAX_DIM_PRESETS.map((dim) => ({
              value: String(dim),
              label: dim ? String(dim) : "Original",
            }))}
          />
        </Field>
        <p className="text-2xs text-muted">Re-encoding removes EXIF metadata, including GPS location.</p>
      </PanelSection>
    </>
  );

  return (
    <ToolLayout panel={panel} panelTitle="Compression">
      <ToolActions>
        <Button
          size="sm"
          variant="ghost"
          icon={X}
          onClick={() => {
            setFile(null);
            setResult(null);
          }}
        >
          Close
        </Button>
        <Button
          variant="primary"
          icon={Download}
          disabled={!result || busy}
          onClick={() => result && downloadBlob(result.blob, outputName(file, opts))}
        >
          Download
        </Button>
      </ToolActions>

      <div className="flex h-full flex-col gap-3 p-3">
        {error && <ErrorNotice error={error} onDismiss={() => setError(null)} />}
        {beforeUrl && (
          <CompareView
            before={beforeUrl}
            after={afterUrl}
            className="min-h-[300px] flex-1"
            labels={["Original", busy ? "Compressing…" : `${outputFormatLabel} ${quality}%`]}
          />
        )}
      </div>
    </ToolLayout>
  );
}
