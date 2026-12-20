"use client";

import type { PDFDocumentProxy } from "pdfjs-dist";

let pdfjsPromise: Promise<typeof import("pdfjs-dist")> | null = null;

export const getPdfjs = () => {
  if (!pdfjsPromise) {
    pdfjsPromise = import("pdfjs-dist").then((m) => {
      m.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      return m;
    });
  }
  return pdfjsPromise;
};

export const openPdf = async (data: ArrayBuffer | Uint8Array, password?: string): Promise<PDFDocumentProxy> => {
  const pdfjs = await getPdfjs();
  return pdfjs.getDocument({ data: data instanceof Uint8Array ? data.slice() : new Uint8Array(data.slice(0)), password }).promise;
};

export const renderPage = async (doc: PDFDocumentProxy, n: number, scale: number) => {
  const page = await doc.getPage(n);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvas, canvasContext: ctx, viewport }).promise;
  return { canvas, viewport, page };
};

export const thumbUrl = async (doc: PDFDocumentProxy, n: number, width = 160) => {
  const page = await doc.getPage(n);
  const base = page.getViewport({ scale: 1 });
  const { canvas } = await renderPage(doc, n, width / base.width);
  return canvas.toDataURL("image/jpeg", 0.7);
};

export const loadPdfLib = async (buf: ArrayBuffer) => {
  const { PDFDocument } = await import("@cantoo/pdf-lib");
  const probe = await PDFDocument.load(buf, { ignoreEncryption: true });
  if (!probe.isEncrypted) return probe;
  let dec;
  try {
    dec = await PDFDocument.load(buf, { password: "" });
  } catch {
    throw new Error("This PDF is password protected. Unlock it first.");
  }
  const clean = await PDFDocument.create();
  (await clean.copyPages(dec, dec.getPageIndices())).forEach((p) => clean.addPage(p));
  return clean;
};

export const pdfBlob =(bytes: Uint8Array) => new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], { type: "application/pdf" });

export const parseRanges = (input: string, max: number): number[][] => {
  const out: number[][] = [];
  for (const part of input.split(",").map((s) => s.trim()).filter(Boolean)) {
    const m = part.match(/^(\d+)?\s*-\s*(\d+)?$/);
    if (m) {
      const a = Math.max(1, Number(m[1] ?? 1));
      const b = Math.min(max, Number(m[2] ?? max));
      if (a <= b) out.push(Array.from({ length: b - a + 1 }, (_, i) => a + i));
    } else if (/^\d+$/.test(part)) {
      const n = Number(part);
      if (n >= 1 && n <= max) out.push([n]);
    } else throw new Error(`Can't read “${part}”`);
  }
  return out;
};
