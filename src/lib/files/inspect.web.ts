import { inflateSync } from "fflate";

export type FontMeta = {
  family?: string;
  subfamily?: string;
  fullName?: string;
  version?: string;
  glyphCount?: number;
  designer?: string;
  manufacturer?: string;
};

const tag = (view: DataView, offset: number) => String.fromCharCode(view.getUint8(offset), view.getUint8(offset + 1), view.getUint8(offset + 2), view.getUint8(offset + 3));

export function readFontMeta(buffer: ArrayBuffer): FontMeta {
  const view = new DataView(buffer);
  const signature = tag(view, 0);
  let tables: { tag: string; offset: number; length: number }[] = [];
  let base = 0;
  if (signature === "wOFF") {
    const count = view.getUint16(12, true);
    for (let i = 0; i < count; i++) {
      const record = 44 + i * 20;
      tables.push({ tag: tag(view, record), offset: view.getUint32(record + 4, true), length: view.getUint32(record + 8, true) });
    }
  } else if (signature === "wOF2" || signature === "ttcf") {
    return {};
  } else {
    const count = view.getUint16(4);
    for (let i = 0; i < count; i++) {
      const record = 12 + i * 16;
      tables.push({ tag: tag(view, record), offset: view.getUint32(record + 8), length: view.getUint32(record + 12) });
    }
  }

  const readTable = (name: string): DataView | null => {
    const table = tables.find((entry) => entry.tag === name);
    if (!table) return null;
    const bytes = new Uint8Array(buffer, table.offset, Math.min(table.length, buffer.byteLength - table.offset));
    let data = bytes;
    if (signature === "wOFF" && name !== "head") {
      try {
        data = inflateSync(bytes);
      } catch {
        data = bytes;
      }
    }
    return new DataView(data.buffer, data.byteOffset, data.byteLength);
  };

  const meta: FontMeta = {};
  const name = readTable("name");
  if (name) {
    const count = name.getUint16(2);
    const strings = name.getUint16(4);
    const names: Record<number, string> = {};
    for (let i = 0; i < count; i++) {
      const record = 6 + i * 12;
      const platform = name.getUint16(record);
      const nameId = name.getUint16(record + 6);
      const length = name.getUint16(record + 8);
      const offset = name.getUint16(record + 10);
      if (names[nameId]) continue;
      let value = "";
      if (platform === 3 || platform === 0) {
        for (let j = 0; j < length; j += 2) value += String.fromCharCode(name.getUint16(strings + offset + j));
      } else {
        for (let j = 0; j < length; j++) value += String.fromCharCode(name.getUint8(strings + offset + j));
      }
      names[nameId] = value.replace(/\0/g, "").trim();
    }
    meta.family = names[1];
    meta.subfamily = names[2];
    meta.fullName = names[4];
    meta.version = names[5];
    meta.manufacturer = names[8];
    meta.designer = names[9];
  }
  const maxp = readTable("maxp");
  if (maxp) meta.glyphCount = maxp.getUint16(4);
  return meta;
}

export type JsonStats = { depth: number; keys: number; uniqueKeys: number; objects: number; arrays: number };

export function jsonStats(text: string): JsonStats {
  const root = JSON.parse(text);
  const unique = new Set<string>();
  let depth = 0;
  let keys = 0;
  let objects = 0;
  let arrays = 0;
  const walk = (value: unknown, level: number) => {
    depth = Math.max(depth, level);
    if (Array.isArray(value)) {
      arrays++;
      for (const item of value) walk(item, level + 1);
    } else if (value && typeof value === "object") {
      objects++;
      for (const [key, item] of Object.entries(value)) {
        keys++;
        unique.add(key);
        walk(item, level + 1);
      }
    }
  };
  walk(root, 0);
  return { depth, keys, uniqueKeys: unique.size, objects, arrays };
}

export type CsvInfo = { rows: number; columns: number; delimiter: string; header: string[] };

export function csvInfo(text: string, totalLines: number): CsvInfo {
  const lines = text.split(/\r?\n/).filter(Boolean).slice(0, 6);
  let delimiter = ",";
  let best = 0;
  for (const candidate of [",", "\t", ";", "|"]) {
    const counts = lines.map((line) => line.split(candidate).length - 1);
    if (counts[0] > best && counts.every((count) => count === counts[0])) {
      best = counts[0];
      delimiter = candidate;
    }
  }
  const header = (lines[0] ?? "").split(delimiter);
  return { rows: totalLines, columns: header.length, delimiter, header };
}

export type SvgInfo = { width?: string; height?: string; viewBox?: string; elements: number; scripts: number; externalRefs: number };

export function svgInfo(text: string): SvgInfo {
  const doc = new DOMParser().parseFromString(text, "image/svg+xml");
  const svg = doc.querySelector("svg");
  const externalRefs = Array.from(doc.querySelectorAll("[href], [src]")).filter((el) => {
    const value = el.getAttribute("href") ?? el.getAttribute("src") ?? "";
    return /^(https?:)?\/\//.test(value);
  }).length;
  return {
    width: svg?.getAttribute("width") ?? undefined,
    height: svg?.getAttribute("height") ?? undefined,
    viewBox: svg?.getAttribute("viewBox") ?? undefined,
    elements: svg ? svg.querySelectorAll("*").length : 0,
    scripts: doc.querySelectorAll("script").length,
    externalRefs,
  };
}

export type TextInfo = { encoding: string; lineEndings: string; lines: number; characters: number; sampled: boolean };

export function textInfo(bytes: Uint8Array, sampled = false): TextInfo {
  let encoding = "UTF-8";
  let data = bytes;
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    encoding = "UTF-8 with BOM";
    data = bytes.subarray(3);
  } else if (bytes[0] === 0xff && bytes[1] === 0xfe) encoding = "UTF-16 LE";
  else if (bytes[0] === 0xfe && bytes[1] === 0xff) encoding = "UTF-16 BE";
  let text = "";
  if (encoding.startsWith("UTF-16")) text = new TextDecoder(encoding === "UTF-16 LE" ? "utf-16le" : "utf-16be").decode(bytes.subarray(2));
  else {
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(sampled ? data.subarray(0, Math.max(0, data.length - 4)) : data);
    } catch {
      encoding = "Not valid UTF-8";
      text = new TextDecoder("utf-8").decode(data);
    }
  }
  const crlf = (text.match(/\r\n/g) ?? []).length;
  const lf = (text.match(/(?<!\r)\n/g) ?? []).length;
  const cr = (text.match(/\r(?!\n)/g) ?? []).length;
  const endings = [crlf && "CRLF", lf && "LF", cr && "CR"].filter(Boolean) as string[];
  return {
    encoding,
    lineEndings: endings.length === 0 ? "None" : endings.length > 1 ? "Mixed" : endings[0],
    lines: crlf + lf + cr + (text.length ? 1 : 0),
    characters: [...text].length,
    sampled,
  };
}
