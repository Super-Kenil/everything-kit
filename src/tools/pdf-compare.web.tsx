"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { ChevronLeft, ChevronRight, FileDiff, X } from "lucide-react";
import { Button, IconButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ErrorNotice, type ErrorInfo } from "@/components/tool/kit/display";
import { FileDropZone } from "@/components/tool/kit/files";
import { useHotkey } from "@/components/tool/kit/hooks";
import { ToolLayout } from "@/components/tool/kit/layout";
import { PanelSection } from "@/components/tool/kit/panel";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Slider } from "@/components/tool/kit/slider";
import { cn } from "@/lib/utils";
import { Listbox, ListboxItem } from "@/components/ui/listbox";
import { pdfErrorInfo } from "@/lib/pdf/ops";
import { openPdf, renderPage } from "@/lib/pdf/render";

function pixelDiff(a: Uint8ClampedArray, b: Uint8ClampedArray, threshold = 32) {
  const len = Math.min(a.length, b.length);
  const out = new Uint8ClampedArray(len);
  let changed = 0;
  for (let i = 0; i < len; i += 4) {
    if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > threshold) {
      changed++;
      out[i] = 235;
      out[i + 1] = 40;
      out[i + 2] = 40;
      out[i + 3] = 255;
    } else {
      const luma = 255 - (255 - (0.299 * a[i] + 0.587 * a[i + 1] + 0.114 * a[i + 2])) * 0.25;
      out[i] = out[i + 1] = out[i + 2] = luma;
      out[i + 3] = 255;
    }
  }
  return { ratio: changed / (len / 4 || 1), changed, map: out };
}

async function renderPageData(doc: PDFDocumentProxy, pageIndex: number, width: number): Promise<ImageData | null> {
  if (pageIndex >= doc.numPages) return null;
  const canvas = await renderPage(await doc.getPage(pageIndex + 1), { width, background: "#ffffff" });
  return canvas.getContext("2d")?.getImageData(0, 0, canvas.width, canvas.height) ?? null;
}

function alignSizes(a: ImageData | null, b: ImageData | null): [ImageData, ImageData] {
  const w = Math.max(a?.width ?? 0, b?.width ?? 0, 1);
  const h = Math.max(a?.height ?? 0, b?.height ?? 0, 1);
  const pad = (img: ImageData | null) => {
    const ctx = new OffscreenCanvas(w, h).getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
    if (img) ctx.putImageData(img, 0, 0);
    return ctx.getImageData(0, 0, w, h);
  };
  return [pad(a), pad(b)];
}

function DiffCanvas({
  img,
  className,
  style,
  label,
}: {
  img: ImageData | null;
  className?: string;
  style?: React.CSSProperties;
  label: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c || !img) return;
    c.width = img.width;
    c.height = img.height;
    c.getContext("2d")?.putImageData(img, 0, 0);
  }, [img]);
  return (
    <canvas
      ref={ref}
      aria-label={label}
      className={cn("block w-full border border-border bg-white shadow-xs", className)}
      style={style}
    />
  );
}

export default function PdfCompareTool({ initial }: { initial?: { files?: File[] } }) {
  const [files, setFiles] = useState<[File | null, File | null]>([
    initial?.files?.[0] ?? null,
    initial?.files?.[1] ?? null,
  ]);
  const [docs, setDocs] = useState<[PDFDocumentProxy | null, PDFDocumentProxy | null]>([null, null]);
  const [error, setError] = useState<ErrorInfo | null>(null);
  const [pageIdx, setPageIdx] = useState(0);
  const [view, setView] = useState<"side" | "overlay" | "blink" | "diff">("side");
  const [opacity, setOpacity] = useState(50);
  const [pairData, setPairData] = useState<[ImageData, ImageData] | null>(null);
  const [diffImg, setDiffImg] = useState<ImageData | null>(null);
  const [ratios, setRatios] = useState<Array<number | null>>([]);
  const [blinkOn, setBlinkOn] = useState(false);

  useEffect(() => {
    let alive = true;
    Promise.all(files.map((f) => (f ? openPdf(f) : Promise.resolve(null)))).then(
      (opened) => {
        if (!alive) return;
        setDocs(opened as [PDFDocumentProxy | null, PDFDocumentProxy | null]);
        setPageIdx(0);
        setRatios([]);
      },
      (err) => {
        if (alive) setError(pdfErrorInfo(err));
      },
    );
    return () => {
      alive = false;
    };
  }, [files]);

  const maxPages = Math.max(docs[0]?.numPages ?? 0, docs[1]?.numPages ?? 0);

  useEffect(() => {
    if (!docs[0] || !docs[1]) return;
    let alive = true;
    (async () => {
      const [a, b] = alignSizes(await renderPageData(docs[0]!, pageIdx, 900), await renderPageData(docs[1]!, pageIdx, 900));
      if (!alive) return;
      setPairData([a, b]);
      setDiffImg(new ImageData(pixelDiff(a.data, b.data).map, a.width, a.height));
    })();
    return () => {
      alive = false;
    };
  }, [docs, pageIdx]);

  useEffect(() => {
    if (!docs[0] || !docs[1]) return;
    let alive = true;
    (async () => {
      const next: Array<number | null> = Array(maxPages).fill(null);
      for (let i = 0; i < maxPages && alive; i++) {
        const [a, b] = alignSizes(await renderPageData(docs[0]!, i, 240), await renderPageData(docs[1]!, i, 240));
        next[i] = i >= docs[0]!.numPages || i >= docs[1]!.numPages ? 1 : pixelDiff(a.data, b.data).ratio;
        if (alive) setRatios([...next]);
      }
    })();
    return () => {
      alive = false;
    };
  }, [docs, maxPages]);

  useEffect(() => {
    if (view !== "blink") return;
    const id = setInterval(() => setBlinkOn((v) => !v), 700);
    return () => clearInterval(id);
  }, [view]);

  useHotkey("arrowright", () => setPageIdx((p) => Math.min(maxPages - 1, p + 1)), { enabled: maxPages > 0 });
  useHotkey("arrowleft", () => setPageIdx((p) => Math.max(0, p - 1)), { enabled: maxPages > 0 });

  const changedCount = ratios.filter((r) => r !== null && r > 0.001).length;

  useToolStatus(
    docs[0] && docs[1]
      ? `Page ${pageIdx + 1} of ${maxPages} · ${
          ratios[pageIdx] !== undefined && ratios[pageIdx] !== null
            ? `${(100 * ratios[pageIdx]!).toFixed(2)}% of pixels differ`
            : "comparing…"
        } · ${changedCount} page(s) with visual changes`
      : "Choose an original and a changed PDF",
  );

  if (!files[0] || !files[1]) {
    return (
      <div className="grid h-full gap-4 overflow-auto p-6 md:grid-cols-2">
        {[0, 1].map((slot) => (
          <div key={slot} className="flex flex-col gap-2">
            <span className="label">{slot === 0 ? "Original" : "Changed"}</span>
            {files[slot] ? (
              <p className="card flex items-center gap-2 p-4 font-bold">
                {files[slot]!.name}
                <IconButton
                  icon={X}
                  size="sm"
                  label="Remove"
                  className="ml-auto"
                  onClick={() => setFiles(slot === 0 ? [null, files[1]] : [files[0], null])}
                />
              </p>
            ) : (
              <FileDropZone
                onFiles={(incoming) =>
                  setFiles(
                    incoming.length > 1
                      ? [incoming[0], incoming[1]]
                      : slot === 0
                        ? [incoming[0], files[1]]
                        : [files[0], incoming[0]],
                  )
                }
                multiple={slot === 0}
                accept=".pdf,application/pdf"
                title={slot === 0 ? "Drop the original PDF" : "Drop the changed PDF"}
                hint={slot === 0 ? "Or drop both files at once." : "Pages are compared visually, pixel by pixel."}
                icon={FileDiff}
              />
            )}
          </div>
        ))}
        {error && <ErrorNotice error={error} />}
      </div>
    );
  }

  const panel = (
    <>
      <PanelSection title="View">
        <SegmentedControl
          label="View"
          size="xs"
          value={view}
          onChange={setView}
          options={[
            { value: "side", label: "Side" },
            { value: "overlay", label: "Overlay" },
            { value: "blink", label: "Blink" },
            { value: "diff", label: "Diff" },
          ]}
        />
        {view === "overlay" && (
          <Slider
            label="Changed PDF opacity"
            min={0}
            max={100}
            value={opacity}
            onChange={setOpacity}
            format={(v) => `${v}%`}
          />
        )}
      </PanelSection>
      <PanelSection title={`Pages · ${changedCount} changed`}>
        <Listbox
          aria-label="Pages"
          className="flex max-h-[50vh] flex-col gap-1 overflow-auto border-0 bg-transparent p-0"
          value={String(pageIdx)}
          onValueChange={(next) => {
            if (next !== null) setPageIdx(Number(next));
          }}
        >
          {Array.from({ length: maxPages }, (_, idx) => {
            const ratio = ratios[idx];
            return (
              <ListboxItem
                key={idx}
                value={String(idx)}
                hideIndicator
                className={cn(
                  "flex w-full items-center gap-2 rounded-md border px-2.5 py-1.5 text-left text-sm",
                  idx === pageIdx
                    ? "border-primary bg-primary text-primary-foreground data-[selected]:bg-primary data-[selected]:text-primary-foreground data-[highlighted]:bg-primary/90"
                    : "border-transparent hover:border-border",
                )}
              >
                <span
                  className={cn(
                    "size-3 shrink-0 rounded-full border border-current",
                    ratio == null ? "" : ratio > 0.001 ? "bg-destructive" : "bg-emerald-500",
                  )}
                  aria-hidden="true"
                />
                <span>Page {idx + 1}</span>
                <span className="ml-auto font-mono text-[11px] opacity-80">
                  {ratio == null ? "…" : ratio > 0.001 ? `${(100 * ratio).toFixed(1)}%` : "same"}
                </span>
              </ListboxItem>
            );
          })}
        </Listbox>
        <p className="text-2xs text-secondary">
          Visual comparison only: it shows where pages look different, not a text-level diff.
        </p>
      </PanelSection>
    </>
  );

  return (
    <ToolLayout panel={panel} panelTitle="Compare">
      <ToolActions>
        <IconButton icon={ChevronLeft} label="Previous page" disabled={pageIdx === 0} onClick={() => setPageIdx(pageIdx - 1)} />
        <span className="font-mono text-xs">
          {pageIdx + 1} / {maxPages}
        </span>
        <IconButton
          icon={ChevronRight}
          label="Next page"
          disabled={pageIdx >= maxPages - 1}
          onClick={() => setPageIdx(pageIdx + 1)}
        />
        <Button variant="ghost" icon={X} onClick={() => setFiles([null, null])}>
          New comparison
        </Button>
      </ToolActions>
      <div className="h-full overflow-auto p-4">
        {pairData ? (
          view === "side" ? (
            <div className="grid grid-cols-2 gap-3">
              {[0, 1].map((idx) => (
                <figure key={idx} className="flex flex-col gap-1">
                  <figcaption className="label truncate">
                    {idx === 0 ? "Original" : "Changed"} · {files[idx]!.name}
                  </figcaption>
                  <DiffCanvas
                    img={pageIdx < (docs[idx]?.numPages ?? 0) ? pairData[idx] : null}
                    label={`${idx === 0 ? "Original" : "Changed"} page ${pageIdx + 1}`}
                  />
                  {pageIdx >= (docs[idx]?.numPages ?? 0) && (
                    <p className="card p-4 text-sm font-bold">This document has no page {pageIdx + 1}.</p>
                  )}
                </figure>
              ))}
            </div>
          ) : view === "diff" ? (
            <figure className="mx-auto max-w-[900px]">
              <figcaption className="label mb-1">Red = pixels that differ</figcaption>
              <DiffCanvas img={diffImg} label={`Difference map for page ${pageIdx + 1}`} />
            </figure>
          ) : (
            <div className="relative mx-auto max-w-[900px]">
              <DiffCanvas img={pairData[0]} label={`Original page ${pageIdx + 1}`} />
              <DiffCanvas
                img={pairData[1]}
                label={`Changed page ${pageIdx + 1}`}
                className="absolute inset-0"
                style={{ opacity: view === "overlay" ? opacity / 100 : +blinkOn }}
              />
              {view === "blink" && (
                <span className="absolute top-2 left-2 rounded-sm border border-border bg-background/90 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-foreground shadow-xs">
                  {blinkOn ? "CHANGED" : "ORIGINAL"}
                </span>
              )}
            </div>
          )
        ) : (
          <p className="card p-6 font-bold">Rendering…</p>
        )}
      </div>
    </ToolLayout>
  );
}
