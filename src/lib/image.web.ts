"use client";

import { zipSync } from "fflate";

export const loadImage = (src: Blob | string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const url = typeof src === "string" ? src : URL.createObjectURL(src);
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not decode this image"));
    img.src = url;
  });

export const canvasToBlob = (c: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> =>
  new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error("Encoding failed"))), type, quality));

export const supportsEncode = async (type: string) => {
  const c = document.createElement("canvas");
  c.width = c.height = 1;
  try {
    const b = await canvasToBlob(c, type);
    return b.type === type;
  } catch {
    return false;
  }
};

export const extFor = (type: string) => ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif" })[type] ?? "img";

export const drawScaled = (img: HTMLImageElement, maxDim: number, bg?: string) => {
  const r = maxDim > 0 ? Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight)) : 1;
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.naturalWidth * r));
  c.height = Math.max(1, Math.round(img.naturalHeight * r));
  const ctx = c.getContext("2d")!;
  if (bg) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, c.width, c.height);
  }
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return c;
};

export const zipBlobs = async (items: { name: string; blob: Blob }[]) => {
  const files: Record<string, Uint8Array> = {};
  const used = new Set<string>();
  for (const it of items) {
    let n = it.name;
    let i = 1;
    while (used.has(n)) n = it.name.replace(/(\.[^.]+)?$/, `-${i++}$1`);
    used.add(n);
    files[n] = new Uint8Array(await it.blob.arrayBuffer());
  }
  const out = zipSync(files, { level: 0 });
  return new Blob([out.buffer as ArrayBuffer], { type: "application/zip" });
};
