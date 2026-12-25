"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeftRight, Download, LayoutGrid, ScanLine, X } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ErrorNotice, Notice, type ErrorInfo } from "@/components/tool/kit/display";
import { FileDropZone } from "@/components/tool/kit/files";
import { useAsync, useDebounced } from "@/components/tool/kit/hooks";
import { Field, Input } from "@/components/tool/kit/inputs";
import { NumberInput } from "@/components/tool/kit/number-input";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Select } from "@/components/tool/kit/select";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { presetString } from "@/lib/design/helpers";
import { baseName } from "@/lib/files";
import { formatBytes, downloadBlob } from "@/lib/files/helpers";
import { contentMargins, PAPER, type LayoutOptions, type PaperKey } from "@/lib/pdf/layout";
import { pdfBlob, pdfErrorInfo, pdfOps } from "@/lib/pdf/ops";
import { openPdf, renderPage } from "@/lib/pdf/render";

const PT_PER_MM = 72 / 25.4;
const NUP_GRIDS: Record<string, [number, number]> = {
  "2": [2, 1],
  "4": [2, 2],
  "6": [2, 3],
  "8": [2, 4],
  "9": [3, 3],
  "16": [4, 4],
};
const PAPER_KEYS = Object.keys(PAPER) as PaperKey[];
const OUT_SUFFIX: Record<string, string> = {
  nup: "n-up",
  booklet: "booklet",
  crop: "cropped",
  resize: "resized",
  margins: "margins",
  alternate: "interleaved",
};

interface MarginsMm {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

const toPtMargins = (m: MarginsMm) => ({
  top: m.top * PT_PER_MM,
  right: m.right * PT_PER_MM,
  bottom: m.bottom * PT_PER_MM,
  left: m.left * PT_PER_MM,
});

function MarginsInputs({ value, onChange }: { value: MarginsMm; onChange: (next: MarginsMm) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {(["top", "right", "bottom", "left"] as const).map((side) => (
        <Field key={side} label={`${side[0].toUpperCase()}${side.slice(1)} (mm)`}>
          {(id) => (
            <NumberInput
              id={id}
              value={value[side]}
              min={0}
              max={500}
              step={0.5}
              onChange={(v) => onChange({ ...value, [side]: v })}
            />
          )}
        </Field>
      ))}
    </div>
  );
}

export default function PdfLayoutTool({
  initial,
  preset,
}: {
  initial?: { files?: File[] };
  preset?: Record<string, unknown>;
}) {
  const mode =
    presetString(preset, "mode", ["nup", "booklet", "crop", "resize", "margins", "alternate"] as const) ?? "nup";
  const [files, setFiles] = useState<File[]>([]);
  const [grid, setGrid] = useState(presetString(preset, "grid", Object.keys(NUP_GRIDS)) ?? "2");
  const [paper, setPaper] = useState<PaperKey | "source">(mode === "booklet" ? "source" : "A4");
  const [orientation, setOrientation] = useState<"auto" | "portrait" | "landscape">("auto");
  const [marginMm, setMarginMm] = useState(6 * +(mode === "nup"));
  const [gapMm, setGapMm] = useState(4 * +(mode === "nup"));
  const [order, setOrder] = useState<"rows" | "cols">("rows");
  const [border, setBorder] = useState(false);
  const [pages, setPages] = useState("all");
  const [boxMargins, setBoxMargins] = useState<MarginsMm>(
    mode === "crop" ? { top: 10, right: 10, bottom: 10, left: 10 } : { top: 15, right: 15, bottom: 15, left: 15 },
  );
  const [keepSize, setKeepSize] = useState(false);
  const [reverseSecond, setReverseSecond] = useState(true);
  const [detecting, setDetecting] = useState(false);
  const [previews, setPreviews] = useState<string[]>([]);
  const [localError, setLocalError] = useState<ErrorInfo | null>(null);
  const initRef = useRef(false);

  useEffect(() => {
    if (!initRef.current && initial?.files?.length) {
      initRef.current = true;
      setFiles(initial.files.slice(0, mode === "alternate" ? 2 : 1));
    }
  }, [initial, mode]);

  const spec = useMemo<LayoutOptions>(() => {
    const [cols, rows] = NUP_GRIDS[grid] ?? [2, 1];
    if (mode === "nup") return { mode: "nup", cols, rows, paper, orientation, margin: marginMm * PT_PER_MM, gap: gapMm * PT_PER_MM, order, border, pages };
    if (mode === "booklet") return { mode: "booklet", paper, margin: marginMm * PT_PER_MM, gap: gapMm * PT_PER_MM };
    if (mode === "crop") return { mode: "crop", margins: toPtMargins(boxMargins), pages };
    if (mode === "resize") return { mode: "resize", paper: paper === "source" ? "A4" : paper, orientation, margin: marginMm * PT_PER_MM, pages };
    if (mode === "margins") return { mode: "margins", margins: toPtMargins(boxMargins), keepSize, pages };
    return { mode: "alternate", reverseSecond };
  }, [mode, grid, paper, orientation, marginMm, gapMm, order, border, pages, boxMargins, keepSize, reverseSecond]);

  const debouncedSpec = useDebounced(spec, 350);
  const ready = files.length >= (mode === "alternate" ? 2 : 1);

  const job = useAsync<{ bytes: Uint8Array; pages: number } | null>(
    ready
      ? (signal) =>
          pdfOps.call<{ bytes: Uint8Array; pages: number }>("layout", { files, opts: debouncedSpec }, { signal })
      : null,
    [files, debouncedSpec, ready],
  );

  const result = job.status === "done" ? job.value : null;

  useEffect(() => {
    if (!result) {
      setPreviews([]);
      return;
    }
    let cancelled = false;
    const urls: string[] = [];
    (async () => {
      const doc = await openPdf(pdfBlob(result.bytes));
      for (let i = 1; i <= Math.min(doc.numPages, 6) && !cancelled; i++) {
        const canvas = await renderPage(await doc.getPage(i), { width: 360 });
        const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
        if (blob) urls.push(URL.createObjectURL(blob));
      }
      await doc.loadingTask.destroy();
      if (!cancelled) setPreviews([...urls]);
    })().catch(() => {});
    return () => {
      cancelled = true;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [result]);

  const detectWhiteMargins = async () => {
    if (!files[0]) return;
    setDetecting(true);
    try {
      const doc = await openPdf(files[0]);
      const page = await doc.getPage(1);
      const vp = page.getViewport({ scale: 1 });
      const canvas = await renderPage(page, { width: 600 });
      const data = canvas.getContext("2d")?.getImageData(0, 0, canvas.width, canvas.height).data;
      await doc.loadingTask.destroy();
      if (!data) return;
      const found = contentMargins(data, canvas.width, canvas.height);
      if (!found) return;
      const toMm = (frac: number, pts: number) => Math.max(0, Math.floor(((frac * pts) / PT_PER_MM - 2) * 2) / 2);
      setBoxMargins({
        top: toMm(found.top, vp.height),
        bottom: toMm(found.bottom, vp.height),
        left: toMm(found.left, vp.width),
        right: toMm(found.right, vp.width),
      });
    } finally {
      setDetecting(false);
    }
  };

  const errObj = job.status === "error" ? (job.error as { code?: string; message?: string } | null) : null;
  const activeError: ErrorInfo | null =
    localError ??
    (job.status === "error"
      ? errObj?.code === "encrypted"
        ? pdfErrorInfo(errObj)
        : {
            title: "This layout couldn't be created.",
            reason: errObj?.message || "The PDF couldn't be processed.",
            action: "Check the page range and margins, or try another PDF.",
          }
      : null);

  useToolStatus(
    job.status === "loading"
      ? { text: "Building preview…", tone: "busy" }
      : result
        ? `${result.pages} page${result.pages === 1 ? "" : "s"} · ${formatBytes(result.bytes.length)}`
        : ready
          ? "Ready"
          : mode === "alternate"
            ? "Add the front and back PDFs"
            : "Open a PDF",
  );

  if (!ready) {
    return (
      <ToolPage>
        <FileDropZone
          onFiles={(incoming) => {
            setLocalError(null);
            const pdfs = incoming.filter((f) => /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name));
            if (!pdfs.length) {
              setLocalError({
                title: "That isn't a PDF.",
                reason: "Only PDF files can be laid out here.",
                action: "Choose a .pdf file.",
              });
              return;
            }
            setFiles((prev) => (mode === "alternate" ? [...prev, ...pdfs].slice(0, 2) : [pdfs[0]]));
          }}
          accept=".pdf,application/pdf"
          multiple={mode === "alternate"}
          title={
            mode === "alternate"
              ? files.length
                ? "Now drop the back pages PDF"
                : "Drop the front and back PDFs"
              : "Drop a PDF"
          }
          hint={
            mode === "alternate"
              ? files.length
                ? `Fronts: ${files[0].name}. The second PDF is usually scanned last-page-first, so it's reversed by default.`
                : "For one-sided scanners: scan all fronts, then all backs. Pages are merged as front 1, back 1, front 2…"
              : "Pages are processed in this browser; nothing is uploaded."
          }
          icon={mode === "alternate" ? ArrowLeftRight : LayoutGrid}
        />
        {activeError && <ErrorNotice error={activeError} />}
      </ToolPage>
    );
  }

  const pagesField = (
    <Field label="Pages" hint="all, 1-4, odd, 2-">
      {(id) => <Input id={id} value={pages} onChange={(e) => setPages(e.target.value)} className="font-mono" />}
    </Field>
  );

  const paperField = (allowSource: boolean) => (
    <Field label="Paper">
      {(id) => (
        <Select id={id} value={paper} onChange={(e) => setPaper(e.target.value as PaperKey | "source")}>
          {allowSource && <option value="source">Same as pages</option>}
          {PAPER_KEYS.map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );

  const orientField = (
    <Field label="Orientation">
      <SegmentedControl
        label="Orientation"
        size="xs"
        value={orientation}
        onChange={setOrientation}
        options={[
          { value: "auto", label: "Auto" },
          { value: "portrait", label: "Portrait" },
          { value: "landscape", label: "Landscape" },
        ]}
      />
    </Field>
  );

  return (
    <ToolPage wide>
      <ToolActions>
        <Button
          variant="ghost"
          icon={X}
          aria-label="Close"
          onClick={() => {
            setFiles([]);
            setPreviews([]);
          }}
        >
          <span className="max-md:hidden">Close</span>
        </Button>
        <Button
          variant="primary"
          icon={Download}
          disabled={!result}
          loading={job.status === "loading"}
          onClick={() => result && downloadBlob(pdfBlob(result.bytes), `${baseName(files[0].name)}-${OUT_SUFFIX[mode]}.pdf`)}
        >
          Download PDF
        </Button>
      </ToolActions>
      {activeError && <ErrorNotice error={activeError} onDismiss={localError ? () => setLocalError(null) : undefined} />}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <section className="card flex flex-col gap-4 p-4" aria-label="Layout options">
          <p className="text-sm">
            <b>{files[0].name}</b>
            {files[1] && (
              <>
                {" + "}
                <b>{files[1].name}</b>
              </>
            )}
          </p>
          {mode === "nup" && (
            <>
              <Field label="Pages per sheet">
                <SegmentedControl
                  label="Pages per sheet"
                  value={grid}
                  onChange={setGrid}
                  options={Object.keys(NUP_GRIDS).map((k) => ({ value: k, label: k }))}
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                {paperField(true)}
                {orientField}
                <Field label="Margin (mm)">
                  {(id) => <NumberInput id={id} value={marginMm} min={0} max={50} step={0.5} onChange={setMarginMm} />}
                </Field>
                <Field label="Gap (mm)">
                  {(id) => <NumberInput id={id} value={gapMm} min={0} max={50} step={0.5} onChange={setGapMm} />}
                </Field>
                <Field label="Order">
                  <SegmentedControl
                    label="Order"
                    size="xs"
                    value={order}
                    onChange={setOrder}
                    options={[
                      { value: "rows", label: "Across ⟶" },
                      { value: "cols", label: "Down ↓" },
                    ]}
                  />
                </Field>
                {pagesField}
              </div>
              <Checkbox label="Draw a thin border around each page" checked={border} onChange={setBorder} />
            </>
          )}
          {mode === "booklet" && (
            <>
              <div className="grid grid-cols-2 gap-3">
                {paperField(true)}
                <Field label="Margin (mm)">
                  {(id) => <NumberInput id={id} value={marginMm} min={0} max={50} step={0.5} onChange={setMarginMm} />}
                </Field>
                <Field label="Gutter (mm)">
                  {(id) => <NumberInput id={id} value={gapMm} min={0} max={50} step={0.5} onChange={setGapMm} />}
                </Field>
              </div>
              <Notice>
                Print double-sided, flipping on the <b>short edge</b>, then fold the stack in half. Blank pages are added so the count is a multiple of four.
              </Notice>
            </>
          )}
          {mode === "crop" && (
            <>
              <MarginsInputs value={boxMargins} onChange={setBoxMargins} />
              <div className="flex flex-wrap items-end gap-3">
                <Button icon={ScanLine} loading={detecting} onClick={() => void detectWhiteMargins()}>
                  Detect white margins
                </Button>
                <div className="min-w-[160px] flex-1">{pagesField}</div>
              </div>
              <p className="text-xs text-secondary">
                Cropping changes the visible area (the crop box). Content outside it is hidden, not deleted, use Redact PDF to remove sensitive content.
              </p>
            </>
          )}
          {mode === "resize" && (
            <>
              <div className="grid grid-cols-2 gap-3">
                {paperField(false)}
                {orientField}
                <Field label="Margin (mm)">
                  {(id) => <NumberInput id={id} value={marginMm} min={0} max={50} step={0.5} onChange={setMarginMm} />}
                </Field>
                {pagesField}
              </div>
              <p className="text-xs text-secondary">
                Each page is scaled to fit the new paper size and centered. Links and form fields move with the content.
              </p>
            </>
          )}
          {mode === "margins" && (
            <>
              <MarginsInputs value={boxMargins} onChange={setBoxMargins} />
              <SegmentedControl
                label="Page size"
                value={keepSize ? "keep" : "grow"}
                onChange={(v) => setKeepSize(v === "keep")}
                options={[
                  { value: "grow", label: "Enlarge pages" },
                  { value: "keep", label: "Keep size, shrink content" },
                ]}
              />
              {pagesField}
            </>
          )}
          {mode === "alternate" && (
            <>
              <Checkbox
                label="Reverse the back pages (scanned last page first)"
                checked={reverseSecond}
                onChange={setReverseSecond}
              />
              <Button icon={ArrowLeftRight} onClick={() => setFiles([files[1], files[0]])}>
                Swap fronts and backs
              </Button>
            </>
          )}
          {(mode === "nup" || mode === "booklet") && (
            <p className="text-xs text-secondary">
              Pages are placed as artwork on new sheets, so links and form fields aren't carried over.
            </p>
          )}
        </section>
        <section className="card flex min-h-[320px] flex-col gap-3 p-4" aria-label="Preview">
          <div className="flex items-center justify-between">
            <span className="label">Preview</span>
            {result && <span className="font-mono text-xs">{result.pages} pages</span>}
          </div>
          {previews.length ? (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {previews.map((src, idx) => (
                <li key={src} className="flex flex-col items-center gap-1">
                  <img
                    src={src}
                    alt={`Result page ${idx + 1}`}
                    className="max-h-64 w-auto border border-border bg-white shadow-[var(--sh-sm)]"
                  />
                  <span className="font-mono text-2xs">{idx + 1}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="m-auto text-sm text-secondary">{job.status === "error" ? "No preview" : "Rendering…"}</p>
          )}
          {result && result.pages > 6 && (
            <p className="text-xs text-secondary">Showing the first 6 of {result.pages} pages.</p>
          )}
        </section>
      </div>
    </ToolPage>
  );
}
