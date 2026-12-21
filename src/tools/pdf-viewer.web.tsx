"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { BookOpen, Camera, ChevronDown, ChevronUp, Maximize2, Minus, Plus, Search, X } from "lucide-react";
import { Button, IconButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ErrorNotice } from "@/components/tool/kit/display";
import { FileDropZone } from "@/components/tool/kit/files";
import { useHotkey } from "@/components/tool/kit/hooks";
import { Input } from "@/components/tool/kit/inputs";
import { toast } from "@/components/tool/kit/toast";
import { cn } from "@/lib/utils";
import { Button as ShadcnButton } from "@/components/ui/button";
import { useSinglePdf } from "@/components/tool/pdf-kit";
import { copyImageBlob, presetFlag } from "@/lib/design/helpers";
import { baseName } from "@/lib/files";
import { downloadBlob } from "@/lib/files/helpers";
import { renderPage } from "@/lib/pdf/render";

interface CaptureRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface SearchHit {
  page: number;
  count: number;
  snippet: string;
}

function PdfPageTile({
  doc,
  index,
  size,
  zoom,
  capture,
  onCapture,
  onVisible,
}: {
  doc: PDFDocumentProxy;
  index: number;
  size: { w: number; h: number };
  zoom: number;
  capture: boolean;
  onCapture: (pageIndex: number, rect: CaptureRect) => void;
  onVisible: (pageIndex: number) => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [imgUrl, setImgUrl] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const [rect, setRect] = useState<CaptureRect | null>(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          setVisible(entry.isIntersecting);
          if (entry.intersectionRatio > 0.5) onVisible(index);
        });
      },
      { rootMargin: "600px 0px", threshold: [0, 0.5] },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [index, onVisible]);

  const bucketZoom = Math.round(4 * zoom) / 4;
  useEffect(() => {
    if (!visible) return;
    let alive = true;
    let created: string | null = null;
    (async () => {
      const page = await doc.getPage(index + 1);
      const canvas = await renderPage(page, { scale: bucketZoom * Math.min(2, window.devicePixelRatio || 1) });
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      page.cleanup();
      if (alive && blob) {
        created = URL.createObjectURL(blob);
        setImgUrl(created);
      }
    })().catch(() => {});
    return () => {
      alive = false;
      if (created) setTimeout(() => URL.revokeObjectURL(created!), 1000);
    };
  }, [visible, doc, index, bucketZoom]);

  const toRel = (e: React.PointerEvent<HTMLDivElement>) => {
    const bounds = hostRef.current!.getBoundingClientRect();
    return { x: (e.clientX - bounds.left) / bounds.width, y: (e.clientY - bounds.top) / bounds.height };
  };

  return (
    <div
      ref={hostRef}
      data-page={index + 1}
      className={cn(
        "relative mx-auto bg-white shadow-[4px_4px_0_var(--ink)] ring-2 ring-[var(--ink)]",
        capture && "cursor-crosshair touch-none",
      )}
      style={{ width: size.w * zoom, height: size.h * zoom }}
      onPointerDown={(e) => {
        if (!capture) return;
        (e.target as HTMLElement).setPointerCapture(e.pointerId);
        startRef.current = toRel(e);
        setRect(null);
      }}
      onPointerMove={(e) => {
        if (!startRef.current) return;
        const curr = toRel(e);
        const start = startRef.current;
        setRect({
          x: Math.min(start.x, curr.x),
          y: Math.min(start.y, curr.y),
          w: Math.abs(curr.x - start.x),
          h: Math.abs(curr.y - start.y),
        });
      }}
      onPointerUp={() => {
        startRef.current = null;
        if (rect && rect.w > 0.01 && rect.h > 0.01) onCapture(index, rect);
        setRect(null);
      }}
    >
      {imgUrl && <img src={imgUrl} alt={`Page ${index + 1}`} className="size-full select-none" draggable={false} />}
      {rect && (
        <div
          className="absolute border-2 border-dashed border-[var(--cat)] bg-[var(--cat-soft)]"
          style={{
            left: `${100 * rect.x}%`,
            top: `${100 * rect.y}%`,
            width: `${100 * rect.w}%`,
            height: `${100 * rect.h}%`,
          }}
        />
      )}
      <span className="absolute -bottom-6 left-0 font-mono text-[11px] text-secondary">{index + 1}</span>
    </div>
  );
}

export default function PdfViewerTool({
  initial,
  preset,
}: {
  initial?: { files?: File[] };
  preset?: Record<string, unknown>;
}) {
  const pdf = useSinglePdf(initial);
  const [sizes, setSizes] = useState<Array<{ w: number; h: number }>>([]);
  const [zoom, setZoom] = useState(1);
  const [currentPage, setCurrentPage] = useState(1);
  const [capture, setCapture] = useState(presetFlag(preset, "capture"));
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [textCache, setTextCache] = useState<string[] | null>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const doc = pdf.doc;
    if (!doc) return;
    let alive = true;
    (async () => {
      const dims: Array<{ w: number; h: number }> = [];
      for (let i = 1; i <= doc.numPages; i++) {
        const vp = (await doc.getPage(i)).getViewport({ scale: 1 });
        dims.push({ w: vp.width, h: vp.height });
      }
      if (!alive) return;
      setSizes(dims);
      const box = scrollerRef.current;
      if (box && dims[0]) {
        setZoom(Math.min(1.25, Math.max(0.4, (box.clientWidth - 64) / Math.max(...dims.map((d) => d.w)))));
      }
    })();
    return () => {
      alive = false;
    };
  }, [pdf.doc]);

  const jumpToPage = (p: number) => {
    scrollerRef.current
      ?.querySelector(`[data-page="${Math.max(1, Math.min(sizes.length, p))}"]`)
      ?.scrollIntoView({ block: "start", behavior: "smooth" });
  };

  const runSearch = useCallback(async () => {
    const doc = pdf.doc;
    if (!doc || !query.trim()) {
      setHits(null);
      return;
    }
    let pages = textCache;
    if (!pages) {
      pages = [];
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i);
        const tc = await page.getTextContent();
        pages.push(tc.items.map((item) => ("str" in item ? item.str : "")).join(" "));
      }
      setTextCache(pages);
    }
    const needle = query.trim().toLowerCase();
    setHits(
      pages
        .map((pageText, idx) => {
          const lower = pageText.toLowerCase();
          let count = 0;
          let pos = lower.indexOf(needle);
          const firstPos = pos;
          while (pos >= 0) {
            count++;
            pos = lower.indexOf(needle, pos + needle.length);
          }
          return {
            page: idx + 1,
            count,
            snippet: firstPos >= 0 ? pageText.slice(Math.max(0, firstPos - 40), firstPos + needle.length + 60) : "",
          };
        })
        .filter((h) => h.count > 0),
    );
  }, [pdf.doc, query, textCache]);

  const handleCapture = async (pageIdx: number, rect: CaptureRect) => {
    if (!pdf.doc || !pdf.file) return;
    const page = await pdf.doc.getPage(pageIdx + 1);
    const full = await renderPage(page, { scale: 3 });
    const out = document.createElement("canvas");
    out.width = Math.round(rect.w * full.width);
    out.height = Math.round(rect.h * full.height);
    out.getContext("2d")?.drawImage(
      full,
      rect.x * full.width,
      rect.y * full.height,
      out.width,
      out.height,
      0,
      0,
      out.width,
      out.height,
    );
    const blob = await new Promise<Blob | null>((r) => out.toBlob(r, "image/png"));
    if (!blob) return;
    const copied = await copyImageBlob(blob).catch(() => false);
    downloadBlob(blob, `${baseName(pdf.file.name)}-p${pageIdx + 1}-capture.png`);
    toast(copied ? "Capture copied and downloaded" : "Capture downloaded");
  };

  useHotkey("mod+plus", () => setZoom((z) => Math.min(4, 1.2 * z)), { enabled: !!pdf.doc });
  useHotkey("mod+minus", () => setZoom((z) => Math.max(0.25, z / 1.2)), { enabled: !!pdf.doc });
  useHotkey("mod+f", () => document.getElementById("pdf-search")?.focus(), { enabled: !!pdf.doc });

  useToolStatus(
    pdf.doc
      ? `Page ${currentPage} of ${pdf.pageCount} · ${Math.round(100 * zoom)}%${capture ? " · drag on a page to capture" : ""}`
      : "Open a PDF",
  );

  const onVisible = useMemo(() => (idx: number) => setCurrentPage(idx + 1), []);

  if (!(pdf.doc && pdf.file)) {
    return (
      <div className="p-4 md:p-8">
        <FileDropZone
          onFiles={(files) => files[0] && pdf.open(files[0])}
          accept=".pdf,application/pdf"
          title="Drop a PDF to read"
          hint="Renders on this device with pdf.js. Nothing is uploaded."
          icon={BookOpen}
        />
        {pdf.error && <ErrorNotice error={pdf.error} className="mt-4" />}
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <ToolActions>
        <Button
          size="sm"
          variant={capture ? "primary" : "ghost"}
          icon={Camera}
          onClick={() => setCapture((v) => !v)}
          aria-pressed={capture}
        >
          Capture
        </Button>
        <Button size="sm" variant="ghost" icon={X} onClick={pdf.close} className="max-sm:hidden">
          Close
        </Button>
      </ToolActions>
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border bg-[var(--surface)] px-3 py-2">
        <IconButton icon={Minus} label="Zoom out" onClick={() => setZoom((z) => Math.max(0.25, z / 1.2))} />
        <span className="w-14 text-center font-mono text-sm font-bold">{Math.round(100 * zoom)}%</span>
        <IconButton icon={Plus} label="Zoom in" onClick={() => setZoom((z) => Math.min(4, 1.2 * z))} />
        <IconButton
          icon={Maximize2}
          label="Fit width"
          onClick={() => {
            const box = scrollerRef.current;
            if (box && sizes.length) {
              setZoom(Math.min(3, (box.clientWidth - 64) / Math.max(...sizes.map((d) => d.w))));
            }
          }}
        />
        <span className="mx-1 h-5 w-0.5 bg-[var(--line-soft)]" />
        <IconButton icon={ChevronUp} label="Previous page" onClick={() => jumpToPage(currentPage - 1)} />
        <Input
          aria-label="Page number"
          value={String(currentPage)}
          onChange={(e) => jumpToPage(Number(e.target.value) || 1)}
          className="h-8 w-14 text-center font-mono"
        />
        <span className="text-sm text-secondary">/ {pdf.pageCount}</span>
        <IconButton icon={ChevronDown} label="Next page" onClick={() => jumpToPage(currentPage + 1)} />
        <form
          className="ml-auto flex items-center gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            void runSearch();
          }}
        >
          <Search className="size-4 text-secondary" aria-hidden="true" />
          <Input
            id="pdf-search"
            aria-label="Search in document"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search text"
            className="h-8 w-44"
          />
          <Button size="sm" type="submit">
            Find
          </Button>
        </form>
      </div>
      <div className="flex min-h-0 flex-1">
        <div ref={scrollerRef} className="min-w-0 flex-1 overflow-auto bg-[var(--surface-2)] px-8 py-8">
          <div className="flex flex-col gap-10">
            {sizes.map((size, idx) => (
              <PdfPageTile
                key={idx}
                doc={pdf.doc!}
                index={idx}
                size={size}
                zoom={zoom}
                capture={capture}
                onCapture={handleCapture}
                onVisible={onVisible}
              />
            ))}
          </div>
        </div>
        {hits && (
          <aside className="w-72 shrink-0 overflow-y-auto border-l border-border bg-[var(--surface)] p-3 max-md:hidden">
            <div className="mb-2 flex items-center">
              <span className="label">{hits.reduce((acc, h) => acc + h.count, 0)} matches</span>
              <IconButton icon={X} label="Close results" size="xs" className="ml-auto" onClick={() => setHits(null)} />
            </div>
            {hits.length === 0 && (
              <p className="text-sm text-secondary">No matches. Scanned PDFs have no text layer to search.</p>
            )}
            <ul className="flex flex-col gap-1.5">
              {hits.map((hit) => (
                <li key={hit.page}>
                  <ShadcnButton
                    type="button"
                    variant="ghost"
                    onClick={() => jumpToPage(hit.page)}
                    className="h-auto w-full flex-col items-start gap-0.5 p-2 text-left text-xs font-normal whitespace-normal"
                  >
                    <b>
                      Page {hit.page} · {hit.count}×
                    </b>
                    <span className="block text-secondary">…{hit.snippet}…</span>
                  </ShadcnButton>
                </li>
              ))}
            </ul>
          </aside>
        )}
      </div>
    </div>
  );
}
