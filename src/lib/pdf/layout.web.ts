import { PDFDocument, degrees, rgb, type PDFEmbeddedPage, type PDFPage } from "@cantoo/pdf-lib";
import { loadPdf } from "./doc";
import { parseRanges } from "./ranges";

export const PAPER = {
  A3: [841.89, 1190.55],
  A4: [595.28, 841.89],
  A5: [419.53, 595.28],
  Letter: [612, 792],
  Legal: [612, 1008],
  Tabloid: [792, 1224],
} as const;

export type PaperKey = keyof typeof PAPER;

const normRot = (deg: number) => (((90 * Math.round(deg / 90)) % 360) + 360) % 360;

function resolvePageIndices(ranges: string, count: number): number[] {
  return /^\s*(all)?\s*$/i.test(ranges) ? Array.from({ length: count }, (_, i) => i) : parseRanges(ranges, count).flat();
}

function rotatedCropSize(page: PDFPage) {
  const { width, height } = page.getCropBox();
  return normRot(page.getRotation().angle) % 180 ? { w: height, h: width } : { w: width, h: height };
}

function rotateMargins(m: { top: number; right: number; bottom: number; left: number }, rotDeg: number) {
  const arr = [m.top, m.right, m.bottom, m.left];
  const shift = normRot(rotDeg) / 90;
  const r = [0, 1, 2, 3].map((i) => arr[(i + shift) % 4]);
  return { top: r[0], right: r[1], bottom: r[2], left: r[3] };
}

function placeEmbeddedPage(
  dest: PDFPage,
  embedded: PDFEmbeddedPage,
  rotationDeg: number,
  box: { x: number; y: number; w: number; h: number }
) {
  const rot = normRot(rotationDeg);
  const [srcW, srcH] = rot % 180 ? [embedded.height, embedded.width] : [embedded.width, embedded.height];
  const scale = Math.min(box.w / srcW, box.h / srcH);
  const dx = box.x + (box.w - srcW * scale) / 2;
  const dy = box.y + (box.h - srcH * scale) / 2;
  const drawW = embedded.width * scale;
  const drawH = embedded.height * scale;
  const [ox, oy] = rot === 90 ? [0, drawW] : rot === 180 ? [drawW, drawH] : rot === 270 ? [drawH, 0] : [0, 0];
  dest.drawPage(embedded, { x: dx + ox, y: dy + oy, xScale: scale, yScale: scale, rotate: degrees(-rot) });
}

async function embedCropPages(dest: PDFDocument, pages: PDFPage[]) {
  for (const p of pages) {
    if (!p.node.Contents()) p.pushOperators();
  }
  return dest.embedPages(
    pages,
    pages.map((p) => {
      const c = p.getCropBox();
      return { left: c.x, bottom: c.y, right: c.x + c.width, top: c.y + c.height };
    })
  );
}

export type LayoutOptions =
  | {
      mode: "nup";
      pages: string;
      paper: "source" | PaperKey;
      orientation: "auto" | "portrait" | "landscape";
      cols: number;
      rows: number;
      margin: number;
      gap: number;
      order: "rows" | "cols";
      border: boolean;
    }
  | {
      mode: "booklet";
      paper: "source" | PaperKey;
      margin: number;
      gap: number;
    }
  | {
      mode: "crop";
      pages: string;
      margins: { top: number; right: number; bottom: number; left: number };
    }
  | {
      mode: "resize";
      pages: string;
      paper: PaperKey;
      orientation: "auto" | "portrait" | "landscape";
      margin: number;
    }
  | {
      mode: "margins";
      pages: string;
      margins: { top: number; right: number; bottom: number; left: number };
      keepSize: boolean;
    }
  | {
      mode: "interleave" | "alternate";
      reverseSecond: boolean;
    };

function applyMarginsToPage(page: PDFPage, targetW: number, targetH: number, m: { top: number; right: number; bottom: number; left: number }) {
  const { x, y, width, height } = page.getCropBox();
  const availW = targetW - m.left - m.right;
  const availH = targetH - m.top - m.bottom;
  if (availW < 10 || availH < 10) throw new Error("The margins leave no room for the page content.");
  const scale = Math.min(availW / width, availH / height);
  if (Math.abs(scale - 1) > 1e-6) {
    page.scaleContent(scale, scale);
    page.scaleAnnotations(scale, scale);
  }
  const nx = x * scale - m.left - (availW - width * scale) / 2;
  const ny = y * scale - m.bottom - (availH - height * scale) / 2;
  page.setMediaBox(nx, ny, targetW, targetH);
  page.setCropBox(nx, ny, targetW, targetH);
  page.setTrimBox(nx, ny, targetW, targetH);
  page.setBleedBox(nx, ny, targetW, targetH);
  page.setArtBox(nx, ny, targetW, targetH);
}

export async function layoutPdf(buffers: ArrayBuffer[], opts: LayoutOptions): Promise<{ bytes: Uint8Array; pages: number }> {
  const doc = await loadPdf(buffers[0]);
  let out = doc;

  if (opts.mode === "nup") {
    const next = await PDFDocument.create();
    const picked = resolvePageIndices(opts.pages, doc.getPageCount()).map((i) => doc.getPage(i));
    if (!picked.length) throw new Error("No pages selected.");
    const embedded = await embedCropPages(next, picked);
    const first = rotatedCropSize(picked[0]);

    let sheetW: number;
    let sheetH: number;
    if (opts.paper === "source") {
      sheetW = first.w * opts.cols;
      sheetH = first.h * opts.rows;
    } else {
      const [pw, ph] = PAPER[opts.paper];
      if (opts.orientation === "portrait") {
        [sheetW, sheetH] = [pw, ph];
      } else if (opts.orientation === "landscape") {
        [sheetW, sheetH] = [ph, pw];
      } else {
        const fit = (w: number, h: number) => Math.min(w / opts.cols / first.w, h / opts.rows / first.h);
        [sheetW, sheetH] = fit(ph, pw) > fit(pw, ph) ? [ph, pw] : [pw, ph];
      }
    }

    const perSheet = opts.cols * opts.rows;
    const cellW = (sheetW - 2 * opts.margin - (opts.cols - 1) * opts.gap) / opts.cols;
    const cellH = (sheetH - 2 * opts.margin - (opts.rows - 1) * opts.gap) / opts.rows;
    if (cellW < 10 || cellH < 10) throw new Error("Margins and gaps leave no room for the pages.");

    let sheet: PDFPage | null = null;
    picked.forEach((srcPage, idx) => {
      const pos = idx % perSheet;
      if (pos === 0) sheet = next.addPage([sheetW, sheetH]);
      const col = opts.order === "rows" ? pos % opts.cols : Math.floor(pos / opts.rows);
      const row = opts.order === "rows" ? Math.floor(pos / opts.cols) : pos % opts.rows;
      const box = {
        x: opts.margin + col * (cellW + opts.gap),
        y: sheetH - opts.margin - (row + 1) * cellH - row * opts.gap,
        w: cellW,
        h: cellH,
      };
      placeEmbeddedPage(sheet!, embedded[idx], srcPage.getRotation().angle, box);
      if (opts.border) {
        sheet!.drawRectangle({ x: box.x, y: box.y, width: box.w, height: box.h, borderColor: rgb(0.6, 0.6, 0.6), borderWidth: 0.5 });
      }
    });
    out = next;
  } else if (opts.mode === "booklet") {
    const next = await PDFDocument.create();
    const pages = doc.getPages();
    const embedded = await embedCropPages(next, pages);
    const first = rotatedCropSize(pages[0]);
    const [sheetW, sheetH] = opts.paper === "source" ? [2 * first.w, first.h] : [PAPER[opts.paper][1], PAPER[opts.paper][0]];
    const cellW = (sheetW - 2 * opts.margin - opts.gap) / 2;
    const cellH = sheetH - 2 * opts.margin;
    const total = 4 * Math.ceil(pages.length / 4) || 4;
    const slot = (n: number) => (n < pages.length ? n : null);
    for (let i = 0; i < total / 4; i++) {
      for (const pair of [
        [slot(total - 1 - 2 * i), slot(2 * i)],
        [slot(2 * i + 1), slot(total - 2 - 2 * i)],
      ]) {
        const sheet = next.addPage([sheetW, sheetH]);
        pair.forEach((pageIdx, side) => {
          if (pageIdx !== null) {
            placeEmbeddedPage(sheet, embedded[pageIdx], pages[pageIdx].getRotation().angle, {
              x: opts.margin + side * (cellW + opts.gap),
              y: opts.margin,
              w: cellW,
              h: cellH,
            });
          }
        });
      }
    }
    out = next;
  } else if (opts.mode === "crop") {
    for (const idx of resolvePageIndices(opts.pages, doc.getPageCount())) {
      const page = doc.getPage(idx);
      const rm = rotateMargins(opts.margins, page.getRotation().angle);
      const crop = page.getCropBox();
      const nw = crop.width - rm.left - rm.right;
      const nh = crop.height - rm.top - rm.bottom;
      if (nw < 10 || nh < 10) throw new Error(`The crop margins are larger than page ${idx + 1}.`);
      page.setCropBox(crop.x + rm.left, crop.y + rm.bottom, nw, nh);
      page.setTrimBox(crop.x + rm.left, crop.y + rm.bottom, nw, nh);
    }
  } else if (opts.mode === "resize") {
    const [pw, ph] = PAPER[opts.paper];
    const m = { top: opts.margin, right: opts.margin, bottom: opts.margin, left: opts.margin };
    for (const idx of resolvePageIndices(opts.pages, doc.getPageCount())) {
      const page = doc.getPage(idx);
      const size = rotatedCropSize(page);
      const [w, h] = opts.orientation === "landscape" || (opts.orientation === "auto" && size.w > size.h) ? [ph, pw] : [pw, ph];
      const swap = normRot(page.getRotation().angle) % 180 !== 0;
      applyMarginsToPage(page, swap ? h : w, swap ? w : h, m);
    }
  } else if (opts.mode === "margins") {
    for (const idx of resolvePageIndices(opts.pages, doc.getPageCount())) {
      const page = doc.getPage(idx);
      const rm = rotateMargins(opts.margins, page.getRotation().angle);
      const { width, height } = page.getCropBox();
      if (opts.keepSize) applyMarginsToPage(page, width, height, rm);
      else applyMarginsToPage(page, width + rm.left + rm.right, height + rm.top + rm.bottom, rm);
    }
  } else {
    if (buffers.length < 2) throw new Error("Add a second PDF with the back pages.");
    const back = await loadPdf(buffers[1]);
    const next = await PDFDocument.create();
    const frontPages = await next.copyPages(doc, doc.getPageIndices());
    const backPages = await next.copyPages(back, back.getPageIndices());
    if (opts.reverseSecond) backPages.reverse();
    const count = Math.max(frontPages.length, backPages.length);
    for (let i = 0; i < count; i++) {
      if (frontPages[i]) next.addPage(frontPages[i]);
      if (backPages[i]) next.addPage(backPages[i]);
    }
    out = next;
  }

  return { bytes: await out.save(), pages: out.getPageCount() };
}

export function contentMargins(rgba: Uint8ClampedArray, width: number, height: number, threshold = 24) {
  let top = height;
  let bottom = -1;
  let left = width;
  let right = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (rgba[i + 3] > 16 && (255 - rgba[i] > threshold || 255 - rgba[i + 1] > threshold || 255 - rgba[i + 2] > threshold)) {
        if (y < top) top = y;
        if (y > bottom) bottom = y;
        if (x < left) left = x;
        if (x > right) right = x;
      }
    }
  }
  return bottom < 0
    ? null
    : { top: top / height, bottom: (height - 1 - bottom) / height, left: left / width, right: (width - 1 - right) / width };
}
