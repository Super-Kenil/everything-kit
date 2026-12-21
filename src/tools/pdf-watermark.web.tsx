"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Stamp, X } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ColorInput } from "@/components/tool/kit/color-input";
import { ErrorNotice, type ErrorInfo } from "@/components/tool/kit/display";
import { FileDropZone } from "@/components/tool/kit/files";
import { Field, Input } from "@/components/tool/kit/inputs";
import { Slider } from "@/components/tool/kit/slider";
import { toast } from "@/components/tool/kit/toast";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { Button as ShadcnButton } from "@/components/ui/button";
import { baseName } from "@/lib/files";
import { COMMON_ERRORS, describeError, downloadBlob } from "@/lib/files/helpers";
import { pdfBlob, pdfErrorInfo, pdfOps } from "@/lib/pdf/ops";

const WATERMARK_PRESETS = ["CONFIDENTIAL", "DRAFT", "COPY", "SAMPLE", "DO NOT COPY", "APPROVED"];

export default function PdfWatermarkTool({ initial }: { initial?: { files?: File[] } }) {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [watermark, setWatermark] = useState({
    enabled: true,
    text: "CONFIDENTIAL",
    size: 64,
    color: "#d03030",
    opacity: 0.18,
    rotation: -35,
    pages: "all",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ErrorInfo | null>(null);
  const initRef = useRef(false);

  useEffect(() => {
    if (!initRef.current && initial?.files?.[0]) {
      initRef.current = true;
      setFile(initial.files[0]);
    }
  }, [initial]);

  useEffect(() => {
    if (!file) return;
    pdfOps.call<{ pageCount: number }>("info", { file }).then(
      (res) => setPageCount(res.pageCount),
      (err) => setError(pdfErrorInfo(err)),
    );
  }, [file]);

  useToolStatus(file ? `${pageCount} pages` : "Open a PDF");

  const handleApply = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const pages = Array.from({ length: pageCount }, (_, i) => ({ key: `p${i}`, src: 0, index: i, rotate: 0 }));
      const bytes = await pdfOps.call<Uint8Array>("assemble", { sources: [file], pages, watermark });
      downloadBlob(pdfBlob(bytes), `${baseName(file.name)}-watermarked.pdf`);
      toast("Watermark added");
    } catch (err) {
      setError(
        describeError(err, {
          ...COMMON_ERRORS.pdfExport,
          reason: (err as Error)?.message || COMMON_ERRORS.pdfExport.reason,
        }),
      );
    } finally {
      setBusy(false);
    }
  };

  if (!file) {
    return (
      <ToolPage>
        <FileDropZone
          onFiles={(files) => setFile(files[0] ?? null)}
          accept=".pdf,application/pdf"
          title="Drop a PDF"
          hint="Stamp CONFIDENTIAL, DRAFT or your own text across every page."
          icon={Stamp}
        />
      </ToolPage>
    );
  }

  const latinValid = !/[^\x20-\x7e\xa0-\xff]/.test(watermark.text);

  return (
    <ToolPage wide>
      <ToolActions>
        <Button size="sm" variant="ghost" icon={X} onClick={() => setFile(null)}>
          Close
        </Button>
        <Button
          variant="primary"
          icon={Download}
          onClick={handleApply}
          loading={busy}
          disabled={!watermark.text.trim() || !latinValid || !pageCount}
        >
          Add watermark & download
        </Button>
      </ToolActions>
      {error && <ErrorNotice error={error} onDismiss={() => setError(null)} />}
      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_300px]">
        <section className="card flex flex-col gap-4 p-5">
          <Field label="Text" hint={latinValid ? undefined : "Watermarks support Latin characters only (standard PDF fonts)."}>
            {(id) => (
              <Input
                id={id}
                value={watermark.text}
                onChange={(e) => setWatermark({ ...watermark, text: e.target.value })}
                aria-invalid={!latinValid}
                className="font-bold"
              />
            )}
          </Field>
          <div className="flex flex-wrap gap-1.5">
            {WATERMARK_PRESETS.map((text) => (
              <ShadcnButton
                key={text}
                type="button"
                variant={watermark.text === text ? "default" : "outline"}
                size="xs"
                className="rounded-full text-xs"
                onClick={() => setWatermark({ ...watermark, text })}
              >
                {text}
              </ShadcnButton>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Color">
              <ColorInput
                label="Watermark color"
                value={watermark.color}
                onChange={(color) => setWatermark({ ...watermark, color })}
              />
            </Field>
            <Field label="Pages" hint="“all” or ranges like 1-3, 5">
              {(id) => (
                <Input
                  id={id}
                  value={watermark.pages}
                  onChange={(e) => setWatermark({ ...watermark, pages: e.target.value })}
                  className="font-mono"
                />
              )}
            </Field>
          </div>
          <Slider
            label="Size"
            min={12}
            max={160}
            value={watermark.size}
            onChange={(size) => setWatermark({ ...watermark, size })}
            format={(v) => `${v}pt`}
          />
          <Slider
            label="Opacity"
            min={5}
            max={100}
            value={Math.round(100 * watermark.opacity)}
            onChange={(v) => setWatermark({ ...watermark, opacity: v / 100 })}
            format={(v) => `${v}%`}
          />
          <Slider
            label="Angle"
            min={-90}
            max={90}
            value={watermark.rotation}
            onChange={(rotation) => setWatermark({ ...watermark, rotation })}
            format={(v) => `${v}°`}
          />
        </section>
        <section className="flex flex-col items-center gap-2">
          <span className="label">Preview</span>
          <div
            className="relative flex aspect-[8.5/11] w-full max-w-[260px] items-center justify-center overflow-hidden rounded-md border border-border bg-white shadow-sm"
            aria-hidden="true"
          >
            <div className="absolute inset-x-6 top-8 space-y-2">
              {Array.from({ length: 14 }, (_, idx) => (
                <div key={idx} className="h-1.5 bg-[#e5e1d8]" style={{ width: `${65 + ((41 * idx) % 35)}%` }} />
              ))}
            </div>
            <span
              className="relative font-black whitespace-nowrap"
              style={{
                color: watermark.color,
                opacity: watermark.opacity,
                fontSize: 0.42 * watermark.size,
                transform: `rotate(${-watermark.rotation}deg)`,
                fontFamily: "Helvetica, Arial, sans-serif",
              }}
            >
              {watermark.text}
            </span>
          </div>
        </section>
      </div>
    </ToolPage>
  );
}
