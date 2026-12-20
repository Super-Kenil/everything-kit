import { extName } from "@/lib/files/helpers";
import { baseName } from "@/lib/files";
import { inspectSvg, rasterizeSvg, sanitizeSvgKeepUse } from "@/lib/design/svg";
import { FORMATS, type ImageMime } from "./core";
import { imageEngine } from "./image-engine";

const PRESERVED_FORMATS: Record<string, ImageMime> = {
  "image/png": "image/png",
  "image/jpeg": "image/jpeg",
  "image/webp": "image/webp",
  "image/avif": "image/avif",
};

export interface BatchOptions {
  format: "keep" | ImageMime;
  quality: number;
  background?: string;
  suffix: string;
  resize:
    | { mode: "none" }
    | { mode: "exact"; w: number; h: number }
    | { mode: "scale"; percent: number }
    | { mode: "fit"; maxW: number; maxH: number };
}

export function targetFormat(file: File, fmt: BatchOptions["format"]): ImageMime {
  return fmt !== "keep" ? fmt : (PRESERVED_FORMATS[file.type] ?? "image/png");
}

async function decodeIfSvg(file: File): Promise<Blob> {
  if (file.type === "image/svg+xml" || extName(file.name) === "svg") {
    const safe = sanitizeSvgKeepUse(await file.text());
    const info = inspectSvg(safe);
    return rasterizeSvg(safe, 2 * info.intrinsic.w, 2 * info.intrinsic.h);
  }
  return file;
}

export interface ProcessResult {
  blob: Blob;
  width: number;
  height: number;
  sourceWidth: number;
  sourceHeight: number;
}

export async function processOne(file: File, opts: BatchOptions, signal?: AbortSignal): Promise<ProcessResult> {
  const input = await decodeIfSvg(file);
  const format = targetFormat(file, opts.format);
  const r = opts.resize;
  return imageEngine.call<ProcessResult>(
    "process",
    {
      file: input,
      format,
      quality: opts.quality,
      background: opts.background,
      ...(r.mode === "exact" ? { width: r.w, height: r.h } : {}),
      ...(r.mode === "scale" ? { scale: r.percent / 100 } : {}),
      ...(r.mode === "fit" ? { maxSide: Math.max(r.maxW, r.maxH) } : {}),
    },
    { signal }
  );
}

export function outputName(file: File, opts: Pick<BatchOptions, "format" | "suffix">): string {
  return `${baseName(file.name)}${opts.suffix}.${FORMATS[targetFormat(file, opts.format)].ext}`;
}

export type BatchItemResult =
  | { file: File; ok: true; result: ProcessResult; name: string }
  | { file: File; ok: false; error: string };

export async function runBatch(
  files: File[],
  opts: BatchOptions,
  onProgress: (p: { done: number; total: number; label: string }, items: BatchItemResult[]) => void,
  signal?: AbortSignal
): Promise<BatchItemResult[]> {
  const items: BatchItemResult[] = [];
  for (let i = 0; i < files.length; i++) {
    if (signal?.aborted) throw new DOMException("Operation cancelled", "AbortError");
    onProgress({ done: i, total: files.length, label: `${i + 1} / ${files.length} · ${files[i].name}` }, items);
    try {
      const result = await processOne(files[i], opts, signal);
      items.push({ file: files[i], ok: true, result, name: outputName(files[i], opts) });
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") throw err;
      items.push({ file: files[i], ok: false, error: (err as Error).message || "Could not be processed" });
    }
  }
  onProgress({ done: files.length, total: files.length, label: "Done" }, items);
  return items;
}
