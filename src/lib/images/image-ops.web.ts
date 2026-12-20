import { withTransfer } from "@/lib/workers/transfer";
import type { WorkerContext } from "@/lib/workers/expose";
import { FILTERS } from "./adjustments";
import { composeOps } from "./compose";
import { ImageError, assertCanvasSize, canvasToBlob, decodeImage, fitWithin, resizeCanvas, type AnyCanvas } from "./core";
import { outputSize, renderBase, renderDocument, type PhotoDocument } from "./document";

const previewCache = new Map<string, { canvas: AnyCanvas; fullW: number; fullH: number }>();

const toBitmapIfPossible = (canvas: AnyCanvas) =>
  "transferToImageBitmap" in canvas ? canvas.transferToImageBitmap() : canvas;

export const imageOps = {
  ...composeOps,

  async probe({ file }: { file: Blob }) {
    const bmp = await decodeImage(file);
    const dims = { width: bmp.width, height: bmp.height };
    bmp.close();
    return dims;
  },

  async process(args: {
    file: Blob;
    format: string;
    quality?: number;
    background?: string;
    width?: number;
    height?: number;
    scale?: number;
    maxSide?: number;
  }) {
    const bmp = await decodeImage(args.file);
    try {
      let w = bmp.width;
      let h = bmp.height;
      if (args.width && args.height) {
        w = args.width;
        h = args.height;
      } else if (args.scale) {
        w = bmp.width * args.scale;
        h = bmp.height * args.scale;
      }
      if (args.maxSide && Math.max(w, h) > args.maxSide) {
        ({ w, h } = fitWithin(w, h, args.maxSide));
      }
      w = Math.max(1, Math.round(w));
      h = Math.max(1, Math.round(h));
      assertCanvasSize(w, h);
      const bg = args.format === "image/jpeg" ? (args.background ?? "#ffffff") : args.background;
      const canvas = resizeCanvas(bmp, w, h, bg);
      return {
        blob: await canvasToBlob(canvas, args.format, args.quality),
        width: w,
        height: h,
        sourceWidth: bmp.width,
        sourceHeight: bmp.height,
      };
    } finally {
      bmp.close();
    }
  },

  async setPreview({ key, file, maxSide }: { key: string; file: Blob; maxSide: number }) {
    const bmp = await decodeImage(file);
    const fit = fitWithin(bmp.width, bmp.height, maxSide);
    const canvas = resizeCanvas(bmp, fit.w, fit.h);
    previewCache.set(key, { canvas, fullW: bmp.width, fullH: bmp.height });
    const info = { width: bmp.width, height: bmp.height, previewW: fit.w, previewH: fit.h, scale: fit.scale };
    bmp.close();
    return info;
  },

  renderPreview({ key, doc }: { key: string; doc: PhotoDocument }) {
    const entry = previewCache.get(key);
    if (!entry) throw new ImageError("The preview is no longer available. Reopen the image.", "decode");
    const scale = entry.canvas.width / entry.fullW;
    const bitmap = toBitmapIfPossible(renderBase(entry.canvas, entry.canvas.width, entry.canvas.height, doc, scale, entry.fullW, entry.fullH));
    return withTransfer({ bitmap, scale }, bitmap instanceof ImageBitmap ? [bitmap] : []);
  },

  filterThumbs({ key, doc, size }: { key: string; doc: PhotoDocument; size: number }) {
    const entry = previewCache.get(key);
    if (!entry) return withTransfer([], []);
    const fit = fitWithin(entry.canvas.width, entry.canvas.height, size);
    const thumbSrc = resizeCanvas(entry.canvas, fit.w, fit.h);
    const scale = fit.w / entry.fullW;
    const out = Object.keys(FILTERS).map((id) => ({
      id,
      bitmap: toBitmapIfPossible(renderBase(thumbSrc, thumbSrc.width, thumbSrc.height, { ...doc, filter: id, filterAmount: 100 }, scale, entry.fullW, entry.fullH)),
    }));
    return withTransfer(
      out,
      out.map((item) => item.bitmap).filter((b): b is ImageBitmap => b instanceof ImageBitmap)
    );
  },

  release({ key }: { key: string }) {
    previewCache.delete(key);
  },

  async exportDoc(
    {
      file,
      doc,
      assets,
      format,
      quality,
      width,
      height,
      background,
    }: {
      file: Blob;
      doc: PhotoDocument;
      assets: Record<string, Blob>;
      format: string;
      quality?: number;
      width?: number;
      height?: number;
      background?: string | null;
    },
    ctx?: WorkerContext
  ) {
    ctx?.progress(1, 4, "Decoding full-resolution image…");
    const mainBmp = await decodeImage(file);
    const decodedAssets = new Map<string, ImageBitmap>();
    try {
      for (const [id, blob] of Object.entries(assets)) decodedAssets.set(id, await decodeImage(blob));
      ctx?.check();
      ctx?.progress(2, 4, "Applying edits…");
      const outSz = outputSize(doc);
      const rendered = renderDocument(mainBmp, mainBmp.width, mainBmp.height, doc, {
        scale: 1,
        assets: decodedAssets,
        background: format === "image/jpeg" ? (background ?? "#ffffff") : (background ?? null),
        outW: width ?? outSz.w,
        outH: height ?? outSz.h,
      });
      ctx?.check();
      ctx?.progress(3, 4, "Encoding…");
      return { blob: await canvasToBlob(rendered, format, quality), width: rendered.width, height: rendered.height };
    } finally {
      mainBmp.close();
      decodedAssets.forEach((bmp) => bmp.close());
    }
  },

  async thumbnail({ file, doc, assets }: { file: Blob; doc: PhotoDocument; assets: Record<string, Blob> }) {
    const mainBmp = await decodeImage(file);
    const decodedAssets = new Map<string, ImageBitmap>();
    try {
      for (const [id, blob] of Object.entries(assets)) decodedAssets.set(id, await decodeImage(blob));
      const scale = Math.min(1, 480 / Math.max(doc.source.width, doc.source.height));
      const scaled = resizeCanvas(mainBmp, Math.round(mainBmp.width * scale), Math.round(mainBmp.height * scale));
      const thumb = renderDocument(scaled, scaled.width, scaled.height, doc, { scale, assets: decodedAssets, background: "#1a1b1f" });
      return await canvasToBlob(thumb, "image/jpeg", 0.8);
    } finally {
      mainBmp.close();
      decodedAssets.forEach((bmp) => bmp.close());
    }
  },
};
