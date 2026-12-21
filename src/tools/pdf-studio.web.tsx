"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import {
  ArrowDownToLine,
  ArrowDownUp,
  ArrowUpRight,
  ArrowUpToLine,
  ChevronLeft,
  ChevronRight,
  Circle,
  Copy,
  Download,
  Eraser,
  FilePlus2,
  FileStack,
  FileX2,
  Highlighter,
  ImagePlus,
  Loader2,
  MousePointer2,
  PencilLine,
  PenLine,
  PenTool,
  Redo2,
  RotateCcw,
  RotateCw,
  Scissors,
  Slash,
  Square,
  SquareDashed,
  Strikethrough,
  Trash2,
  Type,
  Underline,
  Undo2,
  ZoomIn,
  ZoomOut,
  type LucideIcon,
} from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Listbox, ListboxItem } from "@/components/ui/listbox";
import { Button, IconButton, RailButton } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ColorInput } from "@/components/tool/kit/color-input";
import { Divider, ErrorNotice, type ErrorInfo } from "@/components/tool/kit/display";
import { FileDropZone, useDropTarget, useFilePicker } from "@/components/tool/kit/files";
import { useHistory, useHotkey, useObjectUrl } from "@/components/tool/kit/hooks";
import { Field, Input, Textarea } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { PanelSection } from "@/components/tool/kit/panel";
import { ProgressCard } from "@/components/tool/kit/progress";
import { Slider } from "@/components/tool/kit/slider";
import { Switch } from "@/components/tool/kit/switch";
import { toast } from "@/components/tool/kit/toast";
import { cn } from "@/lib/utils";
import { SignaturePad } from "@/components/tool/pdf-kit";
import { baseName } from "@/lib/files";
import { COMMON_ERRORS, describeError, downloadBlob, formatBytes } from "@/lib/files/helpers";
import { imageEngine } from "@/lib/images/image-engine";
import type { AssemblePdfInput, SimplePdfAnnotation } from "@/lib/pdf/doc";
import { isWinAnsiSafe, pdfBlob, pdfErrorInfo, pdfOps, textToPng } from "@/lib/pdf/ops";
import { displaySize, openPdf, renderPage, ThumbnailCache } from "@/lib/pdf/render";
import { isAbortError } from "@/lib/workers/client";

export type PdfAnn = SimplePdfAnnotation & { id: string };

interface StudioSource {
  name: string;
  blob: Blob;
  doc: PDFDocumentProxy;
  sizes: Array<{ w: number; h: number; rotate: number }>;
}

interface StudioPage {
  key: string;
  src: number;
  index: number;
  rotate: number;
  blank?: { width: number; height: number };
}

interface WatermarkState {
  enabled: boolean;
  text: string;
  size: number;
  color: string;
  opacity: number;
  rotation: number;
  pages: string;
}

interface StudioState {
  pages: StudioPage[];
  annotations: Record<string, PdfAnn[]>;
  watermark: WatermarkState;
}

const DEFAULT_WATERMARK: WatermarkState = {
  enabled: false,
  text: "CONFIDENTIAL",
  size: 64,
  color: "#d03030",
  opacity: 0.18,
  rotation: -35,
  pages: "all",
};

function PageThumb({
  page,
  source,
  cache,
  width,
}: {
  page: StudioPage;
  source: StudioSource | undefined;
  cache: ThumbnailCache;
  width: number;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const key = page.blank ? "blank" : `${page.src}:${page.index}:${page.rotate}`;
  const [url, setUrl] = useState<string | undefined>(() => (page.blank ? undefined : cache.get(key)));
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (page.blank || !source || url) return;
    const el = hostRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          obs.disconnect();
          cache.load(key, source.doc, page.index, page.rotate).then(setUrl, () => setFailed(true));
        }
      },
      { rootMargin: "400px" },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [key, source, cache, page, url]);

  useEffect(() => {
    setUrl(page.blank ? undefined : cache.get(key));
  }, [key, cache, page.blank]);

  const rawSize = page.blank ? { w: page.blank.width, h: page.blank.height, rotate: 0 } : source?.sizes[page.index];
  const rot = page.blank ? 0 : ((rawSize?.rotate ?? 0) + page.rotate) % 360;
  const aspect = rawSize ? (rot === 90 || rot === 270 ? rawSize.h / rawSize.w : rawSize.w / rawSize.h) : 0.77;

  return (
    <div ref={hostRef} className="flex items-center justify-center bg-white shadow-sm" style={{ width, height: width / aspect }}>
      {url ? (
        <img src={url} alt="" className="size-full object-contain" draggable={false} />
      ) : page.blank ? null : failed ? (
        <span className="text-2xs text-danger">Couldn’t render</span>
      ) : (
        <Loader2 className="size-4 animate-spin text-black/30" />
      )}
    </div>
  );
}

function PagesGrid({
  pages,
  sources,
  cache,
  selected,
  setSelected,
  onReorder,
  onOpen,
  annotated,
  thumbWidth,
}: {
  pages: StudioPage[];
  sources: StudioSource[];
  cache: ThumbnailCache;
  selected: Set<string>;
  setSelected: (next: Set<string>) => void;
  onReorder: (movedKeys: string[], targetKey: string | null) => void;
  onOpen: (key: string) => void;
  annotated: Set<string>;
  thumbWidth: number;
}) {
  const [dragging, setDragging] = useState<string[] | null>(null);
  const [dropTarget, setDropTarget] = useState<{ key: string; side: "before" | "after" } | null>(null);

  return (
    <Listbox
      multiple
      orientation="horizontal"
      aria-label="Pages. Arrow keys move, Space selects, Enter opens the annotation editor."
      value={[...selected]}
      onValueChange={(next) => setSelected(new Set(next))}
      className="grid gap-x-4 gap-y-5 border-0 bg-transparent p-5"
      style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${thumbWidth + 8}px, 1fr))` }}
      onDragOver={(e) => e.preventDefault()}
    >
      {pages.map((page, idx) => {
        const isSel = selected.has(page.key);
        const src = page.blank ? undefined : sources[page.src];
        return (
          <div key={page.key} className="group relative flex flex-col items-center">
            <ListboxItem
              value={page.key}
              hideIndicator
              aria-label={`Page ${idx + 1}${page.blank ? ", blank" : src && sources.length > 1 ? `, from ${src.name}` : ""}${
                page.rotate ? `, rotated ${page.rotate}°` : ""
              }`}
              draggable
              onDragStart={(e) => {
                const keys = isSel ? pages.filter((p) => selected.has(p.key)).map((p) => p.key) : [page.key];
                setDragging(keys);
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", keys.join(","));
              }}
              onDragEnd={() => {
                setDragging(null);
                setDropTarget(null);
              }}
              onDragOver={(e) => {
                if (!dragging) return;
                e.preventDefault();
                const rect = e.currentTarget.getBoundingClientRect();
                setDropTarget({ key: page.key, side: e.clientX < rect.left + rect.width / 2 ? "before" : "after" });
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (!dragging || !dropTarget) return;
                const targetIdx = pages.findIndex((p) => p.key === dropTarget.key);
                onReorder(dragging, dropTarget.side === "before" ? dropTarget.key : (pages[targetIdx + 1]?.key ?? null));
                setDragging(null);
                setDropTarget(null);
              }}
              onDoubleClick={() => onOpen(page.key)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  onOpen(page.key);
                }
              }}
              className={cn(
                "relative flex w-full cursor-pointer flex-col items-center gap-2 rounded-lg p-2 outline-none focus-visible:ring-2 focus-visible:ring-ring data-[highlighted]:bg-muted/70",
                isSel ? "bg-muted data-[selected]:bg-muted data-[selected]:text-foreground" : "hover:bg-muted/50",
                dragging?.includes(page.key) && "opacity-40",
              )}
            >
              {dropTarget?.key === page.key && (
                <span
                  className={cn(
                    "absolute inset-y-2 w-0.5 rounded-full bg-primary",
                    dropTarget.side === "before" ? "-left-2" : "-right-2",
                  )}
                  aria-hidden="true"
                />
              )}
              <div className={cn("relative rounded-sm ring-1", isSel ? "ring-2 ring-primary" : "ring-black/20")}>
                <PageThumb page={page} source={src} cache={cache} width={thumbWidth} />
                {annotated.has(page.key) && (
                  <span
                    className="absolute top-1 right-1 rounded-sm bg-primary px-1 text-[9px] font-medium text-primary-foreground"
                    title="Has annotations"
                  >
                    ✎
                  </span>
                )}
              </div>
              <div className="flex w-full items-center justify-center gap-1 text-xs">
                <span className={isSel ? "font-medium text-foreground" : "text-muted-foreground"}>{idx + 1}</span>
                {sources.length > 1 && src && (
                  <span className="max-w-[90px] truncate text-2xs text-muted">· {src.name}</span>
                )}
              </div>
            </ListboxItem>
            <ShadcnButton
              type="button"
              variant="ghost"
              size="icon-xs"
              tabIndex={-1}
              aria-label={`Annotate page ${idx + 1}`}
              onClick={(e) => {
                e.stopPropagation();
                onOpen(page.key);
              }}
              className="absolute right-2 bottom-1.5 size-6 p-0 text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-foreground"
            >
              <PencilLine className="size-3.5" aria-hidden="true" />
            </ShadcnButton>
          </div>
        );
      })}
    </Listbox>
  );
}

type AnnTool =
  | "select"
  | "text"
  | "highlight"
  | "underline"
  | "strike"
  | "ink"
  | "rect"
  | "ellipse"
  | "line"
  | "arrow"
  | "whiteout"
  | "signature"
  | "image";

const ANN_TOOLS: Array<{ tool: AnnTool; icon: LucideIcon; label: string; key?: string }> = [
  { tool: "select", icon: MousePointer2, label: "Select & move", key: "v" },
  { tool: "text", icon: Type, label: "Text", key: "t" },
  { tool: "highlight", icon: Highlighter, label: "Highlight", key: "h" },
  { tool: "underline", icon: Underline, label: "Underline", key: "u" },
  { tool: "strike", icon: Strikethrough, label: "Strikethrough", key: "s" },
  { tool: "ink", icon: PenLine, label: "Draw", key: "d" },
  { tool: "rect", icon: Square, label: "Rectangle", key: "r" },
  { tool: "ellipse", icon: Circle, label: "Ellipse", key: "o" },
  { tool: "line", icon: Slash, label: "Line", key: "l" },
  { tool: "arrow", icon: ArrowUpRight, label: "Arrow", key: "a" },
  { tool: "whiteout", icon: Eraser, label: "White-out (cover content)", key: "w" },
  { tool: "signature", icon: PenTool, label: "Signature" },
  { tool: "image", icon: ImagePlus, label: "Image" },
];

const DEFAULT_ANN_COLORS: Partial<Record<AnnTool, string>> = {
  highlight: "#ffe066",
  whiteout: "#ffffff",
  text: "#111111",
  ink: "#1a2b6d",
};

let annSeq = 0;
const nextAnnId = () => `a${Date.now().toString(36)}${(annSeq++).toString(36)}`;

function annBounds(ann: PdfAnn) {
  if ("x1" in ann) {
    return { x: Math.min(ann.x1, ann.x2), y: Math.min(ann.y1, ann.y2), w: Math.abs(ann.x2 - ann.x1), h: Math.abs(ann.y2 - ann.y1) };
  }
  if (ann.type === "ink") {
    const xs = ann.points.filter((_, i) => i % 2 === 0);
    const ys = ann.points.filter((_, i) => i % 2 === 1);
    return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  }
  if (ann.type === "text") {
    const lines = ann.text.split("\n");
    return {
      x: ann.x,
      y: ann.y,
      w: Math.max(...lines.map((l) => l.length)) * ann.size * 0.55,
      h: lines.length * ann.size * 1.2,
    };
  }
  return { x: ann.x, y: ann.y, w: ann.w, h: ann.h };
}

function SvgAnnotation({ ann, assetUrls }: { ann: PdfAnn; assetUrls: Map<string, string> }) {
  const opacityProps = { opacity: ann.opacity };
  switch (ann.type) {
    case "text":
      return (
        <text
          x={ann.x}
          y={ann.y}
          fontSize={ann.size}
          fill={ann.color}
          fontWeight={ann.bold ? 700 : 400}
          fontFamily="Helvetica, Arial, sans-serif"
          {...opacityProps}
        >
          {ann.text.split("\n").map((line, i) => (
            <tspan key={i} x={ann.x} dy={i === 0 ? 0.9 * ann.size : 1.2 * ann.size}>
              {line || " "}
            </tspan>
          ))}
        </text>
      );
    case "highlight":
      return (
        <rect
          x={ann.x}
          y={ann.y}
          width={ann.w}
          height={ann.h}
          fill={ann.color}
          opacity={0.45 * ann.opacity}
          style={{ mixBlendMode: "multiply" }}
        />
      );
    case "whiteout":
      return <rect x={ann.x} y={ann.y} width={ann.w} height={ann.h} fill={ann.color} {...opacityProps} />;
    case "underline":
      return (
        <line
          x1={ann.x}
          x2={ann.x + ann.w}
          y1={ann.y + ann.h}
          y2={ann.y + ann.h}
          stroke={ann.color}
          strokeWidth={ann.width}
          strokeLinecap="round"
          {...opacityProps}
        />
      );
    case "strike":
      return (
        <line
          x1={ann.x}
          x2={ann.x + ann.w}
          y1={ann.y + ann.h / 2}
          y2={ann.y + ann.h / 2}
          stroke={ann.color}
          strokeWidth={ann.width}
          strokeLinecap="round"
          {...opacityProps}
        />
      );
    case "rect":
      return (
        <rect
          x={ann.x}
          y={ann.y}
          width={ann.w}
          height={ann.h}
          fill="none"
          stroke={ann.color}
          strokeWidth={ann.width}
          {...opacityProps}
        />
      );
    case "ellipse":
      return (
        <ellipse
          cx={ann.x + ann.w / 2}
          cy={ann.y + ann.h / 2}
          rx={ann.w / 2}
          ry={ann.h / 2}
          fill="none"
          stroke={ann.color}
          strokeWidth={ann.width}
          {...opacityProps}
        />
      );
    case "line":
    case "arrow": {
      const angle = Math.atan2(ann.y2 - ann.y1, ann.x2 - ann.x1);
      const head = Math.max(8, 4 * ann.width);
      return (
        <g {...opacityProps}>
          <line
            x1={ann.x1}
            y1={ann.y1}
            x2={ann.x2}
            y2={ann.y2}
            stroke={ann.color}
            strokeWidth={ann.width}
            strokeLinecap="round"
          />
          {ann.type === "arrow" && (
            <polygon
              points={`${ann.x2},${ann.y2} ${ann.x2 - head * Math.cos(angle - Math.PI / 7)},${ann.y2 - head * Math.sin(angle - Math.PI / 7)} ${ann.x2 - head * Math.cos(angle + Math.PI / 7)},${ann.y2 - head * Math.sin(angle + Math.PI / 7)}`}
              fill={ann.color}
            />
          )}
        </g>
      );
    }
    case "ink": {
      let d = `M ${ann.points[0]} ${ann.points[1]}`;
      for (let i = 2; i < ann.points.length; i += 2) d += ` L ${ann.points[i]} ${ann.points[i + 1]}`;
      return (
        <path
          d={d}
          fill="none"
          stroke={ann.color}
          strokeWidth={ann.width}
          strokeLinecap="round"
          strokeLinejoin="round"
          {...opacityProps}
        />
      );
    }
    case "image": {
      const url = assetUrls.get(ann.assetId);
      return url ? <image href={url} x={ann.x} y={ann.y} width={ann.w} height={ann.h} preserveAspectRatio="none" {...opacityProps} /> : null;
    }
  }
}

function PageAnnotator({
  page,
  pageNumber,
  pageCount,
  doc,
  annotations,
  setAnnotations,
  commit,
  assets,
  addAsset,
  onPrev,
  onNext,
  onClose,
}: {
  page: StudioPage;
  pageNumber: number;
  pageCount: number;
  doc: PDFDocumentProxy | null;
  annotations: PdfAnn[];
  setAnnotations: (next: PdfAnn[], record?: boolean) => void;
  commit: () => void;
  assets: Map<string, Blob>;
  addAsset: (id: string, blob: Blob) => void;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [tool, setTool] = useState<AnnTool>("select");
  const [color, setColor] = useState("#e5383b");
  const [strokeW, setStrokeW] = useState(2);
  const [fontSize, setFontSize] = useState(16);
  const [bold, setBold] = useState(false);
  const [opacityPct, setOpacityPct] = useState(100);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pageSize, setPageSize] = useState(
    page.blank ? { w: page.blank.width, h: page.blank.height } : { w: 612, h: 792 },
  );
  const [bgBlob, setBgBlob] = useState<Blob | null>(null);
  const [boxWidth, setBoxWidth] = useState(800);
  const [sigOpen, setSigOpen] = useState(false);
  const bgUrl = useObjectUrl(bgBlob);

  const [assetUrls, setAssetUrls] = useState<Map<string, string>>(() => new Map());
  useEffect(() => {
    const next = new Map([...assets].map(([k, v]) => [k, URL.createObjectURL(v)]));
    setAssetUrls(next);
    return () => {
      next.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [assets]);

  const dragRef = useRef<{ kind: "create" | "move"; start: { x: number; y: number }; id: string; orig?: PdfAnn } | null>(
    null,
  );
  const annsRef = useRef(annotations);
  annsRef.current = annotations;

  useLayoutEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const obs = new ResizeObserver(() => setBoxWidth(el.clientWidth));
    obs.observe(el);
    setBoxWidth(el.clientWidth);
    return () => obs.disconnect();
  }, []);

  const scale = Math.min((boxWidth - 48) / pageSize.w, 2.5);

  useEffect(() => {
    if (page.blank || !doc) {
      setBgBlob(null);
      return;
    }
    let alive = true;
    (async () => {
      const pdfPage = await doc.getPage(page.index + 1);
      const sz = displaySize(pdfPage, page.rotate);
      if (!alive) return;
      setPageSize(sz);
      const canvas = await renderPage(pdfPage, {
        width: Math.min(4000, sz.w * Math.max(1, scale) * (window.devicePixelRatio || 1)),
        rotate: page.rotate,
      });
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
      if (alive) setBgBlob(blob);
    })().catch(() => toast("This page could not be rendered", "error"));
    return () => {
      alive = false;
    };
  }, [doc, page.index, page.rotate, page.blank, Math.round(4 * scale)]); // eslint-disable-line react-hooks/exhaustive-deps

  const selectedAnn = annotations.find((a) => a.id === selectedId) ?? null;

  const toPdfPt = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = svgRef.current!.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * pageSize.w,
      y: ((e.clientY - rect.top) / rect.height) * pageSize.h,
    };
  };

  const upsert = (ann: PdfAnn, record = false) => {
    const exists = annsRef.current.some((a) => a.id === ann.id);
    setAnnotations(
      exists ? annsRef.current.map((a) => (a.id === ann.id ? ann : a)) : [...annsRef.current, ann],
      record,
    );
  };

  const placeImage = (blob: Blob, aspectRatio: number, isSignature: boolean) => {
    const id = nextAnnId();
    const assetId = `img-${id}`;
    addAsset(assetId, blob);
    const w = Math.min(pageSize.w * (isSignature ? 0.3 : 0.4), 220);
    const h = w / aspectRatio;
    upsert(
      { id, type: "image", x: (pageSize.w - w) / 2, y: (pageSize.h - h) / 2, w, h, assetId, opacity: 1 },
      true,
    );
    setSelectedId(id);
    setTool("select");
  };

  const imagePicker = useFilePicker({
    accept: "image/png,image/jpeg",
    onFiles: async (files) => {
      try {
        const f = files[0];
        if (!f) return;
        const bmp = await createImageBitmap(f);
        const ratio = bmp.width / bmp.height;
        bmp.close();
        let blob: Blob = f;
        if (!/image\/(png|jpeg)/.test(f.type)) {
          const canvas = document.createElement("canvas");
          const decoded = await createImageBitmap(f);
          canvas.width = decoded.width;
          canvas.height = decoded.height;
          canvas.getContext("2d")?.drawImage(decoded, 0, 0);
          decoded.close();
          const encoded = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
          if (encoded) blob = encoded;
        }
        placeImage(blob, ratio, false);
      } catch {
        toast("That image could not be read", "error");
      }
    },
  });

  const finishDrag = () => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag) return;
    const item = annsRef.current.find((a) => a.id === drag.id);
    if (drag.kind === "create" && item) {
      const b = annBounds(item);
      if (item.type !== "ink" && b.w < 3 && b.h < 3) {
        setAnnotations(annsRef.current.filter((a) => a.id !== drag.id), false);
        return;
      }
    }
    commit();
  };

  const deleteSelected = () => {
    if (!selectedId) return;
    setAnnotations(annotations.filter((a) => a.id !== selectedId), true);
    setSelectedId(null);
  };

  useHotkey(["delete", "backspace"], deleteSelected, { enabled: !!selectedId });
  useHotkey("esc", () => (selectedId ? setSelectedId(null) : onClose()));
  for (const t of ANN_TOOLS) {
    if (t.key) {
      useHotkey(t.key, () => setTool(t.tool)); // Fixed constant array order
    }
  }

  const patchSelected = (patch: Partial<PdfAnn>, record = true) => {
    if (selectedAnn) upsert({ ...selectedAnn, ...patch } as PdfAnn, record);
  };

  const rail = (
    <>
      {ANN_TOOLS.map((t, idx) => (
        <span key={t.tool} className="contents">
          {(idx === 1 || idx === 5 || idx === 11) && <Divider className="my-1 w-6 max-md:mx-1 max-md:h-6 max-md:w-px" />}
          <RailButton
            icon={t.icon}
            label={t.label}
            active={tool === t.tool}
            shortcut={t.key}
            onClick={() => {
              if (t.tool === "signature") setSigOpen(true);
              else if (t.tool === "image") imagePicker.open();
              else setTool(t.tool);
            }}
          />
        </span>
      ))}
    </>
  );

  const panel = (
    <>
      <PanelSection title={`Page ${pageNumber} of ${pageCount}`}>
        <div className="flex gap-1.5">
          <Button size="sm" icon={ChevronLeft} disabled={pageNumber <= 1} onClick={onPrev}>
            Previous
          </Button>
          <Button size="sm" iconRight={ChevronRight} disabled={pageNumber >= pageCount} onClick={onNext}>
            Next
          </Button>
          <Button size="sm" variant="primary" className="ml-auto" onClick={onClose}>
            Done
          </Button>
        </div>
      </PanelSection>
      <PanelSection title={selectedAnn ? "Selected annotation" : "Style for new annotations"}>
        {selectedAnn?.type === "text" && (
          <Textarea
            aria-label="Text"
            value={selectedAnn.text}
            rows={3}
            onChange={(e) => patchSelected({ text: e.target.value }, false)}
            onBlur={commit}
            className="font-sans"
            autoFocus
          />
        )}
        {(!selectedAnn || "color" in selectedAnn) && (
          <Field label="Color">
            <ColorInput
              label="Color"
              value={selectedAnn && "color" in selectedAnn ? selectedAnn.color : color}
              onChange={(c) => (selectedAnn ? patchSelected({ color: c }) : setColor(c))}
            />
          </Field>
        )}
        {(selectedAnn ? selectedAnn.type === "text" : tool === "text") ? (
          <>
            <Slider
              label="Font size"
              min={6}
              max={96}
              value={selectedAnn?.type === "text" ? selectedAnn.size : fontSize}
              onChange={(sz) => (selectedAnn ? patchSelected({ size: sz }, false) : setFontSize(sz))}
              onCommit={() => selectedAnn && commit()}
              format={(v) => `${v}pt`}
            />
            <Checkbox
              label="Bold"
              checked={selectedAnn?.type === "text" ? Boolean(selectedAnn.bold) : bold}
              onChange={(b) => (selectedAnn ? patchSelected({ bold: b }) : setBold(b))}
            />
          </>
        ) : (
          (!selectedAnn || "width" in selectedAnn) && (
            <Slider
              label="Line width"
              min={0.5}
              max={20}
              step={0.5}
              value={selectedAnn && "width" in selectedAnn ? selectedAnn.width : strokeW}
              onChange={(w) => (selectedAnn ? patchSelected({ width: w }, false) : setStrokeW(w))}
              onCommit={() => selectedAnn && commit()}
              format={(v) => `${v}pt`}
            />
          )
        )}
        <Slider
          label="Opacity"
          min={5}
          max={100}
          value={selectedAnn ? Math.round(100 * selectedAnn.opacity) : opacityPct}
          onChange={(op) => (selectedAnn ? patchSelected({ opacity: op / 100 }, false) : setOpacityPct(op))}
          onCommit={() => selectedAnn && commit()}
          format={(v) => `${v}%`}
        />
        {selectedAnn && (
          <Button size="sm" variant="danger" icon={Trash2} onClick={deleteSelected} shortcut="delete">
            Delete
          </Button>
        )}
      </PanelSection>
      <PanelSection title={`Annotations on this page (${annotations.length})`}>
        {annotations.length === 0 ? (
          <p className="text-xs text-muted">Pick a tool and drag on the page. Annotations are drawn into the exported PDF.</p>
        ) : (
          <ul className="flex flex-col gap-0.5">
            {annotations.map((ann) => (
              <li key={ann.id}>
                <ShadcnButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSelectedId(ann.id);
                    setTool("select");
                  }}
                  className={cn(
                    "flex h-7 w-full justify-start rounded-md px-2 text-left text-sm capitalize",
                    ann.id === selectedId ? "bg-muted text-foreground" : "text-secondary hover:bg-muted/60",
                  )}
                >
                  {ann.type === "strike" ? "Strikethrough" : ann.type === "ink" ? "Drawing" : ann.type}
                  {ann.type === "text" && (
                    <span className="ml-2 truncate text-xs normal-case text-muted">{ann.text}</span>
                  )}
                </ShadcnButton>
              </li>
            ))}
          </ul>
        )}
      </PanelSection>
    </>
  );

  const canvasW = pageSize.w * scale;
  const canvasH = pageSize.h * scale;
  const selRect = selectedAnn ? annBounds(selectedAnn) : null;

  return (
    <ToolLayout rail={rail} panel={panel} panelTitle="Annotate">
      {imagePicker.input}
      <div ref={hostRef} className="flex min-h-full items-start justify-center overflow-auto bg-inset p-6">
        <div className="relative shrink-0 bg-white shadow-[0_8px_30px_rgba(0,0,0,0.5)]" style={{ width: canvasW, height: canvasH }}>
          {bgUrl && <img src={bgUrl} alt={`Page ${pageNumber}`} className="absolute inset-0 size-full" draggable={false} />}
          <svg
            ref={svgRef}
            viewBox={`0 0 ${pageSize.w} ${pageSize.h}`}
            className={cn(
              "absolute inset-0 size-full touch-none",
              tool === "select" ? "cursor-default" : tool === "text" ? "cursor-text" : "cursor-crosshair",
            )}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              const pt = toPdfPt(e);
              const aid = (e.target as Element).closest("[data-aid]")?.getAttribute("data-aid") ?? null;
              if (tool === "select") {
                setSelectedId(aid);
                if (aid) {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  dragRef.current = { kind: "move", start: pt, id: aid, orig: annsRef.current.find((a) => a.id === aid) };
                }
                return;
              }
              if (tool === "signature" || tool === "image") return;
              e.currentTarget.setPointerCapture(e.pointerId);
              const id = nextAnnId();
              const activeColor = DEFAULT_ANN_COLORS[tool] && color === "#e5383b" ? DEFAULT_ANN_COLORS[tool]! : color;
              const op = opacityPct / 100;
              if (tool === "text") {
                upsert(
                  {
                    id,
                    type: "text",
                    x: pt.x,
                    y: pt.y,
                    text: "Text",
                    size: fontSize,
                    color: color === "#e5383b" ? "#111111" : color,
                    bold,
                    opacity: op,
                  },
                  true,
                );
                setSelectedId(id);
                setTool("select");
                return;
              }
              const next: PdfAnn =
                tool === "line" || tool === "arrow"
                  ? { id, type: tool, x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y, color: activeColor, width: strokeW, opacity: op }
                  : tool === "ink"
                    ? { id, type: "ink", points: [pt.x, pt.y], color: activeColor, width: strokeW, opacity: op }
                    : tool === "highlight" || tool === "whiteout"
                      ? { id, type: tool, x: pt.x, y: pt.y, w: 0, h: 0, color: activeColor, opacity: op }
                      : { id, type: tool, x: pt.x, y: pt.y, w: 0, h: 0, color: activeColor, width: strokeW, opacity: op };
              upsert(next);
              dragRef.current = { kind: "create", start: pt, id };
            }}
            onPointerMove={(e) => {
              const drag = dragRef.current;
              if (!drag) return;
              const pt = toPdfPt(e);
              const item = annsRef.current.find((a) => a.id === drag.id);
              if (!item) return;
              if (drag.kind === "move" && drag.orig) {
                const orig = drag.orig;
                const dx = pt.x - drag.start.x;
                const dy = pt.y - drag.start.y;
                if ("x1" in orig) {
                  upsert({ ...orig, x1: orig.x1 + dx, y1: orig.y1 + dy, x2: orig.x2 + dx, y2: orig.y2 + dy });
                } else if (orig.type === "ink") {
                  upsert({ ...orig, points: orig.points.map((v, i) => v + (i % 2 ? dy : dx)) });
                } else {
                  upsert({ ...orig, x: orig.x + dx, y: orig.y + dy });
                }
                return;
              }
              if ("x1" in item) {
                upsert({ ...item, x2: pt.x, y2: pt.y });
              } else if (item.type === "ink") {
                upsert({ ...item, points: [...item.points, pt.x, pt.y] });
              } else if ("w" in item) {
                const x = Math.min(drag.start.x, pt.x);
                const y = Math.min(drag.start.y, pt.y);
                upsert({
                  ...item,
                  x,
                  y,
                  w: Math.abs(pt.x - drag.start.x),
                  h:
                    item.type === "underline" || item.type === "strike"
                      ? Math.max(4, Math.abs(pt.y - drag.start.y))
                      : Math.abs(pt.y - drag.start.y),
                });
              }
            }}
            onPointerUp={finishDrag}
            onPointerCancel={finishDrag}
            role="application"
            aria-label={`Annotation layer for page ${pageNumber}`}
          >
            {annotations.map((ann) => {
              const box = tool === "select" ? annBounds(ann) : null;
              return (
                <g key={ann.id} data-aid={ann.id} className={tool === "select" ? "cursor-move" : undefined}>
                  <SvgAnnotation ann={ann} assetUrls={assetUrls} />
                  {box && <rect x={box.x - 4} y={box.y - 4} width={box.w + 8} height={box.h + 8} fill="transparent" />}
                </g>
              );
            })}
            {selRect && (
              <rect
                x={selRect.x - 3}
                y={selRect.y - 3}
                width={selRect.w + 6}
                height={selRect.h + 6}
                fill="none"
                stroke="#7b9cff"
                strokeWidth={1.2 / scale}
                strokeDasharray={`${4 / scale} ${3 / scale}`}
                pointerEvents="none"
              />
            )}
          </svg>
        </div>
      </div>
      <SignaturePad
        open={sigOpen}
        onClose={() => setSigOpen(false)}
        onDone={(blob, aspectRatio) => {
          setSigOpen(false);
          placeImage(blob, aspectRatio, true);
        }}
      />
    </ToolLayout>
  );
}

let pageSeq = 0;
const nextPageKey = () => `p${(pageSeq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

async function imagesToSourcePdf(files: File[]): Promise<Blob> {
  const prepared: Array<{ blob: Blob; width: number; height: number }> = [];
  for (const f of files) {
    const converted = /image\/(png|jpeg)/.test(f.type)
      ? null
      : await imageEngine.call<{ blob: Blob }>("process", { file: f, format: "image/png", quality: 1 });
    const blob = converted?.blob ?? f;
    const bmp = await createImageBitmap(blob);
    prepared.push({ blob, width: bmp.width, height: bmp.height });
    bmp.close();
  }
  const bytes = await pdfOps.call<Uint8Array>("images", {
    images: prepared,
    opts: { size: "fit", orientation: "auto", margin: 0, fit: "contain" },
  });
  return pdfBlob(bytes);
}

export async function buildAssembleInput(
  sources: StudioSource[],
  state: StudioState,
  assets: Map<string, Blob>,
  targetPages: StudioPage[] = state.pages,
): Promise<AssemblePdfInput> {
  const textFallbacks: Record<string, Blob> = {};
  for (const p of targetPages) {
    for (const ann of state.annotations[p.key] ?? []) {
      if (ann.type === "text" && !isWinAnsiSafe(ann.text)) {
        textFallbacks[`text:${ann.id}`] = await textToPng(ann.text, ann.size, ann.color, Boolean(ann.bold));
      }
    }
  }
  const neededAssets = new Set(
    targetPages.flatMap((p) => (state.annotations[p.key] ?? []).filter((a) => a.type === "image").map((a) => a.assetId)),
  );
  return {
    sources: sources.map((s) => s.blob),
    pages: targetPages,
    annotations: state.annotations,
    assets: { ...Object.fromEntries([...assets].filter(([k]) => neededAssets.has(k))), ...textFallbacks },
    watermark: state.watermark,
  };
}

export default function PdfStudioTool({ initial }: { initial?: { files?: File[] } }) {
  const [sources, setSources] = useState<StudioSource[]>([]);
  const history = useHistory<StudioState>({ pages: [], annotations: {}, watermark: DEFAULT_WATERMARK });
  const state = history.present;
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(() => new Set());
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [assets, setAssets] = useState<Map<string, Blob>>(() => new Map());
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<ErrorInfo | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number; label?: string } | null>(null);
  const [thumbWidth, setThumbWidth] = useState(150);
  const thumbCache = useMemo(() => new ThumbnailCache(220), []);
  const exportCtrlRef = useRef<AbortController | null>(null);
  const sourcesRef = useRef(sources);
  sourcesRef.current = sources;

  useEffect(() => {
    return () => {
      thumbCache.dispose();
      sourcesRef.current.forEach((s) => void s.doc.loadingTask.destroy());
    };
  }, [thumbCache]);

  const addFiles = useCallback(
    async (incoming: File[]) => {
      setOpening(true);
      setError(null);
      try {
        const pdfs = incoming.filter((f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name));
        const imgs = incoming.filter((f) => f.type.startsWith("image/"));
        const blobs: Array<{ name: string; blob: Blob }> = pdfs.map((f) => ({ name: f.name, blob: f }));
        if (imgs.length) {
          blobs.push({ name: imgs.length === 1 ? imgs[0].name : `${imgs.length} images`, blob: await imagesToSourcePdf(imgs) });
        }
        if (!blobs.length) {
          toast("Only PDF and image files can be added", "error");
          return;
        }
        const loaded: StudioSource[] = [];
        for (const item of blobs) {
          try {
            const doc = await openPdf(item.blob);
            const sizes: StudioSource["sizes"] = [];
            for (let i = 1; i <= doc.numPages; i++) {
              const p = await doc.getPage(i);
              const vp = p.getViewport({ scale: 1, rotation: 0 });
              sizes.push({ w: vp.width, h: vp.height, rotate: p.rotate });
            }
            loaded.push({ name: item.name, blob: item.blob, doc, sizes });
          } catch (err) {
            const info = pdfErrorInfo(err);
            setError({ ...info, title: `“${item.name}” could not be opened. ${info.title}` });
          }
        }
        if (!loaded.length) return;
        const baseIdx = sourcesRef.current.length;
        setSources((prev) => [...prev, ...loaded]);
        history.set(
          (curr) => ({
            ...curr,
            pages: [
              ...curr.pages,
              ...loaded.flatMap((src, offset) =>
                src.sizes.map((_, pageIdx) => ({ key: nextPageKey(), src: baseIdx + offset, index: pageIdx, rotate: 0 })),
              ),
            ],
          }),
          true,
        );
      } finally {
        setOpening(false);
      }
    },
    [history],
  );

  const initRef = useRef(false);
  useEffect(() => {
    if (!initRef.current && initial?.files?.length) {
      initRef.current = true;
      void addFiles(initial.files);
    }
  }, [initial, addFiles]);

  const { open, input } = useFilePicker({
    accept: ".pdf,application/pdf,image/*",
    multiple: true,
    onFiles: addFiles,
  });
  const { over, handlers } = useDropTarget(addFiles, !editingKey);
  useHotkey("mod+o", open, { enabled: !editingKey });

  const selectedPages = useMemo(
    () => state.pages.filter((p) => selectedKeys.has(p.key)),
    [state.pages, selectedKeys],
  );

  const setPages = (updater: (curr: StudioPage[]) => StudioPage[]) =>
    history.set((curr) => ({ ...curr, pages: updater(curr.pages) }), true);

  const rotateSelected = (deg: number) =>
    setPages((curr) =>
      curr.map((p) => (selectedKeys.has(p.key) ? { ...p, rotate: (((p.rotate + deg) % 360) + 360) % 360 } : p)),
    );

  const deleteSelected = () => {
    if (!selectedPages.length) return;
    setPages((curr) => curr.filter((p) => !selectedKeys.has(p.key)));
    setSelectedKeys(new Set());
  };

  const duplicateSelected = () =>
    setPages((curr) => curr.flatMap((p) => (selectedKeys.has(p.key) ? [p, { ...p, key: nextPageKey() }] : [p])));

  const moveSelectedEdge = (edge: "start" | "end") =>
    setPages((curr) => {
      const picked = curr.filter((p) => selectedKeys.has(p.key));
      const rest = curr.filter((p) => !selectedKeys.has(p.key));
      return edge === "start" ? [...picked, ...rest] : [...rest, ...picked];
    });

  const nudgeSelected = (delta: -1 | 1) =>
    setPages((curr) => {
      const next = [...curr];
      const indices = next.map((p, idx) => (selectedKeys.has(p.key) ? idx : -1)).filter((i) => i >= 0);
      if (delta === 1) indices.reverse();
      for (const idx of indices) {
        const swapIdx = idx + delta;
        if (swapIdx >= 0 && swapIdx < next.length && !selectedKeys.has(next[swapIdx].key)) {
          [next[idx], next[swapIdx]] = [next[swapIdx], next[idx]];
        }
      }
      return next;
    });

  const stem = sources[0] ? baseName(sources[0].name) : "document";

  const exportPages = async (targetPages: StudioPage[], suffix: string) => {
    if (!targetPages.length) return;
    exportCtrlRef.current = new AbortController();
    setProgress({ done: 0, total: targetPages.length, label: "Preparing…" });
    try {
      const payload = await buildAssembleInput(sources, state, assets, targetPages);
      const bytes = await pdfOps.call<Uint8Array>("assemble", payload, {
        signal: exportCtrlRef.current.signal,
        onProgress: setProgress,
      });
      downloadBlob(pdfBlob(bytes), `${stem}${suffix}.pdf`);
      toast(`Saved ${targetPages.length}-page PDF (${formatBytes(bytes.byteLength)})`);
    } catch (err) {
      if (!isAbortError(err)) {
        const code = (err as { code?: string } | null)?.code;
        setError(describeError(err, code === "encrypted" ? pdfErrorInfo(err) : COMMON_ERRORS.pdfExport));
      }
    } finally {
      setProgress(null);
    }
  };

  const gridHotkeysEnabled = !editingKey && state.pages.length > 0;
  useHotkey("mod+z", history.undo, { enabled: gridHotkeysEnabled });
  useHotkey(["mod+shift+z", "mod+y"], history.redo, { enabled: gridHotkeysEnabled });
  useHotkey("mod+a", () => setSelectedKeys(new Set(state.pages.map((p) => p.key))), { enabled: gridHotkeysEnabled });
  useHotkey(["delete", "backspace"], deleteSelected, { enabled: gridHotkeysEnabled && selectedPages.length > 0 });
  useHotkey("r", () => rotateSelected(90), { enabled: gridHotkeysEnabled && selectedPages.length > 0 });
  useHotkey("shift+r", () => rotateSelected(-90), { enabled: gridHotkeysEnabled && selectedPages.length > 0 });
  useHotkey("mod+d", duplicateSelected, { enabled: gridHotkeysEnabled && selectedPages.length > 0 });
  useHotkey("alt+left", () => nudgeSelected(-1), { enabled: gridHotkeysEnabled && selectedPages.length > 0 });
  useHotkey("alt+right", () => nudgeSelected(1), { enabled: gridHotkeysEnabled && selectedPages.length > 0 });
  useHotkey("mod+s", () => void exportPages(state.pages, "-edited"), { enabled: gridHotkeysEnabled });
  useHotkey("esc", () => setSelectedKeys(new Set()), { enabled: gridHotkeysEnabled && selectedPages.length > 0 });

  const annotatedKeys = useMemo(
    () =>
      new Set(
        Object.entries(state.annotations)
          .filter(([, list]) => list.length > 0)
          .map(([k]) => k),
      ),
    [state.annotations],
  );
  const totalAnns = useMemo(
    () => state.pages.reduce((sum, p) => sum + (state.annotations[p.key]?.length ?? 0), 0),
    [state],
  );

  useToolStatus(
    progress
      ? { text: progress.label ?? "Working…", tone: "busy" }
      : opening
        ? { text: "Opening…", tone: "busy" }
        : state.pages.length
          ? `${state.pages.length} page${state.pages.length === 1 ? "" : "s"}${
              sources.length > 1 ? ` from ${sources.length} documents` : ""
            }${selectedPages.length ? ` · ${selectedPages.length} selected` : ""}${
              totalAnns ? ` · ${totalAnns} annotations` : ""
            }`
          : "Open a PDF to organize, annotate or sign",
  );

  if (editingKey) {
    const idx = state.pages.findIndex((p) => p.key === editingKey);
    const activePage = state.pages[idx];
    if (!activePage) {
      setEditingKey(null);
      return null;
    }
    return (
      <>
        <ToolActions>
          <Button size="sm" variant="ghost" icon={Undo2} onClick={history.undo} disabled={!history.canUndo} shortcut="mod+z">
            Undo
          </Button>
          <Button
            variant="primary"
            icon={Download}
            onClick={() => void exportPages(state.pages, "-annotated")}
            loading={!!progress}
          >
            Export PDF
          </Button>
        </ToolActions>
        <PageAnnotator
          key={activePage.key}
          page={activePage}
          pageNumber={idx + 1}
          pageCount={state.pages.length}
          doc={activePage.blank ? null : (sources[activePage.src]?.doc ?? null)}
          annotations={state.annotations[activePage.key] ?? []}
          setAnnotations={(next, record) =>
            history.set(
              (curr) => ({ ...curr, annotations: { ...curr.annotations, [activePage.key]: next } }),
              record ?? false,
            )
          }
          commit={history.commit}
          assets={assets}
          addAsset={(id, blob) => setAssets((prev) => new Map(prev).set(id, blob))}
          onPrev={() => setEditingKey(state.pages[idx - 1]?.key ?? editingKey)}
          onNext={() => setEditingKey(state.pages[idx + 1]?.key ?? editingKey)}
          onClose={() => setEditingKey(null)}
        />
      </>
    );
  }

  if (!state.pages.length) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 p-6">
        {input}
        {opening ? (
          <ProgressCard title="Opening PDF" progress={null} />
        ) : (
          <>
            <FileDropZone
              onFiles={addFiles}
              multiple
              accept=".pdf,application/pdf,image/*"
              title="Drop PDFs or images"
              hint="Reorder, rotate, delete, merge, annotate, sign and watermark, all in this browser"
              icon={FileStack}
              className="w-full max-w-xl"
            />
            {error && <ErrorNotice error={error} className="w-full max-w-xl" onDismiss={() => setError(null)} />}
          </>
        )}
      </div>
    );
  }

  const wm = state.watermark;
  const setWm = (patch: Partial<WatermarkState>, record = true) =>
    history.set((curr) => ({ ...curr, watermark: { ...curr.watermark, ...patch } }), record);
  const noneSelected = selectedPages.length === 0;

  const panel = (
    <>
      <PanelSection
        title={selectedPages.length ? `${selectedPages.length} page${selectedPages.length === 1 ? "" : "s"} selected` : "Pages"}
      >
        <div className="grid grid-cols-2 gap-1.5">
          <Button size="sm" icon={RotateCcw} disabled={noneSelected} onClick={() => rotateSelected(-90)} shortcut="shift+r">
            Rotate left
          </Button>
          <Button size="sm" icon={RotateCw} disabled={noneSelected} onClick={() => rotateSelected(90)} shortcut="r">
            Rotate right
          </Button>
          <Button size="sm" icon={Copy} disabled={noneSelected} onClick={duplicateSelected} shortcut="mod+d">
            Duplicate
          </Button>
          <Button size="sm" icon={Trash2} disabled={noneSelected} onClick={deleteSelected} shortcut="delete">
            Delete
          </Button>
          <Button size="sm" icon={ArrowUpToLine} disabled={noneSelected} onClick={() => moveSelectedEdge("start")}>
            Move to start
          </Button>
          <Button size="sm" icon={ArrowDownToLine} disabled={noneSelected} onClick={() => moveSelectedEdge("end")}>
            Move to end
          </Button>
          <Button
            size="sm"
            icon={ArrowDownUp}
            onClick={() =>
              setPages((curr) => {
                if (selectedPages.length <= 1) return [...curr].reverse();
                const selIdxs = curr.map((p, idx) => (selectedKeys.has(p.key) ? idx : -1)).filter((i) => i >= 0);
                const reversed = selIdxs.map((i) => curr[i]).reverse();
                const out = [...curr];
                selIdxs.forEach((pos, i) => {
                  out[pos] = reversed[i];
                });
                return out;
              })
            }
            tooltip={selectedPages.length > 1 ? "Reverse the selected pages" : "Reverse all pages"}
          >
            Reverse
          </Button>
          <Button
            size="sm"
            icon={SquareDashed}
            onClick={() => {
              const refPage = selectedPages[selectedPages.length - 1] ?? state.pages[state.pages.length - 1];
              const refSize = refPage?.blank ?? (refPage ? sources[refPage.src]?.sizes[refPage.index] : null);
              const blank: StudioPage = {
                key: nextPageKey(),
                src: -1,
                index: -1,
                rotate: 0,
                blank: {
                  width: refSize ? ("w" in refSize ? refSize.w : refSize.width) : 595.28,
                  height: refSize ? ("h" in refSize ? refSize.h : refSize.height) : 841.89,
                },
              };
              setPages((curr) => {
                const pos = refPage ? curr.findIndex((p) => p.key === refPage.key) : curr.length - 1;
                return [...curr.slice(0, pos + 1), blank, ...curr.slice(pos + 1)];
              });
            }}
          >
            Blank page
          </Button>
        </div>
        <Button size="sm" variant="secondary" icon={Scissors} disabled={noneSelected} onClick={() => void exportPages(selectedPages, "-pages")}>
          Extract selected to new PDF
        </Button>
        <div className="flex gap-1.5 text-xs">
          <ShadcnButton
            type="button"
            variant="link"
            size="xs"
            className="h-auto p-0 text-primary"
            onClick={() => setSelectedKeys(new Set(state.pages.map((p) => p.key)))}
          >
            Select all
          </ShadcnButton>
          <span className="text-muted">·</span>
          <ShadcnButton
            type="button"
            variant="link"
            size="xs"
            className="h-auto p-0 text-primary"
            onClick={() => setSelectedKeys(new Set())}
          >
            Select none
          </ShadcnButton>
        </div>
        <p className="text-2xs text-muted">Drag pages to reorder. Double-click a page to annotate or sign it.</p>
      </PanelSection>
      <PanelSection title="Watermark" collapsible defaultOpen={wm.enabled}>
        <Switch label="Add text watermark" checked={wm.enabled} onChange={(enabled) => setWm({ enabled })} />
        {wm.enabled && (
          <>
            <Field label="Text">
              {(id) => (
                <Input
                  id={id}
                  value={wm.text}
                  onChange={(e) => setWm({ text: e.target.value }, false)}
                  onBlur={history.commit}
                />
              )}
            </Field>
            <Field label="Color">
              <ColorInput label="Watermark color" value={wm.color} onChange={(color) => setWm({ color })} />
            </Field>
            <Slider
              label="Size"
              min={12}
              max={160}
              value={wm.size}
              onChange={(size) => setWm({ size }, false)}
              onCommit={history.commit}
              format={(v) => `${v}pt`}
            />
            <Slider
              label="Opacity"
              min={5}
              max={100}
              value={Math.round(100 * wm.opacity)}
              onChange={(v) => setWm({ opacity: v / 100 }, false)}
              onCommit={history.commit}
              format={(v) => `${v}%`}
            />
            <Slider
              label="Angle"
              min={-90}
              max={90}
              value={wm.rotation}
              onChange={(rotation) => setWm({ rotation }, false)}
              onCommit={history.commit}
              format={(v) => `${v}°`}
            />
            <Field label="Pages" hint="“all” or ranges like 1-3, 5">
              {(id) => (
                <Input
                  id={id}
                  value={wm.pages}
                  onChange={(e) => setWm({ pages: e.target.value }, false)}
                  onBlur={history.commit}
                />
              )}
            </Field>
            <p className="text-2xs text-muted">Applied when exporting. Latin characters only for watermarks.</p>
          </>
        )}
      </PanelSection>
      <PanelSection title="Documents">
        <ul className="flex flex-col gap-1 text-xs">
          {sources.map((src, idx) => (
            <li key={idx} className="flex justify-between gap-2">
              <span className="truncate text-secondary">{src.name}</span>
              <span className="shrink-0 text-muted">
                {src.sizes.length} p · {formatBytes(src.blob.size)}
              </span>
            </li>
          ))}
        </ul>
        <Button size="sm" icon={FilePlus2} onClick={open}>
          Add PDFs or images
        </Button>
      </PanelSection>
    </>
  );

  return (
    <ToolLayout panel={panel} panelTitle="Pages">
      {input}
      <ToolActions>
        <IconButton icon={Undo2} label="Undo" shortcut="mod+z" onClick={history.undo} disabled={!history.canUndo} />
        <IconButton icon={Redo2} label="Redo" shortcut="mod+shift+z" onClick={history.redo} disabled={!history.canRedo} />
        <IconButton
          icon={ZoomOut}
          label="Smaller thumbnails"
          onClick={() => setThumbWidth((w) => Math.max(90, w - 30))}
          className="max-sm:hidden"
        />
        <IconButton
          icon={ZoomIn}
          label="Larger thumbnails"
          onClick={() => setThumbWidth((w) => Math.min(320, w + 30))}
          className="max-sm:hidden"
        />
        <Button
          size="sm"
          variant="ghost"
          icon={FileX2}
          onClick={() => {
            history.reset({ pages: [], annotations: {}, watermark: DEFAULT_WATERMARK });
            setSources([]);
            setSelectedKeys(new Set());
            thumbCache.dispose();
          }}
          className="max-sm:hidden"
        >
          Close
        </Button>
        <Button
          variant="primary"
          icon={Download}
          onClick={() => void exportPages(state.pages, "-edited")}
          loading={!!progress}
          shortcut="mod+s"
        >
          Export PDF
        </Button>
      </ToolActions>
      <div
        {...handlers}
        className={over ? "min-h-full ring-2 ring-accent ring-inset" : "min-h-full"}
        onClick={(e) => {
          if (e.target === e.currentTarget) setSelectedKeys(new Set());
        }}
      >
        {error && <ErrorNotice error={error} className="m-4 mb-0" onDismiss={() => setError(null)} />}
        {progress && (
          <ProgressCard
            title="Building PDF"
            progress={progress}
            onCancel={() => exportCtrlRef.current?.abort()}
            className="m-4 mb-0 max-w-none"
          />
        )}
        <PagesGrid
          pages={state.pages}
          sources={sources}
          cache={thumbCache}
          selected={selectedKeys}
          setSelected={setSelectedKeys}
          onReorder={(moved, beforeKey) =>
            setPages((curr) => {
              const moving = curr.filter((p) => moved.includes(p.key));
              const rest = curr.filter((p) => !moved.includes(p.key));
              const insertAt = beforeKey ? rest.findIndex((p) => p.key === beforeKey) : rest.length;
              return [...rest.slice(0, insertAt < 0 ? rest.length : insertAt), ...moving, ...rest.slice(insertAt < 0 ? rest.length : insertAt)];
            })
          }
          onOpen={setEditingKey}
          annotated={annotatedKeys}
          thumbWidth={thumbWidth}
        />
      </div>
    </ToolLayout>
  );
}
