import { DEFAULT_ADJUSTMENTS, applyPipeline, type Adjustments } from "./adjustments";
import { assertCanvasSize, createCanvas, ctx2d, resizeCanvas, type AnyCanvas } from "./core";
import { DEFAULT_GEOMETRY, cropRect, drawTransformed, hasPerspective, transformedSize, warpPerspective, type Geometry } from "./geometry";
import { drawLayers, roundRect, type EditorLayer } from "./layers";

export interface FrameSpec {
  style: "none" | "border" | "polaroid";
  color: string;
  width: number;
  radius: number;
}

export const DEFAULT_FRAME: FrameSpec = { style: "none", color: "#ffffff", width: 4, radius: 0 };

export interface PhotoDocument {
  version: 1;
  source: { width: number; height: number; name?: string; type?: string };
  geometry: Geometry;
  adjust: Adjustments;
  filter: string;
  filterAmount: number;
  layers: EditorLayer[];
  frame: FrameSpec;
}

export function newDoc(source: PhotoDocument["source"]): PhotoDocument {
  return {
    version: 1,
    source,
    geometry: DEFAULT_GEOMETRY,
    adjust: DEFAULT_ADJUSTMENTS,
    filter: "original",
    filterAmount: 100,
    layers: [],
    frame: DEFAULT_FRAME,
  };
}

export function frameInsets(frame: FrameSpec, w: number, h: number) {
  if (frame.style === "none") return { top: 0, right: 0, bottom: 0, left: 0 };
  const px = Math.round((Math.min(w, h) * frame.width) / 100);
  return frame.style === "polaroid" ? { top: px, right: px, bottom: Math.round(3.6 * px), left: px } : { top: px, right: px, bottom: px, left: px };
}

export function outputSize(doc: PhotoDocument) {
  const c = cropRect(doc.source.width, doc.source.height, doc.geometry);
  const f = frameInsets(doc.frame, c.w, c.h);
  return { w: c.w + f.left + f.right, h: c.h + f.top + f.bottom };
}

export function renderBase(
  img: CanvasImageSource,
  srcW: number,
  srcH: number,
  doc: PhotoDocument,
  scale: number,
  fullW: number,
  fullH: number
): AnyCanvas {
  const size = transformedSize(fullW, fullH, doc.geometry);
  const w = Math.max(1, Math.round(size.w * scale));
  const h = Math.max(1, Math.round(size.h * scale));
  assertCanvasSize(w, h);
  const canvas = createCanvas(w, h);
  const ctx = ctx2d(canvas, { willReadFrequently: true });
  drawTransformed(ctx, img, srcW, srcH, doc.geometry, w / transformedSize(srcW, srcH, doc.geometry).w);
  const crop = cropRect(fullW, fullH, doc.geometry);
  const focus = { x: crop.x * scale, y: crop.y * scale, w: crop.w * scale, h: crop.h * scale };

  if (hasPerspective(doc.geometry) || (doc.filter !== "original" && doc.filterAmount !== 0) || Object.values(doc.adjust).some((v) => v !== 0)) {
    let data: Uint8ClampedArray<ArrayBuffer> = new Uint8ClampedArray(ctx.getImageData(0, 0, w, h).data.buffer);
    if (hasPerspective(doc.geometry)) data = warpPerspective(data, w, h, doc.geometry.perspectiveX, doc.geometry.perspectiveY);
    applyPipeline(data, w, h, { adjust: doc.adjust, filter: doc.filter, filterAmount: doc.filterAmount, scale, focus });
    ctx.putImageData(new ImageData(data, w, h), 0, 0);
  }
  return canvas;
}

export function renderDocument(
  img: CanvasImageSource,
  srcW: number,
  srcH: number,
  doc: PhotoDocument,
  opts: { scale: number; assets: Map<string, CanvasImageSource>; background?: string | null; outW?: number; outH?: number }
): AnyCanvas {
  const base = renderBase(img, srcW, srcH, doc, opts.scale, doc.source.width, doc.source.height);
  const bctx = ctx2d(base);
  if (doc.layers.length) {
    bctx.save();
    bctx.scale(opts.scale, opts.scale);
    drawLayers(bctx, doc.layers, { assets: opts.assets, base, width: base.width / opts.scale, height: base.height / opts.scale });
    bctx.restore();
  }

  const crop = cropRect(doc.source.width, doc.source.height, doc.geometry);
  const cw = Math.max(1, Math.round(crop.w * opts.scale));
  const ch = Math.max(1, Math.round(crop.h * opts.scale));
  const f = frameInsets(doc.frame, cw, ch);
  const ow = cw + f.left + f.right;
  const oh = ch + f.top + f.bottom;
  assertCanvasSize(ow, oh);

  const out = createCanvas(ow, oh);
  const octx = ctx2d(out);
  if (opts.background) {
    octx.fillStyle = opts.background;
    octx.fillRect(0, 0, ow, oh);
  }
  const rad = (Math.min(cw, ch) * doc.frame.radius) / 100;
  if (doc.frame.style !== "none") {
    octx.fillStyle = doc.frame.color;
    if (rad > 0) {
      roundRect(octx, 0, 0, ow, oh, rad + Math.min(f.left, f.top));
      octx.fill();
    } else {
      octx.fillRect(0, 0, ow, oh);
    }
  }
  octx.save();
  if (rad > 0) {
    roundRect(octx, f.left, f.top, cw, ch, rad);
    octx.clip();
  }
  octx.drawImage(base, Math.round(crop.x * opts.scale), Math.round(crop.y * opts.scale), cw, ch, f.left, f.top, cw, ch);
  octx.restore();

  if (opts.outW && opts.outH && (opts.outW !== out.width || opts.outH !== out.height)) {
    return resizeCanvas(out, opts.outW, opts.outH, opts.background ?? undefined);
  }
  return out;
}
