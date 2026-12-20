import { assertCanvasSize, canvasToBlob, createCanvas, ctx2d, decodeImage, fitWithin, resizeCanvas, type AnyCtx2D } from "./core";
import { extractPalette, gridTiles } from "./meta";
import type { WorkerContext } from "@/lib/workers/expose";

const SANS_STACK = '"Inter Variable", "Helvetica Neue", Arial, sans-serif';

export interface WatermarkOpts {
  text: string;
  size: number;
  opacity: number;
  color: string;
  weight: number | string;
  angle: number;
  position: "tile" | "center" | "top-left" | "top-right" | "bottom-left" | "bottom-right";
  shadow?: boolean;
}

export function drawWatermark(ctx: AnyCtx2D, w: number, h: number, opts: WatermarkOpts) {
  if (!opts.text.trim()) return;
  const px = Math.max(8, Math.round(Math.min(w, h) * opts.size));
  ctx.save();
  ctx.globalAlpha = opts.opacity;
  ctx.fillStyle = opts.color;
  ctx.font = `${opts.weight} ${px}px ${SANS_STACK}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  if (opts.shadow) {
    ctx.shadowColor = "rgba(0,0,0,0.45)";
    ctx.shadowBlur = 0.15 * px;
    ctx.shadowOffsetY = 0.04 * px;
  }

  const textW = ctx.measureText(opts.text).width;
  const pad = Math.round(0.035 * Math.min(w, h));
  const rad = (opts.angle * Math.PI) / 180;

  if (opts.position === "tile") {
    const stepX = textW + 2.5 * px;
    const stepY = 3 * px;
    ctx.translate(w / 2, h / 2);
    ctx.rotate(rad);
    const diag = Math.hypot(w, h);
    for (let y = -diag; y < diag; y += stepY) {
      const stagger = (y / stepY) % 2 ? stepX / 2 : 0;
      for (let x = -diag + stagger; x < diag; x += stepX) ctx.fillText(opts.text, x, y);
    }
  } else if (opts.position === "center") {
    ctx.translate(w / 2, h / 2);
    ctx.rotate(rad);
    ctx.fillText(opts.text, 0, 0);
  } else {
    const right = opts.position.endsWith("right");
    const bottom = opts.position.startsWith("bottom");
    ctx.textAlign = right ? "right" : "left";
    ctx.fillText(opts.text, right ? w - pad : pad, bottom ? h - pad - px / 2 : pad + px / 2);
  }
  ctx.restore();
}

function isDarkHex(hex: string): boolean {
  const m = hex.match(/^#([0-9a-f]{6})$/i);
  if (!m) return false;
  const n = parseInt(m[1], 16);
  return (((n >> 16) * 0.299 + ((n >> 8) & 255) * 0.587 + (255 & n) * 0.114) / 255) < 0.5;
}

function truncateText(ctx: AnyCtx2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ctx.measureText(text.slice(0, mid) + "…").width <= maxW) lo = mid;
    else hi = mid - 1;
  }
  return text.slice(0, lo) + "…";
}

export const composeOps = {
  async splitImage({ file, cols, rows, format, quality }: { file: Blob; cols: number; rows: number; format: string; quality?: number }, ctx?: WorkerContext) {
    const img = await decodeImage(file);
    try {
      const tiles = gridTiles(img.width, img.height, cols, rows);
      const out: Array<{ blob: Blob; row: number; col: number; w: number; h: number }> = [];
      for (const tile of tiles) {
        ctx?.check();
        const canvas = createCanvas(tile.w, tile.h);
        const c2d = ctx2d(canvas);
        if (format === "image/jpeg") {
          c2d.fillStyle = "#fff";
          c2d.fillRect(0, 0, tile.w, tile.h);
        }
        c2d.drawImage(img, tile.x, tile.y, tile.w, tile.h, 0, 0, tile.w, tile.h);
        out.push({ blob: await canvasToBlob(canvas, format, quality), row: tile.row, col: tile.col, w: tile.w, h: tile.h });
        ctx?.progress(out.length, tiles.length, `Tile ${out.length} of ${tiles.length}`);
      }
      return out;
    } finally {
      img.close();
    }
  },

  async combineImages(
    {
      files,
      direction,
      gap,
      background,
      align,
      matchSize,
      format,
      quality,
    }: {
      files: Blob[];
      direction: "horizontal" | "vertical";
      gap: number;
      background: string;
      align: "start" | "center" | "end";
      matchSize: boolean;
      format: string;
      quality?: number;
    },
    ctx?: WorkerContext
  ) {
    const bitmaps: ImageBitmap[] = [];
    for (const f of files) bitmaps.push(await decodeImage(f));
    try {
      const horiz = direction === "horizontal";
      const minSide = matchSize ? Math.min(...bitmaps.map((b) => (horiz ? b.height : b.width))) : 0;
      const dims = bitmaps.map((b) => {
        if (!matchSize) return { w: b.width, h: b.height };
        const scale = minSide / (horiz ? b.height : b.width);
        return { w: Math.round(b.width * scale), h: Math.round(b.height * scale) };
      });
      const totalW = horiz ? dims.reduce((s, d) => s + d.w, 0) + gap * (dims.length - 1) : Math.max(...dims.map((d) => d.w));
      const totalH = horiz ? Math.max(...dims.map((d) => d.h)) : dims.reduce((s, d) => s + d.h, 0) + gap * (dims.length - 1);
      assertCanvasSize(totalW, totalH);
      const canvas = createCanvas(totalW, totalH);
      const c2d = ctx2d(canvas);
      if (background !== "transparent" || format === "image/jpeg") {
        c2d.fillStyle = background === "transparent" ? "#ffffff" : background;
        c2d.fillRect(0, 0, totalW, totalH);
      }
      c2d.imageSmoothingQuality = "high";
      let offset = 0;
      bitmaps.forEach((bmp, i) => {
        const d = dims[i];
        const slack = horiz ? totalH - d.h : totalW - d.w;
        const cross = align === "start" ? 0 : align === "end" ? slack : slack / 2;
        if (horiz) c2d.drawImage(bmp, offset, cross, d.w, d.h);
        else c2d.drawImage(bmp, cross, offset, d.w, d.h);
        offset += (horiz ? d.w : d.h) + gap;
        ctx?.progress(i + 1, bitmaps.length);
      });
      return { blob: await canvasToBlob(canvas, format, quality), width: totalW, height: totalH };
    } finally {
      bitmaps.forEach((b) => b.close());
    }
  },

  async contactSheet(
    {
      files,
      names,
      cols,
      cell,
      gap,
      background,
      captions,
      title,
      format,
      quality,
    }: {
      files: Blob[];
      names: string[];
      cols: number;
      cell: number;
      gap: number;
      background: string;
      captions: boolean;
      title?: string;
      format: string;
      quality?: number;
    },
    ctx?: WorkerContext
  ) {
    const rows = Math.ceil(files.length / cols);
    const capH = captions ? Math.round(0.12 * cell) + 8 : 0;
    const titleH = title ? Math.round(0.3 * cell) + gap : 0;
    const w = cols * cell + (cols + 1) * gap;
    const h = rows * (cell + capH) + (rows + 1) * gap + titleH;
    assertCanvasSize(w, h);
    const canvas = createCanvas(w, h);
    const c2d = ctx2d(canvas);
    c2d.fillStyle = background;
    c2d.fillRect(0, 0, w, h);

    const dark = isDarkHex(background);
    if (title) {
      c2d.fillStyle = dark ? "#f5f2ea" : "#111111";
      c2d.font = `800 ${Math.round(0.16 * cell)}px ${SANS_STACK}`;
      c2d.textBaseline = "middle";
      c2d.fillText(title, gap, gap + titleH / 2 - gap / 2, w - 2 * gap);
    }

    for (let i = 0; i < files.length; i++) {
      ctx?.check();
      const x = gap + (i % cols) * (cell + gap);
      const y = titleH + gap + Math.floor(i / cols) * (cell + capH + gap);
      try {
        const bmp = await decodeImage(files[i]);
        const s = Math.min(cell / bmp.width, cell / bmp.height);
        const dw = bmp.width * s;
        const dh = bmp.height * s;
        c2d.imageSmoothingQuality = "high";
        const scaled = resizeCanvas(bmp, Math.max(1, Math.round(dw)), Math.max(1, Math.round(dh)));
        c2d.drawImage(scaled, x + (cell - dw) / 2, y + (cell - dh) / 2, dw, dh);
        bmp.close();
      } catch {
        c2d.fillStyle = dark ? "#333" : "#ddd";
        c2d.fillRect(x, y, cell, cell);
      }
      if (captions) {
        c2d.fillStyle = dark ? "#cfcac0" : "#333333";
        c2d.font = `500 ${Math.max(10, Math.round(0.075 * cell))}px ${SANS_STACK}`;
        c2d.textBaseline = "top";
        c2d.textAlign = "center";
        c2d.fillText(truncateText(c2d, names[i] ?? "", cell), x + cell / 2, y + cell + 4);
        c2d.textAlign = "left";
      }
      ctx?.progress(i + 1, files.length, `Image ${i + 1} of ${files.length}`);
    }

    return { blob: await canvasToBlob(canvas, format, quality), width: w, height: h };
  },

  async watermark({ file, opts, format, quality }: { file: Blob; opts: WatermarkOpts; format: string; quality?: number }) {
    const img = await decodeImage(file);
    try {
      const w = img.width;
      const h = img.height;
      const canvas = createCanvas(w, h);
      const c2d = ctx2d(canvas);
      if (format === "image/jpeg") {
        c2d.fillStyle = "#fff";
        c2d.fillRect(0, 0, w, h);
      }
      c2d.drawImage(img, 0, 0);
      drawWatermark(c2d, w, h, opts);
      return { blob: await canvasToBlob(canvas, format, quality), width: w, height: h };
    } finally {
      img.close();
    }
  },

  async diffImages({ a, b, threshold, maxSide }: { a: Blob; b: Blob; threshold: number; maxSide: number }) {
    const [bmpA, bmpB] = await Promise.all([decodeImage(a), decodeImage(b)]);
    try {
      const box = fitWithin(Math.max(bmpA.width, bmpB.width), Math.max(bmpA.height, bmpB.height), maxSide);
      const sample = (bmp: ImageBitmap) => {
        const c = createCanvas(box.w, box.h);
        const cx = ctx2d(c, { willReadFrequently: true });
        cx.drawImage(bmp, 0, 0, box.w, box.h);
        return cx.getImageData(0, 0, box.w, box.h).data;
      };
      const pxA = sample(bmpA);
      const pxB = sample(bmpB);
      const outCanvas = createCanvas(box.w, box.h);
      const octx = ctx2d(outCanvas);
      const imgData = octx.createImageData(box.w, box.h);
      let changed = 0;
      const cutoff = 3 * threshold * 255;

      for (let i = 0; i < pxA.length; i += 4) {
        const diff = Math.abs(pxA[i] - pxB[i]) + Math.abs(pxA[i + 1] - pxB[i + 1]) + Math.abs(pxA[i + 2] - pxB[i + 2]);
        const gray = (0.3 * pxA[i] + 0.59 * pxA[i + 1] + 0.11 * pxA[i + 2]) * 0.35 + 166;
        if (diff > cutoff) {
          changed++;
          imgData.data[i] = 255;
          imgData.data[i + 1] = 40;
          imgData.data[i + 2] = 90;
        } else {
          imgData.data[i] = imgData.data[i + 1] = imgData.data[i + 2] = gray;
        }
        imgData.data[i + 3] = 255;
      }

      octx.putImageData(imgData, 0, 0);
      return {
        blob: await canvasToBlob(outCanvas, "image/png", 1),
        changed: changed / (box.w * box.h),
        sameSize: bmpA.width === bmpB.width && bmpA.height === bmpB.height,
        sizeA: { w: bmpA.width, h: bmpA.height },
        sizeB: { w: bmpB.width, h: bmpB.height },
      };
    } finally {
      bmpA.close();
      bmpB.close();
    }
  },

  async palette({ file, count }: { file: Blob; count: number }) {
    const img = await decodeImage(file);
    try {
      const fit = fitWithin(img.width, img.height, 200);
      const canvas = createCanvas(fit.w, fit.h);
      const c2d = ctx2d(canvas, { willReadFrequently: true });
      c2d.drawImage(img, 0, 0, fit.w, fit.h);
      return extractPalette(c2d.getImageData(0, 0, fit.w, fit.h).data, count);
    } finally {
      img.close();
    }
  },
};
