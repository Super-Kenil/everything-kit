import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import { getPdfjs } from "@/lib/pdf";

export class PdfOpenError extends Error {
  code: "password" | "invalid";
  constructor(message: string, code: "password" | "invalid") {
    super(message);
    this.code = code;
  }
}

export async function openPdf(file: Blob, password?: string): Promise<PDFDocumentProxy> {
  const pdfjs = await getPdfjs();
  const data = new Uint8Array(await file.arrayBuffer());
  try {
    return await pdfjs.getDocument({
      data,
      password,
      enableXfa: false,
      useSystemFonts: false,
    }).promise;
  } catch (err) {
    const e = err as { name?: string };
    if (e?.name === "PasswordException") {
      throw new PdfOpenError("This PDF is protected with a password.", "password");
    }
    throw new PdfOpenError("This PDF could not be opened. It may be damaged or not a PDF.", "invalid");
  }
}

export async function renderPage(
  page: PDFPageProxy,
  opts: { rotate?: number; scale?: number; width?: number; background?: string } = {}
): Promise<HTMLCanvasElement> {
  const rot = (page.rotate + (opts.rotate ?? 0)) % 360;
  const baseVp = page.getViewport({ scale: 1, rotation: rot });
  const scale = opts.scale ?? (opts.width ?? baseVp.width) / baseVp.width;
  const vp = page.getViewport({ scale, rotation: rot });
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.floor(vp.width));
  canvas.height = Math.max(1, Math.floor(vp.height));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable");
  const bg = opts.background ?? "#ffffff";
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;
  return canvas;
}

export function displaySize(page: PDFPageProxy, extraRotate = 0): { w: number; h: number } {
  const vp = page.getViewport({ scale: 1, rotation: (page.rotate + extraRotate) % 360 });
  return { w: vp.width, h: vp.height };
}

export class ThumbnailCache {
  width: number;
  urls = new Map<string, string>();
  pending = new Map<string, Promise<string>>();
  queue: Array<() => void> = [];
  active = 0;

  constructor(width = 200) {
    this.width = width;
  }

  private run<T>(task: () => Promise<T>): Promise<T> {
    return new Promise((resolve, reject) => {
      const start = () => {
        this.active++;
        task()
          .then(resolve, reject)
          .finally(() => {
            this.active--;
            this.queue.shift()?.();
          });
      };
      if (this.active < 2) start();
      else this.queue.push(start);
    });
  }

  get(key: string): string | undefined {
    return this.urls.get(key);
  }

  load(key: string, doc: PDFDocumentProxy, pageIndex: number, rotate = 0): Promise<string> {
    const cached = this.urls.get(key);
    if (cached) return Promise.resolve(cached);
    let inflight = this.pending.get(key);
    if (!inflight) {
      inflight = this.run(async () => {
        const page = await doc.getPage(pageIndex + 1);
        const targetWidth = this.width * (typeof window !== "undefined" && window.devicePixelRatio > 1 ? 2 : 1);
        const canvas = await renderPage(page, { width: targetWidth, rotate });
        const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.82));
        page.cleanup();
        if (!blob) throw new Error("render");
        const url = URL.createObjectURL(blob);
        this.urls.set(key, url);
        return url;
      });
      this.pending.set(key, inflight);
      inflight.finally(() => this.pending.delete(key));
    }
    return inflight;
  }

  dispose() {
    this.urls.forEach((url) => URL.revokeObjectURL(url));
    this.urls.clear();
  }
}
