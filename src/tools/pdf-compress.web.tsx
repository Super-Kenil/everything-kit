"use client";

import { useRef, useState } from "react";
import { Download, Minimize2, X } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ErrorNotice, Notice } from "@/components/tool/kit/display";
import { FileDropZone } from "@/components/tool/kit/files";
import { Field } from "@/components/tool/kit/inputs";
import { ProgressCard } from "@/components/tool/kit/progress";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Slider } from "@/components/tool/kit/slider";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { cn } from "@/lib/utils";
import { Radio, RadioGroup } from "@/components/ui/radio-group";
import { useSinglePdf } from "@/components/tool/pdf-kit";
import { formatPercent } from "@/lib/design/helpers";
import { COMMON_ERRORS, baseName, describeError, downloadBlob, formatBytes, isMemoryError } from "@/lib/files/helpers";
import { pdfBlob, pdfOps } from "@/lib/pdf/ops";
import { renderPage } from "@/lib/pdf/render";
import { isAbortError } from "@/lib/workers/client";

export default function PdfCompressTool({ initial }: { initial?: { files?: File[] } }) {
  const pdf = useSinglePdf(initial);
  const [mode, setMode] = useState<"structure" | "raster">("structure");
  const [dpi, setDpi] = useState(120);
  const [quality, setQuality] = useState(70);
  const [out, setOut] = useState<Blob | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number; label?: string } | null>(null);
  const ctrlRef = useRef<AbortController | null>(null);

  const compress = async () => {
    if (!pdf.file || !pdf.doc) return;
    setOut(null);
    ctrlRef.current = new AbortController();
    const signal = ctrlRef.current.signal;
    try {
      if (mode === "structure") {
        setProgress({ done: 0, total: 1, label: "Optimizing structure…" });
        const bytes = await pdfOps.call<Uint8Array>("optimize", { file: pdf.file }, { signal });
        setOut(pdfBlob(bytes));
      } else {
        const images: Array<{ blob: Blob; width: number; height: number }> = [];
        for (let pageNum = 1; pageNum <= pdf.doc.numPages; pageNum++) {
          if (signal.aborted) throw new DOMException("cancelled", "AbortError");
          setProgress({
            done: pageNum - 1,
            total: pdf.doc.numPages + 1,
            label: `Rasterizing page ${pageNum} of ${pdf.doc.numPages}`,
          });
          const page = await pdf.doc.getPage(pageNum);
          const canvas = await renderPage(page, { scale: dpi / 72 });
          const blob = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob(resolve, "image/jpeg", quality / 100),
          );
          if (!blob) throw new Error("encode");
          images.push({ blob, width: canvas.width, height: canvas.height });
          canvas.width = canvas.height = 0;
          page.cleanup();
          await new Promise((resolve) => setTimeout(resolve, 0));
        }
        setProgress({ done: pdf.doc.numPages, total: pdf.doc.numPages + 1, label: "Assembling PDF…" });
        const bytes = await pdfOps.call<Uint8Array>(
          "images",
          { images, opts: { size: "fit", orientation: "auto", margin: 0, fit: "contain", dpi } },
          { signal },
        );
        setOut(pdfBlob(bytes));
      }
    } catch (err) {
      if (!isAbortError(err)) {
        pdf.setError(
          describeError(
            err,
            isMemoryError(err)
              ? COMMON_ERRORS.pdfExport
              : {
                  ...COMMON_ERRORS.pdfExport,
                  reason: "Some content in this PDF could not be processed in the browser.",
                },
          ),
        );
      }
    } finally {
      setProgress(null);
    }
  };

  const savings = pdf.file && out ? 1 - out.size / pdf.file.size : 0;

  useToolStatus(
    progress
      ? { text: progress.label ?? "Compressing…", tone: "busy" }
      : out && pdf.file
        ? `${formatBytes(pdf.file.size)} → ${formatBytes(out.size)}`
        : pdf.file
          ? `${pdf.pageCount} pages · ${formatBytes(pdf.file.size)}`
          : "Open a PDF to compress",
  );

  if (!pdf.file) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6">
        <FileDropZone
          onFiles={(files) => {
            setOut(null);
            void pdf.open(files[0]);
          }}
          accept=".pdf,application/pdf"
          title="Drop a PDF to compress"
          hint="Results vary by document; scanned PDFs shrink the most"
          icon={Minimize2}
          className="w-full max-w-xl"
        />
        {pdf.error && <ErrorNotice error={pdf.error} className="w-full max-w-xl" />}
      </div>
    );
  }

  return (
    <ToolPage>
      <ToolActions>
        <Button
          size="sm"
          variant="ghost"
          icon={X}
          onClick={() => {
            pdf.close();
            setOut(null);
          }}
        >
          Close
        </Button>
        {out ? (
          <Button
            variant="primary"
            icon={Download}
            onClick={() => downloadBlob(out, `${baseName(pdf.file!.name)}-compressed.pdf`)}
          >
            Download
          </Button>
        ) : (
          <Button variant="primary" icon={Minimize2} disabled={!!progress || !pdf.doc} onClick={compress}>
            Compress
          </Button>
        )}
      </ToolActions>

      <p className="text-sm">
        <span className="font-medium">{pdf.file.name}</span>{" "}
        <span className="text-muted">
          · {pdf.pageCount} pages · {formatBytes(pdf.file.size)}
        </span>
      </p>

      <div className="grid gap-2 sm:grid-cols-2">
        <RadioGroup
          aria-label="Compression mode"
          className="flex flex-col gap-2"
          value={mode}
          onValueChange={(next) => {
            if (!next) return;
            setMode(next as "structure" | "raster");
            setOut(null);
          }}
        >
          {(
            [
              [
                "structure",
                "Optimize structure",
                "Lossless. Removes unused objects and compresses the file’s internal structure. Text stays selectable. Savings are usually modest.",
              ],
              [
                "raster",
                "Reduce to images",
                "Strong. Renders every page as a JPEG at the chosen resolution. Text is no longer selectable or searchable. Best for scans.",
              ],
            ] as const
          ).map(([id, title, desc]) => (
            <Radio
              key={id}
              value={id}
              className="h-auto w-full aspect-auto flex-col items-start gap-1 rounded-lg border border-border bg-card p-3 text-left font-normal shadow-xs hover:border-ring/50 data-[checked]:border-primary data-[checked]:bg-accent"
            >
              <span className="text-sm font-medium text-foreground">{title}</span>
              <span className="text-xs text-muted-foreground">{desc}</span>
            </Radio>
          ))}
        </RadioGroup>
      </div>

      {mode === "raster" && (
        <div className="grid gap-4 card-flat p-4 sm:grid-cols-2">
          <Field label="Resolution">
            <SegmentedControl
              label="Resolution"
              value={String(dpi)}
              onChange={(v) => {
                setDpi(Number(v));
                setOut(null);
              }}
              options={[72, 96, 120, 150, 200].map((val) => ({ value: String(val), label: `${val}` }))}
            />
          </Field>
          <Slider
            label="JPEG quality"
            min={20}
            max={95}
            value={quality}
            onChange={(v) => {
              setQuality(v);
              setOut(null);
            }}
            format={(v) => `${v}%`}
          />
        </div>
      )}

      <Notice tone="warning">
        Client-side compression can’t match desktop software in every case. Output quality and size vary by document, always check the result.
      </Notice>
      {pdf.error && <ErrorNotice error={pdf.error} onDismiss={() => pdf.setError(null)} />}
      {progress && (
        <ProgressCard
          title="Compressing PDF"
          progress={progress}
          onCancel={() => ctrlRef.current?.abort()}
          className="max-w-none"
        />
      )}

      {out && (
        <div className="flex items-center gap-6 card-flat p-4">
          <div>
            <p className="text-2xs tracking-wider text-muted uppercase">Original</p>
            <p className="text-lg font-semibold tabular-nums">{formatBytes(pdf.file.size)}</p>
          </div>
          <div>
            <p className="text-2xs tracking-wider text-muted uppercase">Compressed</p>
            <p className="text-lg font-semibold tabular-nums">{formatBytes(out.size)}</p>
          </div>
          <div>
            <p className="text-2xs tracking-wider text-muted uppercase">Savings</p>
            <p className={cn("text-lg font-semibold tabular-nums", savings > 0 ? "text-success" : "text-warning")}>
              {formatPercent(savings)}
            </p>
          </div>
          {savings <= 0 && (
            <p className="text-xs text-warning">
              The result isn’t smaller.{" "}
              {mode === "structure" ? "Try “Reduce to images”." : "Lower the resolution or quality, or keep the original."}
            </p>
          )}
        </div>
      )}
    </ToolPage>
  );
}
