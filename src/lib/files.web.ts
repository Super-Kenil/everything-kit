"use client";

let pending: File[] = [];
let pendingVersion = 0;
const pendingListeners = new Set<() => void>();

export const setPendingFiles = (files: File[]) => {
  pending = files;
  pendingVersion += 1;
  pendingListeners.forEach((fn) => fn());
};

export const takePendingFiles = () => {
  const f = pending;
  pending = [];
  return f;
};

export const peekPendingFiles = () => [...pending];

export const clearPendingFiles = () => {
  pending = [];
};

export const getPendingVersion = () => pendingVersion;

export const subscribePending = (fn: () => void) => {
  pendingListeners.add(fn);
  return () => {
    pendingListeners.delete(fn);
  };
};

export type FileKind = "image" | "svg" | "pdf" | "json" | "csv" | "text" | "zip" | "audio" | "video" | "other";

export const detectKind = (f: File): FileKind => {
  const n = f.name.toLowerCase();
  const t = f.type;
  if (t === "image/svg+xml" || n.endsWith(".svg")) return "svg";
  if (t.startsWith("image/")) return "image";
  if (t === "application/pdf" || n.endsWith(".pdf")) return "pdf";
  if (t.includes("json") || n.endsWith(".json") || n.endsWith(".jsonl")) return "json";
  if (t.includes("csv") || n.endsWith(".csv") || n.endsWith(".tsv")) return "csv";
  if (t.includes("zip") || n.endsWith(".zip")) return "zip";
  if (t.startsWith("audio/")) return "audio";
  if (t.startsWith("video/")) return "video";
  if (t.startsWith("text/") || /\.(txt|md|markdown|log|xml|yaml|yml|html|css|js|ts|tsx|jsx|sql|ini|toml)$/.test(n)) return "text";
  return "other";
};

export const kindLabel: Record<FileKind, string> = {
  image: "Image",
  svg: "SVG image",
  pdf: "PDF document",
  json: "JSON data",
  csv: "Spreadsheet (CSV)",
  text: "Text file",
  zip: "ZIP archive",
  audio: "Audio",
  video: "Video",
  other: "File",
};

export const suggestionsFor: Record<FileKind, string[]> = {
  image: ["image-compress", "image-convert", "photo-editor", "image-resize", "image-crop", "image-metadata", "remove-metadata", "images-to-pdf"],
  svg: ["svg-tools", "image-convert", "image-compress", "photo-editor"],
  pdf: ["pdf-editor", "pdf-compress", "pdf-merge", "pdf-split", "pdf-unlock", "pdf-studio", "pdf-viewer"],
  json: ["json-formatter", "json-studio", "json-validator", "json-viewer", "json-to-csv", "base64"],
  csv: ["csv-studio", "csv-analyzer", "csv-cleaner", "csv-chart", "csv-to-json"],
  text: ["word-counter", "diff-checker", "regex-tester", "base64", "text-cleaner", "zip-create"],
  zip: ["zip-tool", "zip-create", "file-inspector"],
  audio: ["audio-inspector", "audio-trimmer", "audio-waveform", "zip-create"],
  video: ["video-frames", "video-inspector", "video-to-gif", "zip-create"],
  other: ["file-inspector", "zip-create", "base64"],
};

export const readText = (f: File) => f.text();
export const readBuffer = (f: File) => f.arrayBuffer();

export const download = (data: Blob | string, filename: string) => {
  const blob = typeof data === "string" ? new Blob([data], { type: "text/plain;charset=utf-8" }) : data;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
};

export const baseName = (name: string) => name.replace(/\.[^.]+$/, "");

export const makeThumb = (f: File): Promise<string | undefined> =>
  new Promise((resolve) => {
    if (!f.type.startsWith("image/") || f.size > 30 * 1024 * 1024) return resolve(undefined);
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => {
      const s = 64;
      const c = document.createElement("canvas");
      const r = Math.min(s / img.width, s / img.height);
      c.width = Math.max(1, Math.round(img.width * r));
      c.height = Math.max(1, Math.round(img.height * r));
      c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/webp", 0.6));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(undefined);
    };
    img.src = url;
  });
