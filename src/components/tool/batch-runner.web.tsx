"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Download, FolderArchive, Images, Plus, Trash2 } from "lucide-react";
import { Button, IconButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ColorInput } from "@/components/tool/kit/color-input";
import { FileDropZone, useDropTarget, useFilePicker } from "@/components/tool/kit/files";
import { Field, Input } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { NumberInput } from "@/components/tool/kit/number-input";
import { PanelSection } from "@/components/tool/kit/panel";
import { ProgressCard } from "@/components/tool/kit/progress";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Slider } from "@/components/tool/kit/slider";
import { toast } from "@/components/tool/kit/toast";
import { buildZip, downloadBlob, formatBytes, timestampSuffix } from "@/lib/files/helpers";
import { formatPercent } from "@/lib/design/helpers";
import { FORMATS, type ImageMime } from "@/lib/images/core";
import { runBatch, targetFormat, type BatchItemResult, type BatchOptions } from "@/lib/images/batch";
import { canEncode } from "@/components/tool/kit/hooks";
import { isAbortError } from "@/lib/workers/client";

type OutputFormat = "keep" | ImageMime;
type ResizeMode = "none" | "fit" | "scale" | "exact";

export function BatchRunner({
  initialFiles = [],
  variant,
  op,
  initialFormat,
  accept = "image/*,.svg,.heic,.avif",
  dropTitle,
  dropHint,
}: {
  initialFiles?: File[];
  variant: "batch" | "convert";
  op?: "resize" | "convert" | "compress";
  initialFormat?: ImageMime;
  accept?: string;
  dropTitle?: string;
  dropHint?: string;
}) {
  const [files, setFiles] = useState<File[]>(() =>
    initialFiles.filter((f) => f.type.startsWith("image/") || /\.(svg|heic|avif)$/i.test(f.name)),
  );
  const [format, setFormat] = useState<OutputFormat>(
    initialFormat ??
      (variant === "convert" || op === "convert"
        ? "image/webp"
        : op === "compress"
          ? "image/jpeg"
          : "keep"),
  );
  const [quality, setQuality] = useState(op === "compress" ? 72 : 85);
  const [resizeMode, setResizeMode] = useState<ResizeMode>(
    variant === "batch" && op !== "convert" && op !== "compress" ? "fit" : "none",
  );
  const [maxSide, setMaxSide] = useState(1920);
  const [scalePercent, setScalePercent] = useState(50);
  const [exactW, setExactW] = useState(1200);
  const [exactH, setExactH] = useState(800);
  const [background, setBackground] = useState("#ffffff");
  const [suffix, setSuffix] = useState(
    variant === "convert" || op === "convert" ? "" : op === "compress" ? "-compressed" : "-resized",
  );
  const [encodable, setEncodable] = useState<Set<ImageMime>>(() => new Set(["image/png", "image/jpeg"]));
  const [progress, setProgress] = useState<{ done: number; total: number; label: string } | null>(null);
  const [results, setResults] = useState<BatchItemResult[] | null>(null);
  const ctrlRef = useRef<AbortController | null>(null);
  const busy = progress !== null;

  useEffect(() => {
    void Promise.all((["image/webp", "image/avif"] as const).map(async (m) => [m, await canEncode(m)] as const)).then(
      (entries) => {
        const next = new Set<ImageMime>([
          "image/png",
          "image/jpeg",
          ...entries.filter(([, ok]) => ok).map(([m]) => m),
        ]);
        setEncodable(next);
        setFormat((curr) => (curr === "keep" || next.has(curr) ? curr : "image/jpeg"));
      },
    );
  }, []);

  const addFiles = (incoming: File[]) => {
    const valid = incoming.filter((f) => f.type.startsWith("image/") || /\.(svg|heic|avif)$/i.test(f.name));
    if (valid.length < incoming.length) {
      const skipped = incoming.length - valid.length;
      toast(`${skipped} non-image file${skipped === 1 ? "" : "s"} skipped`, "info");
    }
    setFiles((prev) => [...prev, ...valid]);
    setResults(null);
  };

  const { open, input } = useFilePicker({
    accept,
    multiple: true,
    onFiles: addFiles,
  });
  const { over, handlers } = useDropTarget(addFiles);

  const opts: BatchOptions = {
    format,
    quality: quality / 100,
    background,
    suffix,
    resize:
      resizeMode === "fit"
        ? { mode: "fit", maxW: maxSide, maxH: maxSide }
        : resizeMode === "scale"
          ? { mode: "scale", percent: scalePercent }
          : resizeMode === "exact"
            ? { mode: "exact", w: exactW, h: exactH }
            : { mode: "none" },
  };

  const processAll = async () => {
    ctrlRef.current = new AbortController();
    setResults(null);
    try {
      const done = await runBatch(
        files,
        opts,
        (prog, items) => {
          setProgress(prog);
          setResults([...items]);
        },
        ctrlRef.current.signal,
      );
      setResults(done);
      const okCount = done.filter((item) => item.ok).length;
      toast(
        `${okCount} of ${done.length} image${done.length === 1 ? "" : "s"} processed`,
        okCount === done.length ? "success" : "info",
      );
    } catch (err) {
      if (!isAbortError(err)) toast("Processing stopped unexpectedly", "error");
    } finally {
      setProgress(null);
    }
  };

  const okItems = results?.filter((r): r is Extract<BatchItemResult, { ok: true }> => r.ok) ?? [];
  const totalIn = files.reduce((sum, f) => sum + f.size, 0);
  const totalOut = okItems.reduce((sum, item) => sum + item.result.blob.size, 0);

  const downloadAll = async () => {
    if (okItems.length === 1) {
      downloadBlob(okItems[0].result.blob, okItems[0].name);
      return;
    }
    const zip = await buildZip(okItems.map((item) => ({ name: item.name, data: item.result.blob })));
    downloadBlob(zip, `images-${timestampSuffix()}.zip`);
  };

  useToolStatus(
    busy
      ? { text: progress?.label ?? "Processing…", tone: "busy" }
      : results
        ? `${okItems.length} done · ${formatBytes(totalIn)} → ${formatBytes(totalOut)}`
        : `${files.length} image${files.length === 1 ? "" : "s"} · ${formatBytes(totalIn)}`,
  );

  if (!files.length) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        {input}
        <FileDropZone
          onFiles={addFiles}
          multiple
          accept={accept}
          title={dropTitle ?? (variant === "convert" ? "Drop images to convert" : "Drop images to process in bulk")}
          hint={dropHint ?? "Everything is processed on this device. Results download as a ZIP."}
          icon={Images}
          className="w-full max-w-xl"
        />
      </div>
    );
  }

  const showQuality = format === "keep" || FORMATS[format].lossy;
  const panel = (
    <>
      <PanelSection title="Output format">
        <SegmentedControl
          label="Output format"
          value={format}
          onChange={setFormat}
          options={[
            ...(variant === "batch" ? [{ value: "keep" as const, label: "Same" }] : []),
            { value: "image/png" as const, label: "PNG" },
            { value: "image/jpeg" as const, label: "JPEG" },
            { value: "image/webp" as const, label: "WebP", disabled: !encodable.has("image/webp") },
            { value: "image/avif" as const, label: "AVIF", disabled: !encodable.has("image/avif") },
          ]}
        />
        {!encodable.has("image/avif") && (
          <p className="text-2xs text-muted">AVIF encoding isn't supported by this browser.</p>
        )}
        {showQuality && (
          <Slider label="Quality" min={1} max={100} value={quality} onChange={setQuality} format={(v) => `${v}%`} />
        )}
        {(format === "image/jpeg" || format === "keep") && (
          <Field label="Background for transparent pixels (JPEG)">
            <ColorInput label="Background" value={background} onChange={setBackground} />
          </Field>
        )}
      </PanelSection>

      <PanelSection title="Resize" defaultOpen={variant === "batch"} collapsible={variant === "convert"}>
        <SegmentedControl
          label="Resize mode"
          value={resizeMode}
          onChange={setResizeMode}
          options={[
            { value: "none", label: "None" },
            { value: "fit", label: "Max size" },
            { value: "scale", label: "Percent" },
            { value: "exact", label: "Exact" },
          ]}
        />
        {resizeMode === "fit" && (
          <Field label="Longest side (px)">
            {(id) => <NumberInput id={id} value={maxSide} min={16} max={16384} onChange={setMaxSide} suffix="px" />}
          </Field>
        )}
        {resizeMode === "scale" && (
          <Slider
            label="Scale"
            min={1}
            max={200}
            value={scalePercent}
            onChange={setScalePercent}
            format={(v) => `${v}%`}
          />
        )}
        {resizeMode === "exact" && (
          <div className="flex items-center gap-2">
            <NumberInput aria-label="Width" value={exactW} min={1} max={16384} onChange={setExactW} suffix="px" />
            <span className="text-muted">×</span>
            <NumberInput aria-label="Height" value={exactH} min={1} max={16384} onChange={setExactH} suffix="px" />
          </div>
        )}
        {resizeMode === "fit" && <p className="text-2xs text-muted">Images smaller than this are not enlarged.</p>}
      </PanelSection>

      <PanelSection title="File names">
        <Field
          label="Suffix"
          hint={
            files[0]
              ? `e.g. ${files[0].name.replace(/\.[^.]+$/, "")}${suffix}.${FORMATS[targetFormat(files[0], format)].ext}`
              : undefined
          }
        >
          {(id) => <Input id={id} value={suffix} onChange={(e) => setSuffix(e.target.value)} placeholder="-resized" />}
        </Field>
      </PanelSection>
    </>
  );

  return (
    <ToolLayout panel={panel} panelTitle="Settings">
      {input}
      <ToolActions>
        <Button size="sm" variant="ghost" icon={Plus} onClick={open} disabled={busy}>
          Add
        </Button>
        {okItems.length > 0 && !busy ? (
          <Button variant="primary" icon={okItems.length > 1 ? FolderArchive : Download} onClick={downloadAll}>
            {okItems.length > 1 ? `Download ZIP (${okItems.length})` : "Download"}
          </Button>
        ) : (
          <Button variant="primary" onClick={processAll} disabled={busy || !files.length}>
            {variant === "convert" ? "Convert" : "Process"} {files.length} image{files.length === 1 ? "" : "s"}
          </Button>
        )}
      </ToolActions>

      <div
        {...handlers}
        className={`flex min-h-full flex-col gap-3 p-3 ${over ? "ring-2 ring-accent ring-inset" : ""}`}
      >
        {busy && (
          <ProgressCard
            title={variant === "convert" ? "Converting images" : "Processing images"}
            progress={progress}
            onCancel={() => ctrlRef.current?.abort()}
            className="max-w-none"
          />
        )}

        {results && !busy && okItems.length > 0 && (
          <div className="flex items-center gap-4 card-flat px-4 py-3 text-sm">
            <span>
              <b className="tabular-nums">{okItems.length}</b> processed
            </span>
            <span className="text-secondary">
              {formatBytes(totalIn)} → <b className="text-primary">{formatBytes(totalOut)}</b>
            </span>
            <span className={totalOut < totalIn ? "text-success" : "text-warning"}>
              {totalOut < totalIn
                ? `${formatPercent(1 - totalOut / totalIn)} smaller`
                : `${formatPercent(totalOut / totalIn - 1)} larger`}
            </span>
            <Button size="xs" variant="ghost" className="ml-auto" onClick={() => setResults(null)}>
              Change settings
            </Button>
          </div>
        )}

        <ul className="divide-y divide-subtle overflow-hidden rounded-[var(--r-lg)] border border-line-mid">
          {files.map((file, idx) => {
            const item = results?.find((r) => r.file === file);
            return (
              <li key={`${file.name}-${idx}`} className="flex items-center gap-3 px-3 py-2 text-sm">
                {item ? (
                  item.ok ? (
                    <CheckCircle2 className="size-4 shrink-0 text-success" aria-label="Done" />
                  ) : (
                    <AlertTriangle className="size-4 shrink-0 text-warning" aria-label="Failed" />
                  )
                ) : (
                  <span className="size-4 shrink-0" />
                )}
                <span className="min-w-0 flex-1 truncate">{file.name}</span>
                {item?.ok ? (
                  <>
                    <span className="font-mono text-2xs text-muted max-sm:hidden">
                      {item.result.width}×{item.result.height}
                    </span>
                    <span className="font-mono text-2xs text-muted tabular-nums">
                      {formatBytes(file.size)} →{" "}
                      <span className="text-primary">{formatBytes(item.result.blob.size)}</span>
                    </span>
                    <IconButton
                      icon={Download}
                      label={`Download ${item.name}`}
                      size="xs"
                      onClick={() => downloadBlob(item.result.blob, item.name)}
                    />
                  </>
                ) : item && !item.ok ? (
                  <span className="max-w-[50%] truncate text-xs text-warning" title={item.error}>
                    {/heic|decode/i.test(item.error ?? "") || /\.heic$/i.test(file.name)
                      ? "This browser can't decode this format"
                      : item.error}
                  </span>
                ) : (
                  <span className="font-mono text-2xs text-muted tabular-nums">{formatBytes(file.size)}</span>
                )}
                {!busy && (
                  <IconButton
                    icon={Trash2}
                    label={`Remove ${file.name}`}
                    size="xs"
                    onClick={() => {
                      setFiles((prev) => prev.filter((_, i) => i !== idx));
                      setResults(null);
                    }}
                  />
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </ToolLayout>
  );
}
