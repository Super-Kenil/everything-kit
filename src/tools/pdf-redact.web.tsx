"use client";

import { useEffect, useRef, useState } from "react";
import { PDFDocument } from "@cantoo/pdf-lib";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { ChevronLeft, ChevronRight, Download, EyeOff, Search, Trash2, X } from "lucide-react";
import { Button, IconButton } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { Notice } from "@/components/tool/kit/display";
import { FileDropZone } from "@/components/tool/kit/files";
import { Input } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { PanelSection } from "@/components/tool/kit/panel";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { baseName, download } from "@/lib/files";
import { openPdf, pdfBlob, renderPage } from "@/lib/pdf";

type Box = { x: number; y: number; w: number; h: number };

async function findText(doc: PDFDocumentProxy, query: string): Promise<Map<number, Box[]>> {
  const found = new Map<number, Box[]>();
  const needle = query.trim().toLowerCase();
  if (!needle) return found;
  for (let i = 0; i < doc.numPages; i++) {
    const page = await doc.getPage(i + 1);
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    for (const item of content.items) {
      if (!("str" in item) || !item.str.toLowerCase().includes(needle)) continue;
      const [, b, , d, e, f] = item.transform;
      const fontSize = Math.hypot(b, d) || Math.abs(d) || 10;
      const [x1, y1] = viewport.convertToViewportPoint(e, f - 0.25 * fontSize);
      const [x2, y2] = viewport.convertToViewportPoint(e + (item.width || Math.abs(item.transform[0]) * item.str.length * 0.5), f + 0.95 * fontSize);
      const box = {
        x: Math.min(x1, x2) / viewport.width,
        y: Math.min(y1, y2) / viewport.height,
        w: Math.abs(x2 - x1) / viewport.width,
        h: Math.abs(y2 - y1) / viewport.height,
      };
      found.set(i, [...(found.get(i) ?? []), { x: box.x - 0.002, y: box.y - 0.002, w: box.w + 0.004, h: box.h + 0.004 }]);
    }
  }
  return found;
}

export default function PdfRedact() {
  const [file, setFile] = useState<File | null>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(0);
  const [boxes, setBoxes] = useState<Map<number, Box[]>>(new Map());
  const [preview, setPreview] = useState<string | null>(null);
  const [drawing, setDrawing] = useState<{ x0: number; y0: number; x: number; y: number } | null>(null);
  const [query, setQuery] = useState("");
  const [dpi, setDpi] = useState("200");
  const [flattenAll, setFlattenAll] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const container = useRef<HTMLDivElement>(null);

  const open = async (files: File[]) => {
    const f = files.find((x) => x.type === "application/pdf" || x.name.toLowerCase().endsWith(".pdf"));
    if (!f) return;
    setError(null);
    try {
      const next = await openPdf(await f.arrayBuffer());
      setFile(f);
      setDoc(next);
      setPage(0);
      setBoxes(new Map());
    } catch (e) {
      setError((e as Error).message || "This PDF couldn't be opened.");
    }
  };

  useEffect(() => {
    if (!doc) return;
    let alive = true;
    let url: string | null = null;
    doc.getPage(page + 1).then(async (p) => {
      const { canvas } = await renderPage(doc, page + 1, Math.min(3, 1600 / p.getViewport({ scale: 1 }).width));
      canvas.toBlob((blob) => {
        if (alive && blob) setPreview((url = URL.createObjectURL(blob)));
      }, "image/png");
    });
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [doc, page]);

  const pageBoxes = boxes.get(page) ?? [];
  const total = [...boxes.values()].reduce((n, list) => n + list.length, 0);

  useToolStatus(progress ? `Redacting page ${progress.done} of ${progress.total}…` : doc ? `${total} redaction${total === 1 ? "" : "s"} on ${[...boxes.values()].filter((b) => b.length).length} page(s) · drag on the page to add` : "Open a PDF");

  const point = (e: React.PointerEvent) => {
    const rect = container.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)), y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)) };
  };

  const exportPdf = async () => {
    if (!doc || !file) return;
    setError(null);
    try {
      const source = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true });
      const out = await PDFDocument.create();
      const scale = Number(dpi) / 72;
      for (let i = 0; i < doc.numPages; i++) {
        setProgress({ done: i + 1, total: doc.numPages });
        const list = boxes.get(i) ?? [];
        if (!list.length && !flattenAll) {
          const [copied] = await out.copyPages(source, [i]);
          out.addPage(copied);
          continue;
        }
        const pdfPage = await doc.getPage(i + 1);
        const viewport = pdfPage.getViewport({ scale: 1 });
        const { canvas } = await renderPage(doc, i + 1, scale);
        const ctx = canvas.getContext("2d")!;
        ctx.fillStyle = "#000000";
        for (const box of list) ctx.fillRect(Math.floor(box.x * canvas.width), Math.floor(box.y * canvas.height), Math.ceil(box.w * canvas.width), Math.ceil(box.h * canvas.height));
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
        if (!blob) throw new Error("Couldn't render this page.");
        const image = await out.embedJpg(await blob.arrayBuffer());
        out.addPage([viewport.width, viewport.height]).drawImage(image, { x: 0, y: 0, width: viewport.width, height: viewport.height });
        canvas.width = canvas.height = 0;
      }
      out.setTitle("");
      out.setAuthor("");
      out.setSubject("");
      out.setKeywords([]);
      out.setCreator("");
      out.setProducer("");
      const bytes = await out.save({ useObjectStreams: true });
      download(pdfBlob(bytes), `${baseName(file.name)}-redacted.pdf`);
    } catch (e) {
      setError((e as Error).message || "Could not export this PDF.");
    } finally {
      setProgress(null);
    }
  };

  if (!doc)
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6">
        <FileDropZone onFiles={(files) => void open(files)} accept=".pdf,application/pdf" title="Drop a PDF to redact" hint="Black boxes are burned into the page, the hidden text is removed, not just covered." icon={EyeOff} />
        {error && <Notice tone="error">{error}</Notice>}
      </div>
    );

  const panel = (
    <>
      <PanelSection title="Find & redact">
        <div className="flex gap-2">
          <Input
            aria-label="Text to redact"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Name, email, account no."
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.nextElementSibling?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
            }}
          />
          <Button
            variant="secondary"
            icon={Search}
            onClick={async () => {
              const hits = await findText(doc, query);
              const count = [...hits.values()].reduce((n, list) => n + list.length, 0);
              setBoxes((current) => {
                const next = new Map(current);
                for (const [i, list] of hits) next.set(i, [...(next.get(i) ?? []), ...list]);
                return next;
              });
            }}
          >
            Mark
          </Button>
        </div>
        <p className="text-2xs text-secondary">Marks the whole text run containing the match. Always review the result.</p>
      </PanelSection>
      <PanelSection title={`This page · ${pageBoxes.length}`}>
        {pageBoxes.length ? (
          <ul className="flex flex-col gap-1">
            {pageBoxes.map((box, i) => (
              <li className="flex items-center gap-2 text-xs" key={i}>
                <span className="font-mono">
                  Box {i + 1} · {Math.round(100 * box.w)}×{Math.round(100 * box.h)}%
                </span>
                <IconButton icon={Trash2} size="xs" label={`Remove box ${i + 1}`} className="ml-auto" onClick={() => setBoxes((current) => new Map(current).set(page, pageBoxes.filter((_, j) => j !== i)))} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs">Drag on the page to cover something.</p>
        )}
        {total > 0 && (
          <Button variant="ghost" icon={Trash2} onClick={() => setBoxes(new Map())}>
            Clear all pages
          </Button>
        )}
      </PanelSection>
      <PanelSection title="Export">
        <span className="text-xs font-semibold">Resolution of redacted pages</span>
        <SegmentedControl label="Resolution" size="xs" value={dpi} onChange={setDpi} options={[{ value: "150", label: "150 DPI" }, { value: "200", label: "200" }, { value: "300", label: "300" }]} />
        <Checkbox label="Flatten every page (removes all text, links and hidden data)" checked={flattenAll} onChange={setFlattenAll} />
        <p className="text-2xs text-secondary">Redacted pages become images: their text can't be selected or searched afterwards. Metadata is removed.</p>
      </PanelSection>
    </>
  );

  const live = drawing ? { x: Math.min(drawing.x0, drawing.x), y: Math.min(drawing.y0, drawing.y), w: Math.abs(drawing.x - drawing.x0), h: Math.abs(drawing.y - drawing.y0) } : null;

  return (
    <ToolLayout panel={panel} panelTitle="Redact">
      <ToolActions>
        <IconButton icon={ChevronLeft} label="Previous page" disabled={page === 0} onClick={() => setPage(page - 1)} />
        <span className="font-mono text-xs">
          {page + 1} / {doc.numPages}
        </span>
        <IconButton icon={ChevronRight} label="Next page" disabled={page >= doc.numPages - 1} onClick={() => setPage(page + 1)} />
        <Button variant="ghost" icon={X} onClick={() => (setFile(null), setDoc(null))}>
          Close
        </Button>
        <Button variant="primary" icon={Download} loading={!!progress} disabled={!total && !flattenAll} onClick={() => void exportPdf()}>
          Export redacted PDF
        </Button>
      </ToolActions>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex h-full min-h-0 justify-center overflow-auto bg-surface-2 p-6">
        <div
          ref={container}
          className="relative h-max w-full max-w-[860px] cursor-crosshair touch-none border border-border bg-white shadow-sm select-none"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture?.(e.pointerId);
            const p = point(e);
            setDrawing({ x0: p.x, y0: p.y, x: p.x, y: p.y });
          }}
          onPointerMove={(e) => drawing && setDrawing({ ...drawing, ...point(e) })}
          onPointerUp={() => {
            if (drawing) {
              const box = { x: Math.min(drawing.x0, drawing.x), y: Math.min(drawing.y0, drawing.y), w: Math.abs(drawing.x - drawing.x0), h: Math.abs(drawing.y - drawing.y0) };
              if (box.w > 0.004 && box.h > 0.004) setBoxes((current) => new Map(current).set(page, [...(current.get(page) ?? []), box]));
            }
            setDrawing(null);
          }}
          role="application"
          aria-label={`Page ${page + 1}. Drag to draw a redaction box.`}
        >
          {preview && <img src={preview} alt="" draggable={false} className="block w-full" />}
          {[...pageBoxes, ...(live ? [live] : [])].map((box, i) => (
            <div
              className={i >= pageBoxes.length ? "absolute bg-black opacity-60 outline-2 outline-cat" : "absolute bg-black"}
              style={{ left: `${100 * box.x}%`, top: `${100 * box.y}%`, width: `${100 * box.w}%`, height: `${100 * box.h}%` }}
              key={i}
            />
          ))}
        </div>
      </div>
    </ToolLayout>
  );
}
