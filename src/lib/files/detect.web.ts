export type FileKind =
  | "image"
  | "svg"
  | "pdf"
  | "csv"
  | "json"
  | "zip"
  | "markdown"
  | "text"
  | "sql"
  | "yaml"
  | "xml"
  | "html"
  | "font"
  | "audio"
  | "video"
  | "unknown";

export const FILE_KIND_LABEL: Record<FileKind, string> = {
  image: "Image",
  svg: "SVG",
  pdf: "PDF",
  csv: "CSV",
  json: "JSON",
  zip: "ZIP archive",
  markdown: "Markdown",
  text: "Text",
  sql: "SQL",
  yaml: "YAML",
  xml: "XML",
  html: "HTML",
  font: "Font",
  audio: "Audio",
  video: "Video",
  unknown: "File",
};

export type Detection = {
  file: File;
  kind: FileKind;
  mime: string;
  format: string;
};

export type Signature = { kind: FileKind; mime: string; format: string };

const startsWith = (bytes: Uint8Array, sig: number[], offset = 0) => {
  if (bytes.length < offset + sig.length) return false;
  for (let i = 0; i < sig.length; i++) if (bytes[offset + i] !== sig[i]) return false;
  return true;
};

const ascii = (bytes: Uint8Array, start: number, end: number) => {
  let out = "";
  for (let i = start; i < Math.min(end, bytes.length); i++) out += String.fromCharCode(bytes[i]);
  return out;
};

export function sniffSignature(bytes: Uint8Array): Signature | null {
  if (startsWith(bytes, [137, 80, 78, 71, 13, 10, 26, 10])) return { kind: "image", mime: "image/png", format: "PNG" };
  if (startsWith(bytes, [255, 216, 255])) return { kind: "image", mime: "image/jpeg", format: "JPEG" };
  if (ascii(bytes, 0, 6) === "GIF87a" || ascii(bytes, 0, 6) === "GIF89a") return { kind: "image", mime: "image/gif", format: "GIF" };
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WEBP") return { kind: "image", mime: "image/webp", format: "WebP" };
  if (ascii(bytes, 4, 8) === "ftyp") {
    const brand = ascii(bytes, 8, 12);
    if (brand === "avif" || brand === "avis") return { kind: "image", mime: "image/avif", format: "AVIF" };
    if (["heic", "heix", "mif1", "msf1", "hevc"].includes(brand)) return { kind: "image", mime: "image/heic", format: "HEIC" };
  }
  if (startsWith(bytes, [66, 77])) return { kind: "image", mime: "image/bmp", format: "BMP" };
  if (startsWith(bytes, [73, 73, 42, 0]) || startsWith(bytes, [77, 77, 0, 42])) return { kind: "image", mime: "image/tiff", format: "TIFF" };
  if (startsWith(bytes, [0, 0, 1, 0])) return { kind: "image", mime: "image/x-icon", format: "ICO" };
  if (ascii(bytes, 0, 5) === "%PDF-") {
    const version = ascii(bytes, 5, 8).replace(/[^\d.]/g, "");
    return { kind: "pdf", mime: "application/pdf", format: version ? `PDF ${version}` : "PDF" };
  }
  if (startsWith(bytes, [0, 1, 0, 0]) || ascii(bytes, 0, 4) === "true") return { kind: "font", mime: "font/ttf", format: "TrueType" };
  if (ascii(bytes, 0, 4) === "OTTO") return { kind: "font", mime: "font/otf", format: "OpenType" };
  if (ascii(bytes, 0, 4) === "wOFF") return { kind: "font", mime: "font/woff", format: "WOFF" };
  if (ascii(bytes, 0, 4) === "wOF2") return { kind: "font", mime: "font/woff2", format: "WOFF2" };
  if (startsWith(bytes, [80, 75, 3, 4]) || startsWith(bytes, [80, 75, 5, 6])) return { kind: "zip", mime: "application/zip", format: "ZIP" };
  if (ascii(bytes, 0, 3) === "ID3" || (bytes[0] === 255 && (bytes[1] & 224) === 224 && (bytes[1] & 6) !== 0)) return { kind: "audio", mime: "audio/mpeg", format: "MP3" };
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WAVE") return { kind: "audio", mime: "audio/wav", format: "WAV" };
  if (ascii(bytes, 0, 4) === "fLaC") return { kind: "audio", mime: "audio/flac", format: "FLAC" };
  if (ascii(bytes, 0, 4) === "OggS") return { kind: "audio", mime: "audio/ogg", format: "Ogg" };
  if (ascii(bytes, 4, 8) === "ftyp") {
    const brand = ascii(bytes, 8, 12);
    if (/^(M4A |M4B )/.test(brand)) return { kind: "audio", mime: "audio/mp4", format: "M4A" };
    if (/^qt  /.test(brand)) return { kind: "video", mime: "video/quicktime", format: "QuickTime" };
    return { kind: "video", mime: "video/mp4", format: "MP4" };
  }
  if (startsWith(bytes, [26, 69, 223, 163])) return { kind: "video", mime: "video/webm", format: "WebM / Matroska" };
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 11) === "AVI") return { kind: "video", mime: "video/x-msvideo", format: "AVI" };
  return null;
}

const looksText = (bytes: Uint8Array) => {
  if (!bytes.length) return true;
  let suspicious = 0;
  for (const byte of bytes) {
    if (byte === 0) return false;
    if (byte < 9 || (byte > 13 && byte < 32)) suspicious++;
  }
  return suspicious / bytes.length < 0.02;
};

export function classifyText(text: string, ext = ""): FileKind {
  const head = text.trimStart();
  if (ext === "svg" || /^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE svg[^>]*>\s*)?<svg[\s>]/i.test(head)) return "svg";
  if (ext === "json" || ext === "geojson" || ext === "jsonl") return "json";
  if (ext === "csv" || ext === "tsv") return "csv";
  if (ext === "md" || ext === "markdown" || ext === "mdx") return "markdown";
  if (ext === "sql") return "sql";
  if (ext === "yaml" || ext === "yml") return "yaml";
  if (ext === "html" || ext === "htm" || /^<!doctype html/i.test(head) || /^<html[\s>]/i.test(head)) return "html";
  if (["xml", "rss", "atom", "plist", "xsd", "xsl", "kml", "gpx"].includes(ext) || /^<\?xml\s/.test(head)) return "xml";
  if (/^[{[]/.test(head) && (/^\[\s*$/.test(head) || /^[{[]\s*["{[\]}\d\-tfn]/.test(head))) return "json";
  if (/^\s*(select|insert|update|delete|create|alter|with|drop)\s/i.test(head)) return "sql";
  const lines = head.split(/\r?\n/, 6).filter(Boolean);
  if (lines.length >= 2) {
    for (const delimiter of [",", "\t", ";", "|"]) {
      const counts = lines.map((line) => line.split(delimiter).length - 1);
      if (counts[0] > 0 && counts.every((count) => count === counts[0])) return "csv";
    }
  }
  return /^#{1,6}\s|\n#{1,6}\s|\n[-*]\s|\[[^\]]+\]\([^)]+\)/.test(head) ? "markdown" : "text";
}

export async function detectFile(file: File): Promise<Detection> {
  const head = new Uint8Array(await file.slice(0, 512).arrayBuffer());
  const dot = file.name.lastIndexOf(".");
  const ext = dot >= 0 ? file.name.slice(dot + 1).toLowerCase() : "";
  const signature = sniffSignature(head);
  if (signature) return { file, ...signature, mime: file.type || signature.mime };
  if (looksText(head)) {
    const kind = classifyText(new TextDecoder("utf-8", { fatal: false }).decode(head), ext);
    return {
      file,
      kind,
      mime:
        file.type ||
        ({
          svg: "image/svg+xml",
          json: "application/json",
          csv: ext === "tsv" ? "text/tab-separated-values" : "text/csv",
          markdown: "text/markdown",
          sql: "application/sql",
          yaml: "application/yaml",
          xml: "application/xml",
          html: "text/html",
        } as Record<string, string>)[kind] ||
        "text/plain",
      format: kind === "text" ? (ext ? ext.toUpperCase() : "Text") : kind.toUpperCase(),
    };
  }
  return { file, kind: "unknown", mime: file.type || "application/octet-stream", format: ext ? ext.toUpperCase() : "Binary" };
}

export const detectFiles = (files: File[]) => Promise.all(files.map(detectFile));
