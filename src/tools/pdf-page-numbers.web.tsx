"use client";

import { useEffect, useRef, useState } from "react";
import { Download, ListOrdered, X } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ColorInput } from "@/components/tool/kit/color-input";
import { ErrorNotice, type ErrorInfo } from "@/components/tool/kit/display";
import { FileDropZone } from "@/components/tool/kit/files";
import { Field, Input } from "@/components/tool/kit/inputs";
import { NumberInput } from "@/components/tool/kit/number-input";
import { Slider } from "@/components/tool/kit/slider";
import { toast } from "@/components/tool/kit/toast";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Radio, RadioGroup } from "@/components/ui/radio-group";
import { baseName } from "@/lib/files";
import { COMMON_ERRORS, describeError, downloadBlob } from "@/lib/files/helpers";
import { pdfBlob, pdfErrorInfo, pdfOps } from "@/lib/pdf/ops";

const FORMAT_CHIPS = ["{n}", "Page {n}", "Page {n} of {total}", "{n} / {total}", "— {n} —"];
const POSITIONS = ["top-left", "top-center", "top-right", "bottom-left", "bottom-center", "bottom-right"] as const;

export default function PdfPageNumbersTool({ initial }: { initial?: { files?: File[] } }) {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [opts, setOpts] = useState<{
    format: string;
    position: (typeof POSITIONS)[number];
    size: number;
    margin: number;
    start: number;
    pages: string;
    color: string;
  }>({
    format: "Page {n} of {total}",
    position: "bottom-center",
    size: 10,
    margin: 28,
    start: 1,
    pages: "all",
    color: "#333333",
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
      const bytes = await pdfOps.call<Uint8Array>("pageNumbers", { file, opts });
      downloadBlob(pdfBlob(bytes), `${baseName(file.name)}-numbered.pdf`);
      toast("Page numbers added");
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
          hint="Add page numbers in any corner, with your own format and starting number."
          icon={ListOrdered}
        />
      </ToolPage>
    );
  }

  const previewText = opts.format
    .replace("{n}", String(opts.start))
    .replace("{total}", String(opts.start + pageCount - 1));
  const [vert, horiz] = opts.position.split("-") as ["top" | "bottom", "left" | "center" | "right"];

  return (
    <ToolPage wide>
      <ToolActions>
        <Button size="sm" variant="ghost" icon={X} onClick={() => setFile(null)}>
          Close
        </Button>
        <Button variant="primary" icon={Download} onClick={handleApply} loading={busy}>
          Add numbers & download
        </Button>
      </ToolActions>
      {error && <ErrorNotice error={error} onDismiss={() => setError(null)} />}
      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_280px]">
        <section className="card flex flex-col gap-4 p-5">
          <Field label="Format" hint="{n} is the page number, {total} the last number">
            {(id) => (
              <Input
                id={id}
                value={opts.format}
                onChange={(e) => setOpts({ ...opts, format: e.target.value })}
                className="font-mono"
              />
            )}
          </Field>
          <div className="flex flex-wrap gap-1.5">
            {FORMAT_CHIPS.map((fmt) => (
              <ShadcnButton
                key={fmt}
                type="button"
                variant={opts.format === fmt ? "default" : "outline"}
                size="xs"
                className="rounded-full font-mono text-xs"
                onClick={() => setOpts({ ...opts, format: fmt })}
              >
                {fmt}
              </ShadcnButton>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Start at">
              {(id) => <NumberInput id={id} value={opts.start} min={0} onChange={(start) => setOpts({ ...opts, start })} />}
            </Field>
            <Field label="Pages" hint="“all” or e.g. 2-">
              {(id) => (
                <Input
                  id={id}
                  value={opts.pages}
                  onChange={(e) => setOpts({ ...opts, pages: e.target.value })}
                  className="font-mono"
                />
              )}
            </Field>
            <Field label="Color">
              <ColorInput
                label="Number color"
                value={opts.color}
                onChange={(color) => setOpts({ ...opts, color })}
              />
            </Field>
          </div>
          <Slider
            label="Font size"
            min={6}
            max={36}
            value={opts.size}
            onChange={(size) => setOpts({ ...opts, size })}
            format={(v) => `${v}pt`}
          />
          <Slider
            label="Margin"
            min={8}
            max={96}
            value={opts.margin}
            onChange={(margin) => setOpts({ ...opts, margin })}
            format={(v) => `${v}pt`}
          />
        </section>
        <section className="flex flex-col items-center gap-3">
          <span className="label">Position</span>
          <RadioGroup
            aria-label="Page number position"
            value={opts.position}
            onValueChange={(next) => {
              if (next) setOpts({ ...opts, position: next as (typeof POSITIONS)[number] });
            }}
            className="relative block aspect-[8.5/11] w-full max-w-[240px] rounded-md border border-border bg-white shadow-sm"
          >
            {POSITIONS.map((pos) => {
              const [v, h] = pos.split("-") as ["top" | "bottom", "left" | "center" | "right"];
              return (
                <Radio
                  key={pos}
                  value={pos}
                  aria-label={pos.replace("-", " ")}
                  className={`absolute flex h-8 w-16 aspect-auto items-center justify-center rounded-sm font-mono text-[10px] font-bold text-[#111] shadow-none ${
                    opts.position === pos
                      ? "border border-neutral-900 bg-neutral-900 text-white data-[checked]:border-neutral-900"
                      : "border border-dashed border-neutral-400 bg-transparent text-neutral-700 hover:border-neutral-900"
                  }`}
                  style={{
                    [v === "top" ? "top" : "bottom"]: 8,
                    ...(h === "left"
                      ? { left: 8 }
                      : h === "right"
                        ? { right: 8 }
                        : { left: "50%", transform: "translateX(-50%)" }),
                  }}
                >
                  {opts.position === pos ? previewText : <span className="sr-only">{pos.replace("-", " ")}</span>}
                </Radio>
              );
            })}
            <div className="absolute inset-x-6 top-14 space-y-2" aria-hidden="true">
              {Array.from({ length: 9 }, (_, idx) => (
                <div key={idx} className="h-1.5 bg-[#e5e1d8]" style={{ width: `${70 + ((37 * idx) % 30)}%` }} />
              ))}
            </div>
          </RadioGroup>
          <p className="text-center text-xs text-secondary">
            {vert} {horiz} · rotated pages are numbered upright
          </p>
        </section>
      </div>
    </ToolPage>
  );
}
