"use client";

import { useEffect, useRef, useState } from "react";
import { Download, FileImage, X } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ErrorNotice } from "@/components/tool/kit/display";
import { FileDropZone } from "@/components/tool/kit/files";
import { canEncode } from "@/components/tool/kit/hooks";
import { Field, Input } from "@/components/tool/kit/inputs";
import { ProgressCard } from "@/components/tool/kit/progress";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Slider } from "@/components/tool/kit/slider";
import { toast } from "@/components/tool/kit/toast";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { useSinglePdf } from "@/components/tool/pdf-kit";
import { presetString } from "@/lib/design/helpers";
import { baseName } from "@/lib/files";
import { buildZip, downloadBlob, formatBytes, isMemoryError } from "@/lib/files/helpers";
import { parseRanges } from "@/lib/pdf/ranges";
import { renderPage } from "@/lib/pdf/render";

type OutMime = "image/png" | "image/jpeg" | "image/webp";

export default function PdfToImagesTool({
  initial,
  preset,
}: {
  initial?: { files?: File[] };
  preset?: Record<string, unknown>;
}) {
  const pdf = useSinglePdf(initial);
  const [format, setFormat] = useState<OutMime>(
    presetString(preset, "format", ["image/png", "image/jpeg", "image/webp"] as const) ?? "image/png",
  );
  const [webpOk, setWebpOk] = useState(false);
  useEffect(() => {
    void canEncode("image/webp").then(setWebpOk);
  }, []);

  const [dpi, setDpi] = useState(150);
  const [quality, setQuality] = useState(90);
  const [rangeText, setRangeText] = useState("");
  const [progress, setProgress] = useState<{ done: number; total: number; label?: string } | null>(null);
  const cancelRef = useRef(false);

  const pageCount = pdf.pageCount;
  let targetPages: number[] = [];
  let rangeError: string | null = null;
  try {
    targetPages = rangeText.trim()
      ? parseRanges(rangeText, pageCount).flat()
      : Array.from({ length: pageCount }, (_, i) => i);
  } catch (err) {
    rangeError = (err as Error).message;
  }

  const handleConvert = async () => {
    if (!pdf.doc || !pdf.file) return;
    cancelRef.current = false;
    const files: Array<{ name: string; data: Blob }> = [];
    const stem = baseName(pdf.file.name);
    const pad = String(pageCount).length;
    try {
      for (let i = 0; i < targetPages.length && !cancelRef.current; i++) {
        setProgress({
          done: i,
          total: targetPages.length,
          label: `Rendering page ${targetPages[i] + 1} (${i + 1} of ${targetPages.length})`,
        });
        const page = await pdf.doc.getPage(targetPages[i] + 1);
        const canvas = await renderPage(page, { scale: dpi / 72 });
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, format, quality / 100));
        canvas.width = canvas.height = 0;
        page.cleanup();
        const ext = format === "image/png" ? "png" : format === "image/webp" ? "webp" : "jpg";
        if (blob) {
          files.push({
            name: `${stem}-page-${String(targetPages[i] + 1).padStart(pad, "0")}.${ext}`,
            data: blob,
          });
        }
        await new Promise((r) => setTimeout(r, 0));
      }
      if (cancelRef.current) return;
      if (files.length === 1) {
        downloadBlob(files[0].data, files[0].name);
      } else if (files.length) {
        setProgress({ done: targetPages.length, total: targetPages.length, label: "Creating ZIP…" });
        downloadBlob(await buildZip(files), `${stem}-images.zip`);
      }
      const bytes = files.reduce((acc, item) => acc + item.data.size, 0);
      toast(`Exported ${files.length} image${files.length === 1 ? "" : "s"} (${formatBytes(bytes)})`);
    } catch (err) {
      pdf.setError({
        title: "The pages could not be rendered.",
        reason: isMemoryError(err)
          ? "The browser ran out of memory at this resolution."
          : "A page may use features this browser can't render.",
        action: isMemoryError(err) ? "Choose a lower DPI or fewer pages." : "Try a different page range.",
      });
    } finally {
      setProgress(null);
    }
  };

  useToolStatus(
    progress
      ? { text: progress.label ?? "Rendering…", tone: "busy" }
      : pdf.file
        ? `${targetPages.length} of ${pageCount} pages at ${dpi} DPI`
        : "Open a PDF",
  );

  if (!(pdf.doc && pdf.file)) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6">
        <FileDropZone
          onFiles={(files) => files[0] && pdf.open(files[0])}
          accept=".pdf,application/pdf"
          title="Drop a PDF to convert to images"
          hint="PNG or JPEG at 72–300 DPI. Multiple pages download as a ZIP."
          icon={FileImage}
          className="w-full max-w-xl"
        />
        {pdf.error && <ErrorNotice error={pdf.error} className="w-full max-w-xl" />}
      </div>
    );
  }

  return (
    <ToolPage>
      <ToolActions>
        <Button size="sm" variant="ghost" icon={X} onClick={pdf.close}>
          Close
        </Button>
        <Button
          variant="primary"
          icon={Download}
          disabled={!targetPages.length || !!rangeError || !!progress}
          onClick={handleConvert}
        >
          Convert {targetPages.length} page{targetPages.length === 1 ? "" : "s"}
        </Button>
      </ToolActions>
      <p className="text-sm">
        <span className="font-medium">{pdf.file.name}</span>{" "}
        <span className="text-muted">
          · {pageCount} pages · {formatBytes(pdf.file.size)}
        </span>
      </p>
      <div className="grid gap-4 card-flat p-4 sm:grid-cols-2">
        <Field label="Format">
          <SegmentedControl
            label="Format"
            value={format}
            onChange={setFormat}
            options={[
              { value: "image/png", label: "PNG (lossless)" },
              { value: "image/jpeg", label: "JPEG (smaller)" },
              ...(webpOk ? [{ value: "image/webp" as const, label: "WebP" }] : []),
            ]}
          />
        </Field>
        <Field label="Resolution">
          <SegmentedControl
            label="Resolution"
            value={String(dpi)}
            onChange={(v) => setDpi(Number(v))}
            options={[72, 150, 200, 300].map((v) => ({ value: String(v), label: `${v} DPI` }))}
          />
        </Field>
        {format !== "image/png" && (
          <Slider label="Quality" min={30} max={100} value={quality} onChange={setQuality} format={(v) => `${v}%`} />
        )}
        <Field label="Pages" hint={rangeError ?? "Leave empty for all pages, or e.g. 1-3, 8"}>
          {(id) => (
            <Input
              id={id}
              value={rangeText}
              onChange={(e) => setRangeText(e.target.value)}
              placeholder={`All (1-${pageCount})`}
              className="font-mono"
              aria-invalid={!!rangeError}
            />
          )}
        </Field>
      </div>
      {pdf.error && <ErrorNotice error={pdf.error} onDismiss={() => pdf.setError(null)} />}
      {progress && (
        <ProgressCard
          title="Converting pages"
          progress={progress}
          onCancel={() => {
            cancelRef.current = true;
          }}
          className="max-w-none"
        />
      )}
      <p className="text-xs text-muted">
        A Letter/A4 page at 300 DPI is about 2550 × 3300 pixels. Rendering uses pdf.js in this browser.
      </p>
    </ToolPage>
  );
}
