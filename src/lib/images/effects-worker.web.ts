import { createWorkerClient } from "@/lib/workers/client";
import type { CvdType, EffectParams } from "./effects";

export const effectsWorker = createWorkerClient(
  () => new Worker(new URL("./effects.worker.web.ts", import.meta.url), { type: "module", name: "effects" })
);

export async function runEffect(img: ImageData, id: string, params: EffectParams): Promise<ImageData> {
  const buf = img.data.slice().buffer;
  const out = await effectsWorker.call<ArrayBuffer>("effect", { buffer: buf, w: img.width, h: img.height, id, params }, { transfer: [buf] });
  return new ImageData(new Uint8ClampedArray(out), img.width, img.height);
}

export async function runCvd(img: ImageData, type: CvdType): Promise<ImageData> {
  const buf = img.data.slice().buffer;
  const out = await effectsWorker.call<ArrayBuffer>("cvd", { buffer: buf, type }, { transfer: [buf] });
  return new ImageData(new Uint8ClampedArray(out), img.width, img.height);
}

export function imageDataToBlob(img: ImageData, type = "image/png", quality = 0.92): Promise<Blob> {
  const canvas = new OffscreenCanvas(img.width, img.height);
  canvas.getContext("2d")!.putImageData(img, 0, 0);
  return canvas.convertToBlob({ type, quality });
}

export function pixelsOf(img: CanvasImageSource & { width: number; height: number }, maxSide = Infinity): ImageData {
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const ctx = new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h);
}
