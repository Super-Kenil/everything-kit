import { unzlibSync } from "fflate";

export interface FontMeta {
  format: string;
  tables: string[];
  copyright?: string;
  family?: string;
  subfamily?: string;
  fullName?: string;
  version?: string;
  postscriptName?: string;
  manufacturer?: string;
  designer?: string;
  license?: string;
  unitsPerEm?: number;
  glyphCount?: number;
}

const tagAt = (view: DataView, offset: number) =>
  String.fromCharCode(
    view.getUint8(offset),
    view.getUint8(offset + 1),
    view.getUint8(offset + 2),
    view.getUint8(offset + 3)
  );

function readSfntTables(view: DataView, baseOffset = 0): Map<string, DataView> {
  const numTables = view.getUint16(baseOffset + 4);
  const tables = new Map<string, DataView>();
  for (let i = 0; i < numTables; i++) {
    const entry = baseOffset + 12 + 16 * i;
    const offset = view.getUint32(entry + 8);
    const length = view.getUint32(entry + 12);
    if (offset + length <= view.byteLength) {
      tables.set(tagAt(view, entry), new DataView(view.buffer, view.byteOffset + offset, length));
    }
  }
  return tables;
}

function readWoffTables(view: DataView): Map<string, DataView> {
  const numTables = view.getUint16(12);
  const tables = new Map<string, DataView>();
  for (let i = 0; i < numTables; i++) {
    const entry = 44 + 20 * i;
    const tag = tagAt(view, entry);
    const offset = view.getUint32(entry + 4);
    const compLen = view.getUint32(entry + 8);
    const origLen = view.getUint32(entry + 12);
    if (!["name", "head", "maxp"].includes(tag)) {
      tables.set(tag, new DataView(new ArrayBuffer(0)));
      continue;
    }
    const raw = new Uint8Array(view.buffer, view.byteOffset + offset, compLen);
    const uncompressed = compLen < origLen ? unzlibSync(raw) : raw;
    tables.set(tag, new DataView(uncompressed.buffer, uncompressed.byteOffset, uncompressed.byteLength));
  }
  return tables;
}

function decodeUtf16Be(view: DataView, offset: number, length: number): string {
  let out = "";
  for (let i = 0; i + 1 < length; i += 2) {
    out += String.fromCharCode(view.getUint16(offset + i));
  }
  return out;
}

function parseNameTable(view: DataView): Map<number, string> {
  const out = new Map<number, string>();
  if (view.byteLength < 6) return out;
  const count = view.getUint16(2);
  const strOffset = view.getUint16(4);
  const records: { id: number; rank: number; value: string }[] = [];

  for (let i = 0; i < count; i++) {
    const rec = 6 + 12 * i;
    if (rec + 12 > view.byteLength) break;
    const platform = view.getUint16(rec);
    const lang = view.getUint16(rec + 4);
    const nameId = view.getUint16(rec + 6);
    const len = view.getUint16(rec + 8);
    const off = strOffset + view.getUint16(rec + 10);
    if (off + len > view.byteLength) continue;

    let value: string;
    let rank: number;
    if (platform === 3 || platform === 0) {
      value = decodeUtf16Be(view, off, len);
      rank = +(platform !== 3 || lang !== 1033);
    } else if (platform === 1) {
      value = String.fromCharCode(...new Uint8Array(view.buffer, view.byteOffset + off, len));
      rank = 2;
    } else {
      continue;
    }
    records.push({ id: nameId, rank, value: value.replace(/\0/g, "").trim() });
  }

  records.sort((a, b) => a.rank - b.rank);
  for (const r of records) {
    if (!out.has(r.id) && r.value) out.set(r.id, r.value);
  }
  return out;
}

export function readFontMeta(buffer: ArrayBuffer): FontMeta {
  const view = new DataView(buffer);
  if (view.byteLength < 12) return { format: "Unknown", tables: [] };

  const sig = tagAt(view, 0);
  if (sig === "wOF2") return { format: "WOFF2", tables: [] };

  let format: string;
  let tables: Map<string, DataView>;
  if (sig === "wOFF") {
    format = "WOFF";
    tables = readWoffTables(view);
  } else if (sig === "ttcf") {
    format = "Collection";
    tables = readSfntTables(view, view.getUint32(12));
  } else if (sig === "OTTO") {
    format = "OpenType";
    tables = readSfntTables(view);
  } else if (view.getUint32(0) === 65536 || sig === "true") {
    format = "TrueType";
    tables = readSfntTables(view);
  } else {
    return { format: "Unknown", tables: [] };
  }

  const meta: FontMeta = {
    format,
    tables: [...tables.keys()].sort(),
  };

  const nameTable = tables.get("name");
  if (nameTable) {
    const names = parseNameTable(nameTable);
    meta.copyright = names.get(0);
    meta.family = names.get(16) ?? names.get(1);
    meta.subfamily = names.get(17) ?? names.get(2);
    meta.fullName = names.get(4);
    meta.version = names.get(5);
    meta.postscriptName = names.get(6);
    meta.manufacturer = names.get(8);
    meta.designer = names.get(9);
    meta.license = names.get(13);
  }

  const headTable = tables.get("head");
  if (headTable && headTable.byteLength >= 20) {
    meta.unitsPerEm = headTable.getUint16(18);
  }

  const maxpTable = tables.get("maxp");
  if (maxpTable && maxpTable.byteLength >= 6) {
    meta.glyphCount = maxpTable.getUint16(4);
  }

  return meta;
}
