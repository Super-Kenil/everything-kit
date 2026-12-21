"use client";

import { useEffect, useRef, useState } from "react";
import { Clipboard, Download, Link2, Link2Off } from "lucide-react";
import { Button, IconButton } from "@/components/tool/kit/buttons";
import { Dialog } from "@/components/tool/kit/dialog";
import { ErrorNotice, type ErrorInfo } from "@/components/tool/kit/display";
import { canEncode, useDebounced } from "@/components/tool/kit/hooks";
import { Field } from "@/components/tool/kit/inputs";
import { NumberInput } from "@/components/tool/kit/number-input";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Slider } from "@/components/tool/kit/slider";
import { toast } from "@/components/tool/kit/toast";
import { copyImageBlob } from "@/lib/design/helpers";
import { COMMON_ERRORS, describeError, downloadBlob, formatBytes } from "@/lib/files/helpers";
import { FORMATS } from "@/lib/images/core";
import { isAbortError } from "@/lib/workers/client";

export type ExportFormat = "image/png" | "image/jpeg" | "image/webp" | "image/avif";

export interface ExportDialogProps {
  open: boolean;
  onClose: () => void;
  size: { w: number; h: number };
  name: string;
  render: (
    opts: { format: ExportFormat; quality: number; width: number; height: number },
    signal: AbortSignal,
  ) => Promise<Blob>;
  formats?: ExportFormat[];
  defaultFormat?: ExportFormat;
}

export function ExportDialog({
  open,
  onClose,
  size,
  name,
  render,
  formats = ["image/png", "image/jpeg", "image/webp", "image/avif"],
  defaultFormat = "image/png",
}: ExportDialogProps) {
  const [format, setFormat] = useState<ExportFormat>(defaultFormat);
  const [quality, setQuality] = useState(90);
  const [width, setWidth] = useState(size.w);
  const [height, setHeight] = useState(size.h);
  const [lock, setLock] = useState(true);
  const [supported, setSupported] = useState<Set<ExportFormat>>(new Set(["image/png", "image/jpeg"]));
  const [estimate, setEstimate] = useState<{ bytes: number; blob: Blob } | null>(null);
  const [estimating, setEstimating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ErrorInfo | null>(null);
  const activeCtrlRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) return;
    setWidth(size.w);
    setHeight(size.h);
    setError(null);
    Promise.all(formats.map(async (f) => [f, await canEncode(f)] as const)).then((pairs) =>
      setSupported(new Set(pairs.filter(([, ok]) => ok).map(([f]) => f))),
    );
  }, [open, size.w, size.h]); // eslint-disable-line react-hooks/exhaustive-deps

  const aspect = size.h ? size.w / size.h : 1;
  const debounced = useDebounced({ format, quality, width, height }, 450);

  useEffect(() => {
    if (!open || !debounced.width || !debounced.height) return;
    const ctrl = new AbortController();
    setEstimating(true);
    setEstimate(null);
    render({ ...debounced, quality: debounced.quality / 100 }, ctrl.signal)
      .then(
        (blob) => {
          if (!ctrl.signal.aborted) setEstimate({ bytes: blob.size, blob });
        },
        (err) => {
          if (!ctrl.signal.aborted && !isAbortError(err)) {
            setError(
              describeError(err, {
                ...COMMON_ERRORS.imageEncode,
                reason: (err as Error)?.message || COMMON_ERRORS.imageEncode.reason,
              }),
            );
          }
        },
      )
      .finally(() => {
        if (!ctrl.signal.aborted) setEstimating(false);
      });
    return () => ctrl.abort();
  }, [open, debounced, render]);

  const matchesEstimate =
    debounced.format === format &&
    debounced.quality === quality &&
    debounced.width === width &&
    debounced.height === height;

  const renderNow = async () => {
    if (estimate && matchesEstimate) return estimate.blob;
    activeCtrlRef.current = new AbortController();
    return render({ format, quality: quality / 100, width, height }, activeCtrlRef.current.signal);
  };

  const handleDownload = async () => {
    setBusy(true);
    try {
      const blob = await renderNow();
      downloadBlob(blob, `${name}.${FORMATS[format].ext}`);
      onClose();
    } catch (err) {
      if (!isAbortError(err)) setError(describeError(err, COMMON_ERRORS.imageEncode));
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async () => {
    setBusy(true);
    try {
      const blob =
        format === "image/png"
          ? await renderNow()
          : await render({ format: "image/png", quality: 1, width, height }, new AbortController().signal);
      const ok = await copyImageBlob(blob);
      toast(ok ? "Image copied to clipboard" : "This browser blocked copying images to the clipboard", ok ? "success" : "error");
    } catch (err) {
      setError(describeError(err, COMMON_ERRORS.imageEncode));
    } finally {
      setBusy(false);
    }
  };

  const lossy = FORMATS[format].lossy;

  return (
    <Dialog
      open={open}
      onClose={() => {
        activeCtrlRef.current?.abort();
        onClose();
      }}
      title="Export image"
      footer={
        <>
          <span className="mr-auto text-xs text-muted">
            {estimating ? "Estimating size…" : estimate ? `≈ ${formatBytes(estimate.bytes)}` : ""}
          </span>
          <Button variant="ghost" icon={Clipboard} onClick={handleCopy} disabled={busy}>
            Copy
          </Button>
          <Button variant="primary" icon={Download} onClick={handleDownload} loading={busy} shortcut="enter">
            Download
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 p-4">
        <Field label="Format">
          <SegmentedControl
            label="Format"
            value={format}
            onChange={setFormat}
            options={formats.map((f) => ({
              value: f,
              label: FORMATS[f].label,
              disabled: !supported.has(f),
              title: supported.has(f) ? undefined : "Not supported by this browser",
            }))}
          />
        </Field>
        {lossy && <Slider label="Quality" min={1} max={100} value={quality} onChange={setQuality} format={(v) => `${v}%`} />}
        {format === "image/jpeg" && (
          <p className="-mt-2 text-2xs text-muted">JPEG has no transparency; transparent areas become white.</p>
        )}
        <Field label="Dimensions">
          <div className="flex items-center gap-2">
            <NumberInput
              aria-label="Width"
              value={width}
              min={1}
              max={16384}
              suffix="px"
              onChange={(w) => {
                setWidth(w);
                if (lock) setHeight(Math.max(1, Math.round(w / aspect)));
              }}
            />
            <IconButton
              icon={lock ? Link2 : Link2Off}
              label={lock ? "Unlock aspect ratio" : "Lock aspect ratio"}
              active={lock}
              onClick={() => setLock(!lock)}
            />
            <NumberInput
              aria-label="Height"
              value={height}
              min={1}
              max={16384}
              suffix="px"
              onChange={(h) => {
                setHeight(h);
                if (lock) setWidth(Math.max(1, Math.round(h * aspect)));
              }}
            />
          </div>
        </Field>
        <div className="flex gap-1.5">
          {[0.25, 0.5, 1, 2].map((mult) => (
            <Button
              key={mult}
              size="xs"
              variant="subtle"
              onClick={() => {
                setWidth(Math.round(size.w * mult));
                setHeight(Math.round(size.h * mult));
              }}
            >
              {100 * mult}%
            </Button>
          ))}
        </div>
        {error && <ErrorNotice error={error} compact onDismiss={() => setError(null)} />}
        <p className="text-2xs text-muted">
          Rendered at full resolution on this device. Metadata such as EXIF and GPS location is not included in the exported file.
        </p>
      </div>
    </Dialog>
  );
}
