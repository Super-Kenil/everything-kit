import {
  BlendMode,
  LineCapStyle,
  PDFDocument,
  StandardFonts,
  concatTransformationMatrix,
  degrees,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from "@cantoo/pdf-lib";
import { parseRanges } from "./ranges";

export { PDFDocument };

export class PdfError extends Error {
  code: string;
  constructor(message: string, code = "invalid") {
    super(message);
    this.code = code;
  }
}

export async function loadPdf(bytes: ArrayBuffer | Uint8Array): Promise<PDFDocument> {
  try {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    if (doc.isEncrypted) throw new PdfError("This PDF is password-protected or encrypted.", "encrypted");
    return doc;
  } catch (err) {
    if (err instanceof PdfError) throw err;
    throw new PdfError("This file isn't a readable PDF. It may be damaged.", "invalid");
  }
}

function parseHexRgb(hex: string) {
  const m = hex.replace("#", "").match(/^([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i);
  return m
    ? rgb(parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255)
    : rgb(0, 0, 0);
}

export function displaySpace(page: PDFPage, rotationDeg: number): { W: number; H: number } {
  const { x, y, width, height } = page.getCropBox();
  const rot = ((rotationDeg % 360) + 360) % 360;
  const mat: [number, number, number, number, number, number] =
    rot === 90
      ? [0, 1, -1, 0, x + width, y]
      : rot === 180
        ? [-1, 0, 0, -1, x + width, y + height]
        : rot === 270
          ? [0, -1, 1, 0, x, y + height]
          : [1, 0, 0, 1, x, y];
  page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...mat));
  return rot === 90 || rot === 270 ? { W: height, H: width } : { W: width, H: height };
}

function canEncodeWinAnsi(font: PDFFont, text: string): boolean {
  try {
    font.encodeText(text);
    return true;
  } catch {
    return false;
  }
}

export type SimplePdfAnnotation =
  | { id?: string; type: "text"; x: number; y: number; text: string; size: number; bold?: boolean; color: string; opacity: number }
  | { id?: string; type: "highlight" | "whiteout"; x: number; y: number; w: number; h: number; color: string; opacity: number }
  | { id?: string; type: "underline" | "strike" | "rect" | "ellipse"; x: number; y: number; w: number; h: number; color: string; width: number; opacity: number }
  | { id?: string; type: "line" | "arrow"; x1: number; y1: number; x2: number; y2: number; color: string; width: number; opacity: number }
  | { id?: string; type: "ink"; points: number[]; color: string; width: number; opacity: number }
  | { id?: string; type: "image"; x: number; y: number; w: number; h: number; assetId: string; opacity: number };

export interface AssemblePdfInput {
  sources: Blob[];
  pages: Array<{ key: string; src: number; index: number; rotate: number; blank?: { width: number; height: number } }>;
  assets?: Record<string, Blob>;
  annotations?: Record<string, SimplePdfAnnotation[]>;
  watermark?: { enabled: boolean; text: string; size: number; color: string; opacity: number; rotation: number; pages: string };
  metadata?: { title?: string; author?: string };
}

async function drawSimpleAnnotation(
  page: PDFPage,
  ann: SimplePdfAnnotation,
  pageHeight: number,
  fonts: { regular: PDFFont; bold: PDFFont },
  assets: Map<string, PDFImage>
) {
  const color = "color" in ann ? parseHexRgb(ann.color) : rgb(0, 0, 0);
  const opacity = ann.opacity;

  switch (ann.type) {
    case "text": {
      const font = ann.bold ? fonts.bold : fonts.regular;
      const lines = ann.text.split("\n");
      const fallbackImg = ann.id ? assets.get(`text:${ann.id}`) : undefined;
      if (fallbackImg || !lines.every((line) => canEncodeWinAnsi(font, line))) {
        if (fallbackImg) {
          const lineH = 1.2 * ann.size;
          page.drawImage(fallbackImg, {
            x: ann.x,
            y: pageHeight - ann.y - lineH * lines.length,
            width: (fallbackImg.width / fallbackImg.height) * lineH * lines.length,
            height: lineH * lines.length,
            opacity,
          });
        }
        return;
      }
      lines.forEach((line, idx) => {
        page.drawText(line, {
          x: ann.x,
          y: pageHeight - ann.y - ann.size * (idx + 0.85) - 0.2 * ann.size * idx,
          size: ann.size,
          font,
          color,
          opacity,
        });
      });
      return;
    }
    case "highlight":
      page.drawRectangle({
        x: ann.x,
        y: pageHeight - (ann.y + ann.h),
        width: ann.w,
        height: ann.h,
        color,
        opacity: Math.min(1, 0.45 * opacity),
        blendMode: BlendMode.Multiply,
      });
      return;
    case "whiteout":
      page.drawRectangle({ x: ann.x, y: pageHeight - (ann.y + ann.h), width: ann.w, height: ann.h, color, opacity });
      return;
    case "underline":
    case "strike": {
      const yPos = ann.type === "underline" ? ann.y + ann.h : ann.y + ann.h / 2;
      page.drawLine({
        start: { x: ann.x, y: pageHeight - yPos },
        end: { x: ann.x + ann.w, y: pageHeight - yPos },
        thickness: ann.width,
        color,
        opacity,
        lineCap: LineCapStyle.Round,
      });
      return;
    }
    case "rect":
      page.drawRectangle({
        x: ann.x,
        y: pageHeight - (ann.y + ann.h),
        width: ann.w,
        height: ann.h,
        borderColor: color,
        borderWidth: ann.width,
        opacity: 0,
        borderOpacity: opacity,
      });
      return;
    case "ellipse":
      page.drawEllipse({
        x: ann.x + ann.w / 2,
        y: pageHeight - (ann.y + ann.h / 2),
        xScale: ann.w / 2,
        yScale: ann.h / 2,
        borderColor: color,
        borderWidth: ann.width,
        opacity: 0,
        borderOpacity: opacity,
      });
      return;
    case "line":
    case "arrow": {
      page.drawLine({
        start: { x: ann.x1, y: pageHeight - ann.y1 },
        end: { x: ann.x2, y: pageHeight - ann.y2 },
        thickness: ann.width,
        color,
        opacity,
        lineCap: LineCapStyle.Round,
      });
      if (ann.type === "arrow") {
        const angle = Math.atan2(ann.y2 - ann.y1, ann.x2 - ann.x1);
        const headLen = Math.max(8, 4 * ann.width);
        const p1 = { x: ann.x2 - headLen * Math.cos(angle - Math.PI / 7), y: ann.y2 - headLen * Math.sin(angle - Math.PI / 7) };
        const p2 = { x: ann.x2 - headLen * Math.cos(angle + Math.PI / 7), y: ann.y2 - headLen * Math.sin(angle + Math.PI / 7) };
        page.drawSvgPath(`M ${ann.x2} ${ann.y2} L ${p1.x} ${p1.y} L ${p2.x} ${p2.y} Z`, {
          x: 0,
          y: pageHeight,
          color,
          opacity,
        });
      }
      return;
    }
    case "ink": {
      if (ann.points.length < 4) return;
      let path = `M ${ann.points[0]} ${ann.points[1]}`;
      for (let i = 2; i < ann.points.length; i += 2) path += ` L ${ann.points[i]} ${ann.points[i + 1]}`;
      page.drawSvgPath(path, {
        x: 0,
        y: pageHeight,
        borderColor: color,
        borderWidth: ann.width,
        borderOpacity: opacity,
        borderLineCap: LineCapStyle.Round,
      });
      return;
    }
    case "image": {
      const img = assets.get(ann.assetId);
      if (img) {
        page.drawImage(img, { x: ann.x, y: pageHeight - (ann.y + ann.h), width: ann.w, height: ann.h, opacity });
      }
    }
  }
}

async function embedImageBlob(doc: PDFDocument, blob: Blob): Promise<PDFImage | null> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  try {
    if (bytes[0] === 137 && bytes[1] === 80) return await doc.embedPng(bytes);
    if (bytes[0] === 255 && bytes[1] === 216) return await doc.embedJpg(bytes);
  } catch {
    return null;
  }
  return null;
}

export async function assemblePdf(
  input: AssemblePdfInput,
  onProgress?: (done: number, total: number) => void
): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  const sources = await Promise.all(input.sources.map(async (b) => loadPdf(await b.arrayBuffer())));
  const fonts = {
    regular: await out.embedFont(StandardFonts.Helvetica),
    bold: await out.embedFont(StandardFonts.HelveticaBold),
  };

  const assets = new Map<string, PDFImage>();
  for (const [id, blob] of Object.entries(input.assets ?? {})) {
    const img = await embedImageBlob(out, blob);
    if (img) assets.set(id, img);
  }

  const wmPages = input.watermark?.enabled
    ? input.watermark.pages.trim().toLowerCase() !== "all" && input.watermark.pages.trim()
      ? new Set(parseRanges(input.watermark.pages, input.pages.length).flat())
      : null
    : undefined;

  const preCopied = new Map<string, PDFPage>();
  for (let sIdx = 0; sIdx < sources.length; sIdx++) {
    const indices = [...new Set(input.pages.filter((p) => !p.blank && p.src === sIdx).map((p) => p.index))];
    if (!indices.length) continue;
    const copied = await out.copyPages(sources[sIdx], indices);
    indices.forEach((srcIdx, i) => preCopied.set(`${sIdx}:${srcIdx}`, copied[i]));
  }

  const used = new Set<string>();
  for (let i = 0; i < input.pages.length; i++) {
    const spec = input.pages[i];
    let page: PDFPage;
    if (spec.blank) {
      page = out.addPage([spec.blank.width, spec.blank.height]);
    } else {
      const k = `${spec.src}:${spec.index}`;
      if (used.has(k)) {
        page = (await out.copyPages(sources[spec.src], [spec.index]))[0];
      } else {
        page = preCopied.get(k)!;
      }
      used.add(k);
      out.addPage(page);
    }

    const totalRot = (page.getRotation().angle + spec.rotate) % 360;
    page.setRotation(degrees(totalRot));

    const anns = input.annotations?.[spec.key] ?? [];
    const drawWm = Boolean(input.watermark?.enabled && (wmPages === null || wmPages?.has(i)));
    if (anns.length || drawWm) {
      const { W, H } = displaySpace(page, totalRot);
      for (const ann of anns) await drawSimpleAnnotation(page, ann, H, fonts, assets);
      if (drawWm && input.watermark) {
        const text = input.watermark.text.slice(0, 200);
        if (text && canEncodeWinAnsi(fonts.bold, text)) {
          const textW = fonts.bold.widthOfTextAtSize(text, input.watermark.size);
          const rad = (input.watermark.rotation * Math.PI) / 180;
          const x = W / 2 - (Math.cos(rad) * textW) / 2 + Math.sin(rad) * input.watermark.size * 0.35;
          const y = H / 2 - (Math.sin(rad) * textW) / 2 - Math.cos(rad) * input.watermark.size * 0.35;
          page.drawText(text, {
            x,
            y,
            size: input.watermark.size,
            font: fonts.bold,
            color: parseHexRgb(input.watermark.color),
            opacity: input.watermark.opacity,
            rotate: degrees(input.watermark.rotation),
          });
        }
      }
      page.pushOperators(popGraphicsState());
    }
    onProgress?.(i + 1, input.pages.length);
  }

  if (input.metadata?.title) out.setTitle(input.metadata.title);
  if (input.metadata?.author) out.setAuthor(input.metadata.author);
  out.setProducer("Everything Kit (local, in-browser)");
  out.setCreator("Everything Kit");
  return out.save({ useObjectStreams: true });
}

const IMAGE_PAGE_SIZES: Record<"a4" | "letter" | "legal" | "a5", [number, number]> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
  legal: [612, 1008],
  a5: [419.53, 595.28],
};

export interface ImagesToPdfOptions {
  size: "fit" | "a4" | "letter" | "legal" | "a5";
  orientation: "auto" | "portrait" | "landscape";
  fit: "contain" | "cover";
  margin: number;
  dpi?: number;
}

export async function imagesToPdf(
  items: Array<{ blob: Blob }>,
  opts: ImagesToPdfOptions,
  onProgress?: (done: number, total: number) => void
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < items.length; i++) {
    const img = await embedImageBlob(doc, items[i].blob);
    if (!img) throw new PdfError(`Image ${i + 1} could not be embedded.`, "unsupported");

    let pageW: number;
    let pageH: number;
    if (opts.size === "fit") {
      const scale = 72 / (opts.dpi ?? 96);
      pageW = img.width * scale + 2 * opts.margin;
      pageH = img.height * scale + 2 * opts.margin;
    } else {
      [pageW, pageH] = IMAGE_PAGE_SIZES[opts.size];
      if (opts.orientation === "landscape" || (opts.orientation === "auto" && img.width > img.height)) {
        [pageW, pageH] = [pageH, pageW];
      }
    }

    const page = doc.addPage([pageW, pageH]);
    const availW = pageW - 2 * opts.margin;
    const availH = pageH - 2 * opts.margin;
    const ratio = opts.fit === "contain" ? Math.min(availW / img.width, availH / img.height) : Math.max(availW / img.width, availH / img.height);
    const drawW = img.width * ratio;
    const drawH = img.height * ratio;
    page.drawImage(img, {
      x: opts.margin + (availW - drawW) / 2,
      y: opts.margin + (availH - drawH) / 2,
      width: drawW,
      height: drawH,
    });
    onProgress?.(i + 1, items.length);
  }
  doc.setProducer("Everything Kit (local, in-browser)");
  return doc.save({ useObjectStreams: true });
}

export async function optimizePdf(bytes: ArrayBuffer): Promise<Uint8Array> {
  const src = await loadPdf(bytes);
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, src.getPageIndices());
  pages.forEach((p) => out.addPage(p));
  const title = src.getTitle();
  if (title) out.setTitle(title);
  const author = src.getAuthor();
  if (author) out.setAuthor(author);
  return out.save({ useObjectStreams: true });
}

export async function pdfInfo(bytes: ArrayBuffer): Promise<{
  pageCount: number;
  pages: Array<{ width: number; height: number; rotation: number }>;
  title: string | null;
}> {
  const doc = await loadPdf(bytes);
  return {
    pageCount: doc.getPageCount(),
    pages: doc.getPages().map((page) => {
      const box = page.getCropBox();
      return { width: box.width, height: box.height, rotation: page.getRotation().angle };
    }),
    title: doc.getTitle() ?? null,
  };
}
