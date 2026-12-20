"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { EditorStyles } from "./photo-panels";
import { frameInsets, type PhotoDocument } from "@/lib/images/document";
import { cropRect, transformedSize } from "@/lib/images/geometry";
import { drawLayers, hitTest, layerBounds, newId, roundRect, textBox, translateLayer, type EditorLayer } from "@/lib/images/layers";

export interface ViewTransform {
  zoom: number;
  x: number;
  y: number;
}

export const DEFAULT_STYLES: EditorStyles = {
  text: {
    fontFamily: 'ui-sans-serif, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
    fontSize: 64,
    fontWeight: 700,
    italic: false,
    color: "#ffffff",
    align: "left",
    background: null,
    stroke: null,
    shadow: true,
  },
  shape: { fill: null, stroke: "#ff4d4f", strokeWidth: 8, radius: 12 },
  line: { color: "#ff4d4f", width: 10 },
  brush: { color: "#ffd43b", width: 16, opacity: 1 },
};

export function fitView(rect: { x: number; y: number; w: number; h: number }, vpW: number, vpH: number, pad = 40): ViewTransform {
  const zoom = Math.max(0.01, Math.min((vpW - 2 * pad) / rect.w, (vpH - 2 * pad) / rect.h, 8));
  return {
    zoom,
    x: (vpW - rect.w * zoom) / 2 - rect.x * zoom,
    y: (vpH - rect.h * zoom) / 2 - rect.y * zoom,
  };
}

let checkerPatternCache: CanvasPattern | null = null;
function checkerPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (checkerPatternCache) return checkerPatternCache;
  const c = document.createElement("canvas");
  c.width = c.height = 16;
  const x = c.getContext("2d")!;
  x.fillStyle = "#e6e2d9";
  x.fillRect(0, 0, 16, 16);
  x.fillStyle = "#d4cfc4";
  x.fillRect(0, 0, 8, 8);
  x.fillRect(8, 8, 8, 8);
  checkerPatternCache = ctx.createPattern(c, "repeat");
  return checkerPatternCache;
}

type DragState =
  | { kind: "pan"; start: { x: number; y: number }; view: ViewTransform }
  | { kind: "move"; start: { x: number; y: number }; layer: EditorLayer }
  | { kind: "resize"; start: { x: number; y: number }; layer: EditorLayer }
  | { kind: "endpoint"; which: 1 | 2; layer: EditorLayer & { type: "arrow" | "line" } }
  | { kind: "create"; start: { x: number; y: number }; id: string }
  | { kind: "stroke"; layerId: string; created: boolean }
  | { kind: "crop"; handle: string; start: { x: number; y: number }; rect: { x: number; y: number; w: number; h: number } };

export function Viewport({
  base,
  doc,
  onChange,
  tool,
  selectedId,
  onSelect,
  view,
  setView,
  styles,
  assets,
  cropAspect,
  onCreated,
  spacePan,
  pixelSource,
  plain,
}: {
  base: CanvasImageSource | null;
  doc: PhotoDocument;
  onChange: (next: PhotoDocument, commit?: boolean) => void;
  tool: string;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  view: ViewTransform;
  setView: React.Dispatch<React.SetStateAction<ViewTransform>>;
  styles: EditorStyles;
  assets: Map<string, CanvasImageSource>;
  cropAspect: number | null;
  onCreated: (layer: EditorLayer) => void;
  spacePan?: boolean;
  pixelSource?: CanvasImageSource | null;
  plain?: boolean;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [boxSize, setBoxSize] = useState({ w: 800, h: 600 });
  const dragRef = useRef<DragState | null>(null);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef<{ dist: number; mid: { x: number; y: number }; view: ViewTransform } | null>(null);
  const docRef = useRef(doc);
  docRef.current = doc;

  const fullSize = transformedSize(doc.source.width, doc.source.height, doc.geometry);
  const crop = cropRect(doc.source.width, doc.source.height, doc.geometry);

  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBoxSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setBoxSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  const toDocCoords = useCallback(
    (e: { clientX: number; clientY: number }) => {
      const r = canvasRef.current!.getBoundingClientRect();
      return { x: (e.clientX - r.left - view.x) / view.zoom, y: (e.clientY - r.top - view.y) / view.zoom };
    },
    [view]
  );

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = Math.round(boxSize.w * dpr);
    c.height = Math.round(boxSize.h * dpr);
    const ctx = c.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, boxSize.w, boxSize.h);
    if (!base) return;

    const zoom = view.zoom;
    const toScreen = (p: { x: number; y: number }) => ({ x: p.x * zoom + view.x, y: p.y * zoom + view.y });

    ctx.save();
    ctx.translate(view.x, view.y);
    ctx.scale(zoom, zoom);
    ctx.imageSmoothingQuality = "high";

    const cropping = tool === "crop";
    if (cropping) {
      ctx.fillStyle = checkerPattern(ctx) ?? "#e6e2d9";
      ctx.fillRect(0, 0, fullSize.w, fullSize.h);
      ctx.drawImage(base, 0, 0, fullSize.w, fullSize.h);
      drawLayers(ctx, doc.layers, { assets, width: fullSize.w, height: fullSize.h });
      ctx.beginPath();
      ctx.rect(0, 0, fullSize.w, fullSize.h);
      ctx.rect(crop.x, crop.y, crop.w, crop.h);
      ctx.fillStyle = "rgba(8,9,10,0.62)";
      ctx.fill("evenodd");
    } else {
      const f = frameInsets(doc.frame, crop.w, crop.h);
      const rad = (Math.min(crop.w, crop.h) * doc.frame.radius) / 100;
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.45)";
      ctx.shadowBlur = 24 / zoom;
      if (doc.frame.style !== "none" && !plain) {
        ctx.fillStyle = doc.frame.color;
        roundRect(ctx, crop.x - f.left, crop.y - f.top, crop.w + f.left + f.right, crop.h + f.top + f.bottom, rad > 0 ? rad + Math.min(f.left, f.top) : 0);
        ctx.fill();
      }
      ctx.restore();
      ctx.save();
      roundRect(ctx, crop.x, crop.y, crop.w, crop.h, rad);
      ctx.clip();
      ctx.fillStyle = checkerPattern(ctx) ?? "#e6e2d9";
      ctx.fillRect(crop.x, crop.y, crop.w, crop.h);
      ctx.drawImage(base, 0, 0, fullSize.w, fullSize.h);
      drawLayers(ctx, doc.layers, { assets, base: pixelSource, width: fullSize.w, height: fullSize.h });
      ctx.restore();
    }
    ctx.restore();

    if (cropping) {
      const p = toScreen({ x: crop.x, y: crop.y });
      const sw = crop.w * zoom;
      const sh = crop.h * zoom;
      ctx.strokeStyle = "rgba(255,255,255,0.35)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const f of [1 / 3, 2 / 3]) {
        ctx.moveTo(p.x + sw * f, p.y);
        ctx.lineTo(p.x + sw * f, p.y + sh);
        ctx.moveTo(p.x, p.y + sh * f);
        ctx.lineTo(p.x + sw, p.y + sh * f);
      }
      ctx.stroke();
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(p.x, p.y, sw, sh);
      ctx.fillStyle = "#fff";
      for (const [cx, cy, dx, dy] of [
        [p.x, p.y, 1, 1],
        [p.x + sw, p.y, -1, 1],
        [p.x, p.y + sh, 1, -1],
        [p.x + sw, p.y + sh, -1, -1],
      ]) {
        ctx.fillRect(cx - 3 * +(dx < 0), cy - 3 * +(dy < 0), 18 * dx, 3);
        ctx.fillRect(cx - 3 * +(dx < 0), cy - 3 * +(dy < 0), 3, 18 * dy);
      }
      for (const [mx, my] of [
        [p.x + sw / 2, p.y],
        [p.x + sw / 2, p.y + sh],
        [p.x, p.y + sh / 2],
        [p.x + sw, p.y + sh / 2],
      ]) {
        ctx.fillRect(mx - 8, my - 1.5, 16, 3);
      }
      ctx.font = "11px ui-sans-serif, system-ui";
      const label = `${crop.w} × ${crop.h}`;
      const lw = ctx.measureText(label).width + 12;
      ctx.fillStyle = "rgba(0,0,0,0.7)";
      ctx.fillRect(p.x + sw / 2 - lw / 2, p.y + sh + 8, lw, 18);
      ctx.fillStyle = "#fff";
      ctx.textAlign = "center";
      ctx.fillText(label, p.x + sw / 2, p.y + sh + 21);
    } else {
      const sel = doc.layers.find((l) => l.id === selectedId);
      if (sel && sel.visible) {
        ctx.strokeStyle = "#7b9cff";
        ctx.lineWidth = 1.5;
        ctx.fillStyle = "#fff";
        if (sel.type === "arrow" || sel.type === "line") {
          for (const pt of [toScreen({ x: sel.x1, y: sel.y1 }), toScreen({ x: sel.x2, y: sel.y2 })]) {
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 5, 0, 2 * Math.PI);
            ctx.fill();
            ctx.stroke();
          }
        } else {
          const b = layerBounds(sel);
          const p = toScreen({ x: b.x, y: b.y });
          ctx.save();
          if (sel.rotation && sel.type !== "drawing") {
            const cPt = toScreen({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
            ctx.translate(cPt.x, cPt.y);
            ctx.rotate((sel.rotation * Math.PI) / 180);
            ctx.translate(-cPt.x, -cPt.y);
          }
          ctx.setLineDash([4, 3]);
          ctx.strokeRect(p.x, p.y, b.w * zoom, b.h * zoom);
          ctx.setLineDash([]);
          if (sel.type !== "drawing" && !sel.locked) {
            ctx.fillRect(p.x + b.w * zoom - 4, p.y + b.h * zoom - 4, 8, 8);
            ctx.strokeRect(p.x + b.w * zoom - 4, p.y + b.h * zoom - 4, 8, 8);
          }
          ctx.restore();
        }
      }
    }
  }, [base, doc, view, boxSize, tool, selectedId, assets, pixelSource, plain, crop.x, crop.y, crop.w, crop.h, fullSize.w, fullSize.h]);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const px = e.clientX - r.left;
      const py = e.clientY - r.top;
      if (e.ctrlKey || e.metaKey) {
        setView((prev) => {
          const factor = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0025) * (e.ctrlKey && !e.metaKey ? 4 : 1));
          const zoom = Math.min(32, Math.max(0.02, prev.zoom * factor));
          return { zoom, x: px - ((px - prev.x) * zoom) / prev.zoom, y: py - ((py - prev.y) * zoom) / prev.zoom };
        });
      } else {
        setView((prev) => ({ ...prev, x: prev.x - e.deltaX, y: prev.y - e.deltaY }));
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [setView]);

  const mapLayer = (id: string, fn: (l: EditorLayer) => EditorLayer, commit = false) => {
    const cur = docRef.current;
    onChange({ ...cur, layers: cur.layers.map((l) => (l.id === id ? fn(l) : l)) }, commit);
  };

  const cropHandleAt = (pt: { x: number; y: number }) => {
    const tol = 12 / view.zoom;
    const { x, y, w, h } = crop;
    const nearLeft = Math.abs(pt.x - x) < tol;
    const nearRight = Math.abs(pt.x - (x + w)) < tol;
    const nearTop = Math.abs(pt.y - y) < tol;
    const nearBot = Math.abs(pt.y - (y + h)) < tol;
    const inX = pt.x > x - tol && pt.x < x + w + tol;
    const inY = pt.y > y - tol && pt.y < y + h + tol;
    if (nearTop && nearLeft) return "nw";
    if (nearTop && nearRight) return "ne";
    if (nearBot && nearLeft) return "sw";
    if (nearBot && nearRight) return "se";
    if (nearTop && inX) return "n";
    if (nearBot && inX) return "s";
    if (nearLeft && inY) return "w";
    if (nearRight && inY) return "e";
    if (pt.x > x && pt.x < x + w && pt.y > y && pt.y < y + h) return "move";
    return null;
  };

  const endPointer = (e: React.PointerEvent) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;
    const d = dragRef.current;
    dragRef.current = null;
    if (!d || d.kind === "pan") return;
    if (d.kind === "create") {
      const cur = docRef.current;
      const created = cur.layers.find((l) => l.id === d.id);
      const b = created ? layerBounds(created) : null;
      const tooSmall =
        !created ||
        (created.type === "arrow" || created.type === "line"
          ? Math.hypot(created.x2 - created.x1, created.y2 - created.y1) < 4 / view.zoom
          : (b?.w ?? 0) < 3 / view.zoom || (b?.h ?? 0) < 3 / view.zoom);
      if (tooSmall) {
        onChange({ ...cur, layers: cur.layers.filter((l) => l.id !== d.id) }, false);
      } else {
        onChange(cur, true);
        onCreated(created);
      }
      return;
    }
    onChange(docRef.current, true);
  };

  return (
    <div ref={wrapRef} className="absolute inset-0 overflow-hidden">
      <canvas
        ref={canvasRef}
        className="block size-full touch-none select-none"
        style={{ width: boxSize.w, height: boxSize.h }}
        onPointerDown={(e) => {
          if (!base) return;
          (e.currentTarget as HTMLCanvasElement).setPointerCapture(e.pointerId);
          pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pointersRef.current.size === 2) {
            const [p1, p2] = [...pointersRef.current.values()];
            pinchRef.current = {
              dist: Math.hypot(p1.x - p2.x, p1.y - p2.y),
              mid: { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 },
              view,
            };
            dragRef.current = null;
            return;
          }

          const pt = toDocCoords(e);
          if (e.button === 1 || spacePan || (e.pointerType === "touch" && tool === "select" && !hitTest(doc.layers, pt.x, pt.y, 10 / view.zoom))) {
            dragRef.current = { kind: "pan", start: { x: e.clientX, y: e.clientY }, view };
            return;
          }
          if (e.button !== 0) return;

          if (tool === "crop") {
            const handle = cropHandleAt(pt);
            dragRef.current = handle ? { kind: "crop", handle, start: pt, rect: { ...crop } } : { kind: "pan", start: { x: e.clientX, y: e.clientY }, view };
            return;
          }

          if (tool === "select") {
            const sel = doc.layers.find((l) => l.id === selectedId);
            if (sel && !sel.locked && sel.visible) {
              if (sel.type === "arrow" || sel.type === "line") {
                if (Math.hypot(pt.x - sel.x1, pt.y - sel.y1) < 8 / view.zoom) {
                  dragRef.current = { kind: "endpoint", which: 1, layer: sel };
                  return;
                }
                if (Math.hypot(pt.x - sel.x2, pt.y - sel.y2) < 8 / view.zoom) {
                  dragRef.current = { kind: "endpoint", which: 2, layer: sel };
                  return;
                }
              } else if (sel.type !== "drawing") {
                const b = layerBounds(sel);
                if (Math.abs(pt.x - (b.x + b.w)) < 10 / view.zoom && Math.abs(pt.y - (b.y + b.h)) < 10 / view.zoom) {
                  dragRef.current = { kind: "resize", start: pt, layer: sel };
                  return;
                }
              }
            }
            const hit = hitTest(doc.layers, pt.x, pt.y, 6 / view.zoom);
            onSelect(hit?.id ?? null);
            dragRef.current = hit
              ? { kind: "move", start: pt, layer: hit }
              : { kind: "pan", start: { x: e.clientX, y: e.clientY }, view };
            return;
          }

          if (tool === "brush" || tool === "eraser") {
            const cur = docRef.current;
            const target =
              cur.layers.find((l) => l.id === selectedId && l.type === "drawing") ??
              [...cur.layers].reverse().find((l) => l.type === "drawing" && !l.locked);
            const stroke = { points: [pt.x, pt.y], color: styles.brush.color, width: styles.brush.width, erase: tool === "eraser" };
            if (target && target.type === "drawing") {
              mapLayer(target.id, (l) => (l.type === "drawing" ? { ...l, strokes: [...l.strokes, stroke] } : l));
              dragRef.current = { kind: "stroke", layerId: target.id, created: false };
            } else if (tool !== "eraser") {
              const newDrawing: EditorLayer = {
                id: newId(),
                type: "drawing",
                name: "Drawing",
                visible: true,
                locked: false,
                opacity: styles.brush.opacity,
                rotation: 0,
                strokes: [stroke],
              };
              onChange({ ...cur, layers: [...cur.layers, newDrawing] }, false);
              dragRef.current = { kind: "stroke", layerId: newDrawing.id, created: true };
            }
            return;
          }

          const unitScale = Math.max(0.3, Math.min(fullSize.w, fullSize.h) / 1200);
          if (tool === "text") {
            const newText: EditorLayer = {
              id: newId(),
              type: "text",
              name: "Text",
              visible: true,
              locked: false,
              opacity: 1,
              rotation: 0,
              x: pt.x,
              y: pt.y,
              text: "Text",
              ...styles.text,
              fontSize: Math.round(styles.text.fontSize * unitScale),
            };
            const tb = textBox(newText);
            newText.y -= tb.h / 2;
            onChange({ ...docRef.current, layers: [...docRef.current.layers, newText] }, true);
            onCreated(newText);
            return;
          }

          const id = newId();
          const created: EditorLayer =
            tool === "rect" || tool === "ellipse"
              ? {
                  id,
                  type: tool,
                  name: tool === "rect" ? "Rectangle" : "Ellipse",
                  visible: true,
                  locked: false,
                  opacity: 1,
                  rotation: 0,
                  x: pt.x,
                  y: pt.y,
                  w: 0,
                  h: 0,
                  ...styles.shape,
                  strokeWidth: Math.max(1, Math.round(styles.shape.strokeWidth * unitScale)),
                }
              : tool === "highlight" || tool === "redact" || tool === "pixelate" || tool === "blur"
                ? {
                    id,
                    type: tool,
                    name: { highlight: "Highlight", redact: "Redaction", pixelate: "Pixelate", blur: "Blur" }[tool],
                    visible: true,
                    locked: false,
                    opacity: 1,
                    rotation: 0,
                    x: pt.x,
                    y: pt.y,
                    w: 0,
                    h: 0,
                    color: tool === "highlight" ? "#ffe066" : "#111111",
                    block: Math.max(tool === "blur" ? 12 : 8, Math.round(Math.min(fullSize.w, fullSize.h) / (tool === "blur" ? 40 : 60))),
                  }
                : {
                    id,
                    type: tool === "arrow" ? "arrow" : "line",
                    name: tool === "arrow" ? "Arrow" : "Line",
                    visible: true,
                    locked: false,
                    opacity: 1,
                    rotation: 0,
                    x1: pt.x,
                    y1: pt.y,
                    x2: pt.x,
                    y2: pt.y,
                    color: styles.line.color,
                    width: Math.max(1, Math.round(styles.line.width * unitScale)),
                  };
          onChange({ ...docRef.current, layers: [...docRef.current.layers, created] }, false);
          dragRef.current = { kind: "create", start: pt, id };
        }}
        onPointerMove={(e) => {
          if (pointersRef.current.has(e.pointerId)) {
            pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          }
          if (pinchRef.current && pointersRef.current.size === 2) {
            const [p1, p2] = [...pointersRef.current.values()];
            const dist = Math.hypot(p1.x - p2.x, p1.y - p2.y);
            const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
            const r = canvasRef.current!.getBoundingClientRect();
            const iv = pinchRef.current.view;
            const zoom = Math.min(32, Math.max(0.02, iv.zoom * (dist / pinchRef.current.dist)));
            const anchor = { x: pinchRef.current.mid.x - r.left, y: pinchRef.current.mid.y - r.top };
            setView({
              zoom,
              x: anchor.x - ((anchor.x - iv.x) * zoom) / iv.zoom + (mid.x - pinchRef.current.mid.x),
              y: anchor.y - ((anchor.y - iv.y) * zoom) / iv.zoom + (mid.y - pinchRef.current.mid.y),
            });
            return;
          }

          const d = dragRef.current;
          if (!d) {
            const c = canvasRef.current;
            if (!c || !base) return;
            if (spacePan) c.style.cursor = "grab";
            else if (tool === "crop") {
              const handle = cropHandleAt(toDocCoords(e));
              c.style.cursor =
                handle === "move"
                  ? "move"
                  : handle === "n" || handle === "s"
                    ? "ns-resize"
                    : handle === "e" || handle === "w"
                      ? "ew-resize"
                      : handle === "nw" || handle === "se"
                        ? "nwse-resize"
                        : handle === "ne" || handle === "sw"
                          ? "nesw-resize"
                          : "grab";
            } else if (tool === "select") {
              const p = toDocCoords(e);
              c.style.cursor = hitTest(doc.layers, p.x, p.y, 6 / view.zoom) ? "move" : "default";
            } else if (tool === "text") {
              c.style.cursor = "text";
            } else {
              c.style.cursor = "crosshair";
            }
            return;
          }

          const pt = toDocCoords(e);
          switch (d.kind) {
            case "pan":
              setView({ ...d.view, x: d.view.x + e.clientX - d.start.x, y: d.view.y + e.clientY - d.start.y });
              break;
            case "move": {
              let dx = pt.x - d.start.x;
              let dy = pt.y - d.start.y;
              if (e.shiftKey) {
                if (Math.abs(dx) > Math.abs(dy)) dy = 0;
                else dx = 0;
              }
              mapLayer(d.layer.id, () => translateLayer(d.layer, dx, dy));
              break;
            }
            case "resize": {
              const orig = d.layer;
              const b = layerBounds(orig);
              if (orig.type === "text") {
                const factor = Math.max(0.1, (pt.x - b.x) / Math.max(1, b.w));
                mapLayer(orig.id, () => ({ ...orig, fontSize: Math.max(4, Math.round(orig.fontSize * factor)) }));
              } else if (orig.type === "rect" || orig.type === "ellipse" || orig.type === "image" || orig.type === "redact" || orig.type === "pixelate" || orig.type === "highlight" || orig.type === "blur") {
                const w = Math.max(4, pt.x - orig.x);
                let h = Math.max(4, pt.y - orig.y);
                if (e.shiftKey || orig.type === "image") h = w / Math.abs(orig.w / (orig.h || 1));
                mapLayer(orig.id, () => ({ ...orig, w, h }));
              }
              break;
            }
            case "endpoint":
              mapLayer(d.layer.id, (l) =>
                l.type === "arrow" || l.type === "line" ? (d.which === 1 ? { ...l, x1: pt.x, y1: pt.y } : { ...l, x2: pt.x, y2: pt.y }) : l
              );
              break;
            case "create":
              mapLayer(d.id, (l) => {
                if (l.type === "rect" || l.type === "ellipse" || l.type === "highlight" || l.type === "redact" || l.type === "pixelate" || l.type === "blur") {
                  let dx = pt.x - d.start.x;
                  let dy = pt.y - d.start.y;
                  if (e.shiftKey) {
                    const s = Math.max(Math.abs(dx), Math.abs(dy));
                    dx = Math.sign(dx || 1) * s;
                    dy = Math.sign(dy || 1) * s;
                  }
                  return { ...l, x: dx < 0 ? d.start.x + dx : d.start.x, y: dy < 0 ? d.start.y + dy : d.start.y, w: Math.abs(dx), h: Math.abs(dy) };
                }
                if (l.type === "arrow" || l.type === "line") {
                  let x2 = pt.x;
                  let y2 = pt.y;
                  if (e.shiftKey) {
                    const ang = Math.round(Math.atan2(pt.y - d.start.y, pt.x - d.start.x) / (Math.PI / 4)) * (Math.PI / 4);
                    const len = Math.hypot(pt.x - d.start.x, pt.y - d.start.y);
                    x2 = d.start.x + len * Math.cos(ang);
                    y2 = d.start.y + len * Math.sin(ang);
                  }
                  return { ...l, x2, y2 };
                }
                return l;
              });
              break;
            case "stroke":
              mapLayer(d.layerId, (l) => {
                if (l.type !== "drawing") return l;
                const strokes = [...l.strokes];
                const last = strokes[strokes.length - 1];
                const lx = last.points[last.points.length - 2];
                const ly = last.points[last.points.length - 1];
                if (Math.hypot(pt.x - lx, pt.y - ly) < 1.5 / view.zoom) return l;
                strokes[strokes.length - 1] = { ...last, points: [...last.points, pt.x, pt.y] };
                return { ...l, strokes };
              });
              break;
            case "crop": {
              const r = { ...d.rect };
              const dx = pt.x - d.start.x;
              const dy = pt.y - d.start.y;
              if (d.handle === "move") {
                r.x = Math.min(Math.max(0, r.x + dx), fullSize.w - r.w);
                r.y = Math.min(Math.max(0, r.y + dy), fullSize.h - r.h);
              } else {
                let x0 = r.x;
                let y0 = r.y;
                let x1 = r.x + r.w;
                let y1 = r.y + r.h;
                if (d.handle.includes("w")) x0 = Math.min(x1 - 16, Math.max(0, x0 + dx));
                if (d.handle.includes("e")) x1 = Math.max(x0 + 16, Math.min(fullSize.w, x1 + dx));
                if (d.handle.includes("n")) y0 = Math.min(y1 - 16, Math.max(0, y0 + dy));
                if (d.handle.includes("s")) y1 = Math.max(y0 + 16, Math.min(fullSize.h, y1 + dy));
                if (cropAspect) {
                  let nw = x1 - x0;
                  let nh = y1 - y0;
                  if (d.handle === "n" || d.handle === "s") nw = nh * cropAspect;
                  else nh = nw / cropAspect;
                  if (nh > fullSize.h) {
                    nh = fullSize.h;
                    nw = nh * cropAspect;
                  }
                  if (nw > fullSize.w) {
                    nw = fullSize.w;
                    nh = nw / cropAspect;
                  }
                  if (d.handle.includes("w")) x0 = x1 - nw;
                  else x1 = x0 + nw;
                  if (d.handle.includes("n")) y0 = y1 - nh;
                  else y1 = y0 + nh;
                  if (x0 < 0) {
                    x0 = 0;
                    x1 = nw;
                  }
                  if (y0 < 0) {
                    y0 = 0;
                    y1 = nh;
                  }
                  if (x1 > fullSize.w) {
                    x1 = fullSize.w;
                    x0 = fullSize.w - nw;
                  }
                  if (y1 > fullSize.h) {
                    y1 = fullSize.h;
                    y0 = fullSize.h - nh;
                  }
                }
                r.x = x0;
                r.y = y0;
                r.w = x1 - x0;
                r.h = y1 - y0;
              }
              const cur = docRef.current;
              const isFull = r.x <= 0.5 && r.y <= 0.5 && Math.abs(r.w - fullSize.w) < 1 && Math.abs(r.h - fullSize.h) < 1;
              onChange(
                { ...cur, geometry: { ...cur.geometry, crop: isFull ? null : { x: r.x / fullSize.w, y: r.y / fullSize.h, w: r.w / fullSize.w, h: r.h / fullSize.h } } },
                false
              );
              break;
            }
          }
        }}
        onPointerUp={endPointer}
        onPointerCancel={endPointer}
        onDoubleClick={(e) => {
          if (tool !== "select") return;
          const pt = toDocCoords(e);
          const hit = hitTest(doc.layers, pt.x, pt.y, 6 / view.zoom);
          if (hit?.type === "text") onCreated(hit);
        }}
        role="img"
        aria-label="Image canvas. Use the tool rail to choose a tool; arrow keys nudge the selected layer."
      />
    </div>
  );
}
