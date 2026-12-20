import type { AnyCanvas, AnyCtx2D } from "./core";

export interface LayerBase {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  opacity: number;
  rotation: number;
}

export interface TextLayer extends LayerBase {
  type: "text";
  x: number;
  y: number;
  text: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  italic: boolean;
  color: string;
  align: "left" | "center" | "right";
  background: string | null;
  stroke: string | null;
  shadow: boolean;
}

export interface ShapeLayer extends LayerBase {
  type: "rect" | "ellipse";
  x: number;
  y: number;
  w: number;
  h: number;
  fill: string | null;
  stroke: string | null;
  strokeWidth: number;
  radius: number;
}

export interface LineLayer extends LayerBase {
  type: "arrow" | "line";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  width: number;
}

export interface DrawingStroke {
  points: number[];
  color: string;
  width: number;
  erase?: boolean;
}

export interface DrawingLayer extends LayerBase {
  type: "drawing";
  strokes: DrawingStroke[];
}

export interface ImageLayer extends LayerBase {
  type: "image";
  x: number;
  y: number;
  w: number;
  h: number;
  assetId: string;
}

export interface EffectBoxLayer extends LayerBase {
  type: "highlight" | "redact" | "pixelate" | "blur";
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  block: number;
}

export type EditorLayer = TextLayer | ShapeLayer | LineLayer | DrawingLayer | ImageLayer | EffectBoxLayer;

export const FONT_STACKS = [
  { label: "Sans", value: 'ui-sans-serif, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif' },
  { label: "Serif", value: 'ui-serif, Georgia, "Times New Roman", serif' },
  { label: "Mono", value: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace' },
  { label: "Rounded", value: 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", sans-serif' },
  { label: "Condensed", value: '"Arial Narrow", "Roboto Condensed", "Helvetica Neue", sans-serif' },
  { label: "Handwritten", value: '"Bradley Hand", "Segoe Print", "Comic Sans MS", cursive' },
];

export const LAYER_TYPE_LABEL: Record<EditorLayer["type"], string> = {
  text: "Text",
  rect: "Rectangle",
  ellipse: "Ellipse",
  arrow: "Arrow",
  line: "Line",
  drawing: "Drawing",
  image: "Image",
  redact: "Redaction",
  pixelate: "Pixelate",
  blur: "Blur",
  highlight: "Highlight",
};

const cssFont = (l: TextLayer) => `${l.italic ? "italic " : ""}${l.fontWeight} ${l.fontSize}px ${l.fontFamily}`;

let measureCtx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null = null;

export function textBox(l: TextLayer) {
  const ctx =
    measureCtx ??
    (measureCtx =
      typeof OffscreenCanvas !== "undefined"
        ? new OffscreenCanvas(1, 1).getContext("2d")
        : document.createElement("canvas").getContext("2d"))!;
  ctx.font = cssFont(l);
  const lines = l.text.split("\n");
  const maxW = Math.max(1, ...lines.map((line) => ctx.measureText(line || " ").width));
  const pad = l.background ? 0.3 * l.fontSize : 0;
  const h = lines.length * l.fontSize * 1.2;
  const x = l.align === "center" ? l.x - maxW / 2 : l.align === "right" ? l.x - maxW : l.x;
  return { x: x - pad, y: l.y - pad, w: maxW + 2 * pad, h: h + 2 * pad };
}

export function layerBounds(l: EditorLayer): { x: number; y: number; w: number; h: number } {
  switch (l.type) {
    case "text":
      return textBox(l);
    case "arrow":
    case "line": {
      const pad = 2 * l.width;
      return {
        x: Math.min(l.x1, l.x2) - pad,
        y: Math.min(l.y1, l.y2) - pad,
        w: Math.abs(l.x2 - l.x1) + 2 * pad,
        h: Math.abs(l.y2 - l.y1) + 2 * pad,
      };
    }
    case "drawing": {
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const s of l.strokes) {
        for (let i = 0; i < s.points.length; i += 2) {
          minX = Math.min(minX, s.points[i] - s.width);
          minY = Math.min(minY, s.points[i + 1] - s.width);
          maxX = Math.max(maxX, s.points[i] + s.width);
          maxY = Math.max(maxY, s.points[i + 1] + s.width);
        }
      }
      return Number.isFinite(minX) ? { x: minX, y: minY, w: maxX - minX, h: maxY - minY } : { x: 0, y: 0, w: 0, h: 0 };
    }
    default:
      return { x: Math.min(l.x, l.x + l.w), y: Math.min(l.y, l.y + l.h), w: Math.abs(l.w), h: Math.abs(l.h) };
  }
}

export function roundRect(ctx: AnyCtx2D, x: number, y: number, w: number, h: number, radius: number) {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function makeScratchCanvas(w: number, h: number): AnyCanvas {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(Math.max(1, w), Math.max(1, h));
  const c = document.createElement("canvas");
  c.width = Math.max(1, w);
  c.height = Math.max(1, h);
  return c;
}

function withRotation(ctx: AnyCtx2D, layer: EditorLayer, fn: () => void) {
  if (!layer.rotation || layer.type === "drawing" || layer.type === "arrow" || layer.type === "line") {
    fn();
    return;
  }
  const b = layerBounds(layer);
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((layer.rotation * Math.PI) / 180);
  ctx.translate(-cx, -cy);
  fn();
  ctx.restore();
}

export function drawLayers(
  ctx: AnyCtx2D,
  layers: EditorLayer[],
  env: { assets: Map<string, CanvasImageSource>; base?: CanvasImageSource | null; width: number; height: number }
) {
  for (const layer of layers) {
    if (!layer.visible) continue;
    ctx.save();
    ctx.globalAlpha = layer.opacity;
    switch (layer.type) {
      case "text":
        withRotation(ctx, layer, () => {
          ctx.font = cssFont(layer);
          ctx.textBaseline = "top";
          ctx.textAlign = layer.align;
          const lines = layer.text.split("\n");
          if (layer.background) {
            const box = textBox(layer);
            ctx.fillStyle = layer.background;
            roundRect(ctx, box.x, box.y, box.w, box.h, 0.2 * layer.fontSize);
            ctx.fill();
          }
          if (layer.shadow) {
            ctx.shadowColor = "rgba(0,0,0,0.5)";
            ctx.shadowBlur = 0.25 * layer.fontSize;
            ctx.shadowOffsetY = 0.06 * layer.fontSize;
          }
          lines.forEach((line, i) => {
            const ty = layer.y + i * layer.fontSize * 1.2 + 0.08 * layer.fontSize;
            if (layer.stroke) {
              ctx.lineJoin = "round";
              ctx.lineWidth = Math.max(1, layer.fontSize / 10);
              ctx.strokeStyle = layer.stroke;
              ctx.strokeText(line, layer.x, ty);
            }
            ctx.fillStyle = layer.color;
            ctx.fillText(line, layer.x, ty);
          });
        });
        break;
      case "rect":
      case "ellipse":
        withRotation(ctx, layer, () => {
          const b = layerBounds(layer);
          ctx.beginPath();
          if (layer.type === "rect") roundRect(ctx, b.x, b.y, b.w, b.h, Math.min(layer.radius, b.w / 2, b.h / 2));
          else ctx.ellipse(b.x + b.w / 2, b.y + b.h / 2, b.w / 2, b.h / 2, 0, 0, 2 * Math.PI);
          if (layer.fill) {
            ctx.fillStyle = layer.fill;
            ctx.fill();
          }
          if (layer.stroke && layer.strokeWidth > 0) {
            ctx.lineWidth = layer.strokeWidth;
            ctx.strokeStyle = layer.stroke;
            ctx.stroke();
          }
        });
        break;
      case "arrow":
      case "line": {
        ctx.strokeStyle = layer.color;
        ctx.fillStyle = layer.color;
        ctx.lineWidth = layer.width;
        ctx.lineCap = "round";
        const angle = Math.atan2(layer.y2 - layer.y1, layer.x2 - layer.x1);
        const trim = layer.type === "arrow" ? 0.8 * Math.max(10, 4 * layer.width) : 0;
        ctx.beginPath();
        ctx.moveTo(layer.x1, layer.y1);
        ctx.lineTo(layer.x2 - trim * Math.cos(angle), layer.y2 - trim * Math.sin(angle));
        ctx.stroke();
        if (layer.type === "arrow") {
          const headLen = Math.max(10, 4 * layer.width);
          ctx.beginPath();
          ctx.moveTo(layer.x2, layer.y2);
          ctx.lineTo(layer.x2 - headLen * Math.cos(angle - Math.PI / 7), layer.y2 - headLen * Math.sin(angle - Math.PI / 7));
          ctx.lineTo(layer.x2 - headLen * Math.cos(angle + Math.PI / 7), layer.y2 - headLen * Math.sin(angle + Math.PI / 7));
          ctx.closePath();
          ctx.fill();
        }
        break;
      }
      case "drawing": {
        const b = layerBounds(layer);
        if (b.w <= 0 || b.h <= 0) break;
        const bx = Math.floor(b.x);
        const by = Math.floor(b.y);
        const c = makeScratchCanvas(Math.ceil(b.w) + 2, Math.ceil(b.h) + 2);
        const dctx = c.getContext("2d") as AnyCtx2D;
        dctx.translate(-bx, -by);
        dctx.lineCap = "round";
        dctx.lineJoin = "round";
        for (const s of layer.strokes) {
          dctx.globalCompositeOperation = s.erase ? "destination-out" : "source-over";
          dctx.strokeStyle = s.color;
          dctx.fillStyle = s.color;
          dctx.lineWidth = s.width;
          const pts = s.points;
          dctx.beginPath();
          if (pts.length === 2) {
            dctx.arc(pts[0], pts[1], s.width / 2, 0, 2 * Math.PI);
            dctx.fill();
            continue;
          }
          dctx.moveTo(pts[0], pts[1]);
          for (let i = 2; i < pts.length - 2; i += 2) {
            dctx.quadraticCurveTo(pts[i], pts[i + 1], (pts[i] + pts[i + 2]) / 2, (pts[i + 1] + pts[i + 3]) / 2);
          }
          dctx.lineTo(pts[pts.length - 2], pts[pts.length - 1]);
          dctx.stroke();
        }
        ctx.drawImage(c, bx, by);
        break;
      }
      case "image": {
        const img = env.assets.get(layer.assetId);
        if (!img) break;
        withRotation(ctx, layer, () => {
          const b = layerBounds(layer);
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(img, b.x, b.y, b.w, b.h);
        });
        break;
      }
      case "highlight": {
        const b = layerBounds(layer);
        ctx.globalCompositeOperation = "multiply";
        ctx.fillStyle = layer.color;
        ctx.globalAlpha = 0.55 * layer.opacity;
        roundRect(ctx, b.x, b.y, b.w, b.h, 3);
        ctx.fill();
        break;
      }
      case "redact": {
        const b = layerBounds(layer);
        ctx.fillStyle = layer.color;
        ctx.fillRect(b.x, b.y, b.w, b.h);
        break;
      }
      case "pixelate": {
        const b = layerBounds(layer);
        if (!env.base || b.w < 1 || b.h < 1) break;
        const block = Math.max(2, layer.block);
        const sw = Math.max(1, Math.round(b.w / block));
        const sh = Math.max(1, Math.round(b.h / block));
        const tiny = makeScratchCanvas(sw, sh);
        const tctx = tiny.getContext("2d") as AnyCtx2D;
        tctx.imageSmoothingEnabled = true;
        tctx.drawImage(env.base, b.x, b.y, b.w, b.h, 0, 0, sw, sh);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(tiny, 0, 0, sw, sh, b.x, b.y, b.w, b.h);
        break;
      }
      case "blur": {
        const b = layerBounds(layer);
        if (!env.base || b.w < 1 || b.h < 1) break;
        const rad = Math.max(4, layer.block);
        const pad = 2 * rad;
        const sx = Math.max(0, b.x - pad);
        const sy = Math.max(0, b.y - pad);
        const ex = Math.min(env.width, b.x + b.w + pad);
        const ey = Math.min(env.height, b.y + b.h + pad);
        const sw = Math.max(1, ex - sx);
        const sh = Math.max(1, ey - sy);
        const mw = Math.max(1, Math.round(sw / rad));
        const mh = Math.max(1, Math.round(sh / rad));
        const up = makeScratchCanvas(Math.max(1, 4 * mw), Math.max(1, 4 * mh));
        const uctx = up.getContext("2d") as AnyCtx2D;
        const down = makeScratchCanvas(mw, mh);
        const dctx = down.getContext("2d") as AnyCtx2D;
        dctx.imageSmoothingEnabled = true;
        dctx.imageSmoothingQuality = "high";
        dctx.drawImage(env.base, sx, sy, sw, sh, 0, 0, mw, mh);
        uctx.imageSmoothingEnabled = true;
        uctx.imageSmoothingQuality = "high";
        uctx.drawImage(down, 0, 0, up.width, up.height);
        ctx.save();
        ctx.beginPath();
        ctx.rect(b.x, b.y, b.w, b.h);
        ctx.clip();
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(up, sx, sy, sw, sh);
        ctx.restore();
        break;
      }
    }
    ctx.restore();
  }
}

function pointToSegDist(px: number, py: number, x1: number, y1: number, x2: number, y2: number) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export function hitTest(layers: EditorLayer[], x: number, y: number, tol: number): EditorLayer | null {
  for (let i = layers.length - 1; i >= 0; i--) {
    const l = layers[i];
    if (!l.visible || l.locked) continue;
    if (l.type === "arrow" || l.type === "line") {
      if (pointToSegDist(x, y, l.x1, l.y1, l.x2, l.y2) <= l.width / 2 + tol) return l;
      continue;
    }
    if (l.type === "drawing") {
      for (const s of l.strokes) {
        if (s.erase) continue;
        for (let k = 0; k + 3 < s.points.length; k += 2) {
          if (pointToSegDist(x, y, s.points[k], s.points[k + 1], s.points[k + 2], s.points[k + 3]) <= s.width / 2 + tol) return l;
        }
      }
      continue;
    }
    const b = layerBounds(l);
    let tx = x;
    let ty = y;
    if (l.rotation) {
      const cx = b.x + b.w / 2;
      const cy = b.y + b.h / 2;
      const rad = (-l.rotation * Math.PI) / 180;
      tx = cx + (x - cx) * Math.cos(rad) - (y - cy) * Math.sin(rad);
      ty = cy + (x - cx) * Math.sin(rad) + (y - cy) * Math.cos(rad);
    }
    if (tx >= b.x - tol && tx <= b.x + b.w + tol && ty >= b.y - tol && ty <= b.y + b.h + tol) return l;
  }
  return null;
}

export const newId = (prefix = "l") => `${prefix}-${Math.random().toString(36).slice(2, 9)}`;

export function translateLayer<T extends EditorLayer>(l: T, dx: number, dy: number): T {
  if (l.type === "arrow" || l.type === "line") {
    return { ...l, x1: l.x1 + dx, y1: l.y1 + dy, x2: l.x2 + dx, y2: l.y2 + dy };
  }
  if (l.type === "drawing") {
    return { ...l, strokes: l.strokes.map((s) => ({ ...s, points: s.points.map((v, idx) => v + (idx % 2 ? dy : dx)) })) };
  }
  const pos = l as Extract<EditorLayer, { x: number; y: number }>;
  return { ...pos, x: pos.x + dx, y: pos.y + dy } as T;
}
