"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Images, Plus } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ErrorNotice, type ErrorInfo } from "@/components/tool/kit/display";
import { FileDropZone, useDropTarget, useFilePicker } from "@/components/tool/kit/files";
import { useObjectUrl } from "@/components/tool/kit/hooks";
import { Field } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { PanelSection } from "@/components/tool/kit/panel";
import { ProgressCard } from "@/components/tool/kit/progress";
import { ReorderList } from "@/components/tool/kit/reorder-list";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Slider } from "@/components/tool/kit/slider";
import { toast } from "@/components/tool/kit/toast";
import { COMMON_ERRORS, describeError, downloadBlob, formatBytes } from "@/lib/files/helpers";
import { presetString, type ToolPreset } from "@/lib/design/helpers";
import { imageEngine } from "@/lib/images/image-engine";
import { pdfBlob, pdfOps } from "@/lib/pdf/ops";
import { isAbortError } from "@/lib/workers/client";

interface ImageEntry {
  id: string;
  file: File;
}

function ImageThumb({ file }: { file: File }) {
  const url = useObjectUrl(file);
  return url ? (
    <img src={url} alt="" className="size-10 shrink-0 rounded-sm bg-white object-cover" />
  ) : (
    <span className="size-10" />
  );
}

export default function ImagesToPdfTool({
  initial,
  preset,
}: {
  initial?: { files?: File[] };
  preset?: ToolPreset;
}) {
  const accept = presetString(preset, "accept") ?? "image/*";
  const dropTitle = presetString(preset, "dropTitle") ?? "Drop images to combine into a PDF";
  const dropHint = presetString(preset, "dropHint") ?? "One image per page, in the order you choose";
  const [items, setItems] = useState<ImageEntry[]>([]);
  const [size, setSize] = useState<"a4" | "letter" | "legal" | "a5" | "fit">("a4");
  const [orientation, setOrientation] = useState<"auto" | "portrait" | "landscape">("auto");
  const [margin, setMargin] = useState(24);
  const [fit, setFit] = useState<"contain" | "cover">("contain");
  const [quality, setQuality] = useState(85);
  const [progress, setProgress] = useState<{ done: number; total: number; label?: string } | null>(null);
  const [error, setError] = useState<ErrorInfo | null>(null);
  const ctrlRef = useRef<AbortController | null>(null);

  const addFiles = (files: File[]) => {
    const imgs = files.filter((f) => f.type.startsWith("image/"));
    if (imgs.length < files.length) toast("Non-image files were skipped", "info");
    setItems((prev) => [...prev, ...imgs.map((file) => ({ id: Math.random().toString(36).slice(2), file }))]);
  };

  const initRef = useRef(false);
  useEffect(() => {
    if (!initRef.current && initial?.files?.length) {
      initRef.current = true;
      addFiles(initial.files);
    }
  }, [initial]);

  const { open, input } = useFilePicker({ accept, multiple: true, onFiles: addFiles });
  const { over, handlers } = useDropTarget(addFiles);

  const handleCreate = async () => {
    ctrlRef.current = new AbortController();
    setError(null);
    const signal = ctrlRef.current.signal;
    try {
      const prepared: Array<{ blob: Blob; width: number; height: number }> = [];
      for (let i = 0; i < items.length; i++) {
        setProgress({ done: i, total: 2 * items.length, label: `Preparing ${items[i].file.name}` });
        const f = items[i].file;
        if (f.type === "image/jpeg" && quality >= 95) {
          const bmp = await createImageBitmap(f);
          prepared.push({ blob: f, width: bmp.width, height: bmp.height });
          bmp.close();
        } else {
          const out = await imageEngine.call<{ blob: Blob; width: number; height: number }>(
            "process",
            {
              file: f,
              format: f.type === "image/png" ? "image/png" : "image/jpeg",
              quality: quality / 100,
              maxSide: 4000,
            },
            { signal },
          );
          prepared.push({ blob: out.blob, width: out.width, height: out.height });
        }
      }
      const pdfBytes = await pdfOps.call<Uint8Array>(
        "images",
        { images: prepared, opts: { size, orientation, margin, fit } },
        {
          signal,
          onProgress: (p) => setProgress({ done: items.length + p.done, total: 2 * items.length, label: p.label }),
        },
      );
      downloadBlob(pdfBlob(pdfBytes), "images.pdf");
      toast(`Created ${items.length}-page PDF (${formatBytes(pdfBytes.byteLength)})`);
    } catch (err) {
      if (!isAbortError(err)) {
        setError(
          describeError(err, {
            ...COMMON_ERRORS.pdfExport,
            reason: "An image may be in a format this browser can't decode, or memory ran out.",
          }),
        );
      }
    } finally {
      setProgress(null);
    }
  };

  useToolStatus(
    progress
      ? { text: progress.label ?? "Working…", tone: "busy" }
      : `${items.length} image${items.length === 1 ? "" : "s"}`,
  );

  if (!items.length) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        {input}
        <FileDropZone
          onFiles={addFiles}
          multiple
          accept={accept}
          title={dropTitle}
          hint={dropHint}
          icon={Images}
          className="w-full max-w-xl"
        />
      </div>
    );
  }

  const panel = (
    <PanelSection title="Page setup">
      <Field label="Page size">
        <SegmentedControl
          label="Page size"
          value={size}
          onChange={setSize}
          options={[
            { value: "a4", label: "A4" },
            { value: "letter", label: "Letter" },
            { value: "legal", label: "Legal" },
            { value: "a5", label: "A5" },
            { value: "fit", label: "Fit image" },
          ]}
        />
      </Field>
      {size !== "fit" && (
        <>
          <Field label="Orientation">
            <SegmentedControl
              label="Orientation"
              value={orientation}
              onChange={setOrientation}
              options={[
                { value: "auto", label: "Auto" },
                { value: "portrait", label: "Portrait" },
                { value: "landscape", label: "Landscape" },
              ]}
            />
          </Field>
          <Field label="Image placement">
            <SegmentedControl
              label="Image placement"
              value={fit}
              onChange={setFit}
              options={[
                { value: "contain", label: "Fit inside" },
                { value: "cover", label: "Fill page" },
              ]}
            />
          </Field>
        </>
      )}
      <Slider label="Margin" min={0} max={72} value={margin} onChange={setMargin} format={(v) => `${v}pt`} />
      <Slider
        label="Image quality"
        min={40}
        max={100}
        value={quality}
        onChange={setQuality}
        format={(v) => (v >= 95 ? "Original JPEG" : `${v}%`)}
      />
    </PanelSection>
  );

  return (
    <ToolLayout panel={panel} panelTitle="Page setup">
      {input}
      <ToolActions>
        <Button size="sm" variant="ghost" icon={Plus} onClick={open}>
          Add images
        </Button>
        <Button variant="primary" icon={Download} disabled={!!progress} onClick={handleCreate}>
          Create PDF
        </Button>
      </ToolActions>
      <div
        {...handlers}
        className={
          over
            ? "flex min-h-full flex-col gap-3 p-4 ring-2 ring-accent ring-inset"
            : "flex min-h-full flex-col gap-3 p-4"
        }
      >
        {error && <ErrorNotice error={error} onDismiss={() => setError(null)} />}
        {progress && (
          <ProgressCard
            title="Creating PDF"
            progress={progress}
            onCancel={() => ctrlRef.current?.abort()}
            className="max-w-none"
          />
        )}
        <ReorderList
          label="Images in page order"
          items={items}
          setItems={setItems}
          keyOf={(item) => item.id}
          render={(item) => (
            <div className="flex items-center gap-3">
              <ImageThumb file={item.file} />
              <div className="min-w-0">
                <p className="truncate text-sm">{item.file.name}</p>
                <p className="text-2xs text-muted">{formatBytes(item.file.size)}</p>
              </div>
            </div>
          )}
        />
      </div>
    </ToolLayout>
  );
}
