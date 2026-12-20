export type AnyCanvas = HTMLCanvasElement | OffscreenCanvas;
export type AnyCtx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export class ImageError extends Error {
  code: string;
  constructor(message: string, code: string) {
    super(message);
    this.code = code;
  }
}

export const FORMATS = {
  "image/png": { label: "PNG", ext: "png", lossy: false, alpha: true },
  "image/jpeg": { label: "JPEG", ext: "jpg", lossy: true, alpha: false },
  "image/webp": { label: "WebP", ext: "webp", lossy: true, alpha: true },
  "image/avif": { label: "AVIF", ext: "avif", lossy: true, alpha: true },
} as const;

export type ImageMime = keyof typeof FORMATS;

export function createCanvas(w: number, h: number): AnyCanvas {
  const width = Math.max(1, Math.round(w));
  const height = Math.max(1, Math.round(h));
  if (typeof OffscreenCanvas !== "undefined" && "convertToBlob" in OffscreenCanvas.prototype) {
    return new OffscreenCanvas(width, height);
  }
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  return c;
}

export function ctx2d(canvas: AnyCanvas, attrs?: CanvasRenderingContext2DSettings): AnyCtx2D {
  const ctx = canvas.getContext("2d", attrs) as AnyCtx2D | null;
  if (!ctx) throw new ImageError("A canvas could not be created. The image may be too large for this browser.", "too-large");
  return ctx;
}

export async function decodeImage(blob: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(blob, { imageOrientation: "from-image" });
  } catch {
    throw new ImageError("This image could not be decoded.", "decode");
  }
}

export async function canvasToBlob(canvas: AnyCanvas, type: string, quality?: number): Promise<Blob> {
  const blob =
    "convertToBlob" in canvas
      ? await canvas.convertToBlob({ type, quality })
      : await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
  if (!blob) throw new ImageError("The image could not be encoded.", "encode");
  if (blob.type !== type) {
    throw new ImageError(`This browser cannot encode ${type.replace("image/", "").toUpperCase()} images.`, "unsupported-format");
  }
  return blob;
}

export function assertCanvasSize(w: number, h: number) {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  const isSafari = /Safari/.test(ua) && !/Chrome|Chromium|Android/.test(ua);
  const maxPixels = /iPhone|iPad|iPod/.test(ua) ? 16e6 : isSafari ? 167e5 : 12e7;
  if (w * h > maxPixels || w > 32767 || h > 32767) {
    throw new ImageError(`The output (${Math.round(w)} × ${Math.round(h)}) is larger than this browser can render.`, "too-large");
  }
}

export function fitWithin(w: number, h: number, maxSide: number) {
  const scale = Math.min(1, maxSide / Math.max(w, h));
  return {
    w: Math.max(1, Math.round(w * scale)),
    h: Math.max(1, Math.round(h * scale)),
    scale,
  };
}

export function resizeCanvas(source: CanvasImageSource & { width: number; height: number }, targetW: number, targetH: number, bg?: string): AnyCanvas {
  let cur: CanvasImageSource = source;
  let cw = source.width;
  let ch = source.height;
  while (cw / 2 >= 1.0001 * targetW && ch / 2 >= 1.0001 * targetH) {
    const nw = Math.round(cw / 2);
    const nh = Math.round(ch / 2);
    const step = createCanvas(nw, nh);
    const sctx = ctx2d(step);
    sctx.imageSmoothingQuality = "high";
    sctx.drawImage(cur, 0, 0, nw, nh);
    cur = step;
    cw = nw;
    ch = nh;
  }
  const out = createCanvas(targetW, targetH);
  const ctx = ctx2d(out);
  if (bg) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, targetW, targetH);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(cur, 0, 0, targetW, targetH);
  return out;
}
