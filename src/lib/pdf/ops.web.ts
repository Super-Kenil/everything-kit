import { COMMON_ERRORS, type ErrorInfo } from "@/lib/files/helpers";
import { createWorkerClient } from "@/lib/workers/client";

export const pdfOps = createWorkerClient(
  () => new Worker(new URL("./pdf-ops.worker.web.ts", import.meta.url), { type: "module", name: "pdf-ops" })
);

export const isWinAnsiSafe = (text: string) => !/[^\x09\x0a\x0d\x20-\x7e\xa0-\xff]/.test(text);

export const pdfBlob = (bytes: Uint8Array) =>
  new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
    type: "application/pdf",
  });

export function pdfErrorInfo(error: unknown): ErrorInfo {
  const err = error as { code?: string; message?: string } | undefined;
  const code = err?.code;
  const msg = err?.message ?? "";
  if (code === "password" || code === "encrypted" || /password|encrypt/i.test(msg)) {
    return {
      title: "This PDF is password-protected.",
      reason: "Encrypted PDFs can’t be modified without removing the protection first.",
      action: "Remove the password with Unlock PDF (it runs in this browser too), then try again.",
    };
  }
  return COMMON_ERRORS.pdfOpen;
}

export async function textToPng(text: string, size: number, color: string, bold: boolean): Promise<Blob> {
  const lines = text.split("\n");
  const font = `${bold ? 700 : 400} ${4 * size}px ui-sans-serif, -apple-system, "Segoe UI", "Noto Sans", "Hiragino Sans", "Microsoft YaHei", sans-serif`;
  const measureCtx = document.createElement("canvas").getContext("2d")!;
  measureCtx.font = font;
  const maxWidth = Math.max(1, ...lines.map((line) => measureCtx.measureText(line).width));
  const lineH = 1.2 * size * 4;
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(maxWidth) + 4;
  canvas.height = Math.ceil(lineH * lines.length);
  const ctx = canvas.getContext("2d")!;
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textBaseline = "top";
  lines.forEach((line, idx) => ctx.fillText(line, 0, idx * lineH + 0.1 * size * 4));
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("encode"))), "image/png")
  );
}
