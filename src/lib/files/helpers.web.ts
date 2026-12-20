import { formatBytes } from "@/lib/text/helpers";
import { downloadBlob, formatPercent, sanitizeArchivePath, sanitizeFilename, uniqueName, buildZip } from "@/lib/design/helpers";

export { baseName } from "@/lib/files";
export { buildZip, downloadBlob, formatBytes, formatPercent, sanitizeArchivePath, sanitizeFilename, uniqueName };

export const extName = (name: string) => {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
};

export const formatDate = (value: number | Date) =>
  new Date(value).toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

export const formatNumber = (value: number, maxDp = 2) =>
  Number.isFinite(value) ? value.toLocaleString(undefined, { maximumFractionDigits: maxDp }) : "-";

export const relativeTime = (value: number, now = Date.now()) => {
  const seconds = Math.round((now - value) / 1000);
  if (seconds < -45) return `in ${seconds > -3600 ? `${Math.round(-seconds / 60)}m` : seconds > -86400 ? `${Math.round(-seconds / 3600)}h` : `${Math.round(-seconds / 86400)}d`}`;
  if (seconds < 45) return "just now";
  if (seconds < 3600) return `${Math.round(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.round(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.round(seconds / 86400)}d ago`;
  return new Date(value).toLocaleDateString();
};

export const timestampSuffix = (date = new Date()) => {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
};

export const downloadText = (text: string, filename: string, mime = "text/plain;charset=utf-8") => {
  downloadBlob(new Blob([text], { type: mime }), filename);
};

export const typeGroup = (file: File) => {
  const type = file.type;
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (type.startsWith("image/")) return "Images";
  if (type.startsWith("video/")) return "Video";
  if (type.startsWith("audio/")) return "Audio";
  if (type === "application/pdf") return "PDF";
  if (/^(zip|rar|7z|gz|tar|bz2|xz|tgz)$/.test(ext)) return "Archives";
  if (/^(docx?|xlsx?|pptx?|odt|ods|odp|rtf|pages|numbers|key|epub)$/.test(ext)) return "Documents";
  if (/^(js|ts|tsx|jsx|py|rb|go|rs|java|c|cpp|h|cs|php|swift|kt|sh|css|scss|html|vue|svelte)$/.test(ext)) return "Code";
  if (/^(json|csv|tsv|xml|yaml|yml|sql|parquet|db|sqlite)$/.test(ext)) return "Data";
  if (type.startsWith("text/") || /^(txt|md|log)$/.test(ext)) return "Text";
  if (/^(ttf|otf|woff2?)$/.test(ext)) return "Fonts";
  return "Other";
};

export type ZipEntry = {
  name: string;
  compressedSize: number;
  size: number;
  method: number;
  encrypted: boolean;
  isDirectory: boolean;
  modified: Date | null;
  crc32: number;
};

export const ZIP_METHODS: Record<number, string> = {
  0: "Stored",
  8: "Deflate",
  9: "Deflate64",
  12: "BZIP2",
  14: "LZMA",
  93: "Zstandard",
  99: "AES",
};

export class ZipFormatError extends Error {}

export function readZipDirectory(bytes: Uint8Array): ZipEntry[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u64 = (offset: number) => Number(view.getBigUint64(offset, true));
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new ZipFormatError("No ZIP directory found, the file may be truncated or not a ZIP archive.");
  let entries = view.getUint16(end + 10, true);
  let offset = view.getUint32(end + 16, true);
  if (entries === 0xffff || offset === 0xffffffff) {
    const locator = end - 20;
    if (locator >= 0 && view.getUint32(locator, true) === 0x07064b50) {
      const record = u64(locator + 8);
      if (view.getUint32(record, true) === 0x06064b50) {
        entries = u64(record + 32);
        offset = u64(record + 48);
      }
    }
  }
  const out: ZipEntry[] = [];
  const utf8 = new TextDecoder();
  const latin1 = new TextDecoder("latin1");
  for (let i = 0; i < entries; i++) {
    if (offset + 46 > bytes.length || view.getUint32(offset, true) !== 0x02014b50) throw new ZipFormatError("The ZIP directory is damaged.");
    const flags = view.getUint16(offset + 8, true);
    const method = view.getUint16(offset + 10, true);
    const time = view.getUint16(offset + 12, true);
    const date = view.getUint16(offset + 14, true);
    const crc32 = view.getUint32(offset + 16, true);
    let compressedSize = view.getUint32(offset + 20, true);
    let size = view.getUint32(offset + 24, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const name = (flags & 0x800 ? utf8 : latin1).decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
    let extra = offset + 46 + nameLength;
    const extraEnd = extra + extraLength;
    while (extra + 4 <= extraEnd) {
      const field = view.getUint16(extra, true);
      const length = view.getUint16(extra + 2, true);
      if (field === 1) {
        let at = extra + 4;
        if (size === 0xffffffff) {
          size = u64(at);
          at += 8;
        }
        if (compressedSize === 0xffffffff) compressedSize = u64(at);
      }
      extra += 4 + length;
    }
    const modified = date ? new Date(1980 + (date >> 9), ((date >> 5) & 15) - 1, date & 31, time >> 11, (time >> 5) & 63, (time & 31) * 2) : null;
    out.push({
      name,
      compressedSize,
      size,
      method,
      encrypted: (flags & 1) === 1,
      isDirectory: name.endsWith("/"),
      modified: modified && !Number.isNaN(modified.getTime()) ? modified : null,
      crc32,
    });
    offset = extraEnd + commentLength;
  }
  return out;
}

const toBase64 = (bytes: Uint8Array) => {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
};

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

export type HashResult = { algorithm: string; hex: string; base64: string };

export const HASH_ALGORITHMS = ["SHA-256", "SHA-384", "SHA-512", "SHA-1"];

export async function hashBytes(algorithm: string, data: ArrayBuffer | Uint8Array): Promise<HashResult> {
  const source = data instanceof Uint8Array ? (data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer) : data;
  const digest = await crypto.subtle.digest(algorithm, source);
  return { algorithm, hex: hex(new Uint8Array(digest)), base64: toBase64(new Uint8Array(digest)) };
}

export const hashText = (algorithm: string, text: string) => hashBytes(algorithm, new TextEncoder().encode(text));

export async function hmac(algorithm: string, key: string, message: string): Promise<HashResult> {
  const encoder = new TextEncoder();
  const imported = await crypto.subtle.importKey("raw", encoder.encode(key), { name: "HMAC", hash: algorithm }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", imported, encoder.encode(message));
  return { algorithm, hex: hex(new Uint8Array(signature)), base64: toBase64(new Uint8Array(signature)) };
}

export const hashesMatch = (a: string, b: string) => {
  const normalize = (value: string) => value.trim().toLowerCase().replace(/^sha\d+[-:]/, "");
  return normalize(a) === normalize(b);
};

export type ErrorInfo = { title: string; reason?: string; action?: string };

export class UserFacingError extends Error {
  info: ErrorInfo;
  constructor(info: ErrorInfo) {
    super(info.title);
    this.info = info;
    this.name = "UserFacingError";
  }
}

export const COMMON_ERRORS = {
  imageDecode: {
    title: "This image could not be opened.",
    reason: "The file may be corrupted, or it uses a format this browser cannot decode (HEIC and some TIFFs are not supported everywhere).",
    action: "Try converting it to PNG or JPEG first, or try another image.",
  },
  imageEncode: {
    title: "The image could not be exported.",
    reason: "This browser may not support encoding the selected format, or the output is too large.",
    action: "Try PNG or JPEG, or reduce the output dimensions.",
  },
  pdfOpen: {
    title: "This PDF could not be processed.",
    reason: "It may be encrypted, corrupted, or unsupported by this browser.",
    action: "Try another PDF, or remove the password using the original application.",
  },
  pdfExport: {
    title: "The PDF could not be saved.",
    reason: "Some pages may use features that cannot be rewritten in the browser, or memory ran out.",
    action: "Try exporting fewer pages at a time.",
  },
  csvParse: {
    title: "This file could not be read as CSV.",
    reason: "It may not be a delimited text file, or it uses an unusual encoding.",
    action: "Check the file is plain-text CSV/TSV saved as UTF-8.",
  },
  zip: {
    title: "This archive could not be opened.",
    reason: "It may be corrupted, encrypted, or use a compression method browsers cannot decode.",
    action: "Try re-creating the archive with standard ZIP compression.",
  },
  fileRead: { title: "The file could not be read.", reason: "It may have been moved, deleted, or the browser lost permission to read it.", action: "Choose the file again." },
  storage: {
    title: "Local storage is unavailable.",
    reason: "This browser blocked access to IndexedDB, which can happen in private browsing or when storage is full.",
    action: "Exit private mode or free up space. Your work can still be exported as files.",
  },
};

export const isMemoryError = (error: unknown) => {
  const message = String((error as Error)?.message ?? error).toLowerCase();
  return (
    (error as Error)?.name === "RangeError" ||
    message.includes("out of memory") ||
    message.includes("allocation failed") ||
    message.includes("array buffer allocation") ||
    message.includes("invalid array length") ||
    (message.includes("canvas") && message.includes("too large"))
  );
};

export const describeError = (error: unknown, fallback: ErrorInfo): ErrorInfo => {
  if (error instanceof UserFacingError) return error.info;
  if (isMemoryError(error)) {
    return {
      title: fallback.title,
      reason: "The browser ran out of memory for this operation. Very large files can exceed what a browser tab can hold.",
      action: "Try a smaller file, close other tabs, or reduce the output size.",
    };
  }
  if ((error as { code?: string })?.code === "timeout") {
    return { title: fallback.title, reason: "The operation took too long and was stopped to keep the app responsive.", action: fallback.action };
  }
  return fallback;
};

export type PathedFile = { file: File; path: string };

const walkEntry = async (entry: FileSystemEntry, prefix: string, out: PathedFile[]): Promise<void> => {
  if (entry.isFile) {
    const file = await new Promise<File>((resolve, reject) => (entry as FileSystemFileEntry).file(resolve, reject));
    out.push({ file, path: prefix + entry.name });
  } else if (entry.isDirectory) {
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    for (;;) {
      const entries = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
      if (!entries.length) break;
      for (const child of entries) await walkEntry(child, `${prefix}${entry.name}/`, out);
    }
  }
};

export async function filesFromDataTransfer(dataTransfer: DataTransfer): Promise<PathedFile[]> {
  const entries = Array.from(dataTransfer.items ?? [])
    .map((item) => item.webkitGetAsEntry?.() ?? null)
    .filter((entry): entry is FileSystemEntry => entry !== null);
  if (!entries.length) return Array.from(dataTransfer.files).map((file) => ({ file, path: file.name }));
  const out: PathedFile[] = [];
  for (const entry of entries) await walkEntry(entry, "", out);
  return out;
}

export const filesFromInput = (files: FileList | File[]): PathedFile[] =>
  Array.from(files).map((file) => ({ file, path: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name }));
