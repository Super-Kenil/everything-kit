export class UnsupportedFormatError extends Error {}

export type StripResult = { bytes: Uint8Array; removed: string[]; format: string };

const startsWith = (bytes: Uint8Array, sig: number[], at = 0) => sig.every((b, i) => bytes[at + i] === b);

function stripJpeg(bytes: Uint8Array): StripResult {
  const out: number[] = [0xff, 0xd8];
  const removed = new Set<string>();
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) throw new Error("Damaged JPEG");
    const marker = bytes[offset + 1];
    if (marker === 0xda) {
      for (let i = offset; i < bytes.length; i++) out.push(bytes[i]);
      break;
    }
    if (marker === 0xd9) {
      out.push(0xff, 0xd9);
      break;
    }
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      out.push(0xff, marker);
      offset += 2;
      continue;
    }
    const length = (bytes[offset + 2] << 8) | bytes[offset + 3];
    const end = offset + 2 + length;
    if (end > bytes.length) throw new Error("Damaged JPEG");
    if (marker === 0xe1) {
      const head = String.fromCharCode(...bytes.subarray(offset + 4, Math.min(end, offset + 10)));
      removed.add(head.startsWith("Exif") ? "EXIF" : "XMP");
    } else if (
      marker === 0xeb ||
      (marker === 0xe2 &&
        offset + 8 <= end &&
        bytes[offset + 4] === 0x4a &&
        bytes[offset + 5] === 0x50 &&
        bytes[offset + 6] === 0x02 &&
        bytes[offset + 7] === 0x11)
    ) {
      removed.add("C2PA");
    } else if (marker === 0xed) removed.add("IPTC");
    else if (marker === 0xfe) removed.add("Comment");
    else for (let i = offset; i < end; i++) out.push(bytes[i]);
    offset = end;
  }
  return { bytes: Uint8Array.from(out), removed: [...removed], format: "jpeg" };
}

function stripPng(bytes: Uint8Array): StripResult {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out: number[] = [...bytes.subarray(0, 8)];
  const removed = new Set<string>();
  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const length = view.getUint32(offset);
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    const end = offset + 12 + length;
    if (end > bytes.length) throw new Error("Damaged PNG");
    const drop = type === "eXIf" || type === "caBX" || type === "tEXt" || type === "zTXt" || type === "iTXt" || type === "tIME";
    if (drop) {
      if (type === "eXIf") removed.add("EXIF");
      else if (type === "caBX") removed.add("C2PA");
      else if (type === "tIME") removed.add("Time");
      else if (type === "iTXt" && String.fromCharCode(...bytes.subarray(offset + 8, Math.min(offset + 8 + length, offset + 25))) === "XML:com.adobe.xmp") {
        removed.add("XMP");
      } else removed.add("Text");
    } else for (let i = offset; i < end; i++) out.push(bytes[i]);
    offset = end;
    if (type === "IEND") break;
  }
  return { bytes: Uint8Array.from(out), removed: [...removed], format: "png" };
}

function stripWebp(bytes: Uint8Array): StripResult {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const removed = new Set<string>();
  const chunks: { type: string; data: Uint8Array }[] = [];
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const type = String.fromCharCode(...bytes.subarray(offset, offset + 4));
    const length = view.getUint32(offset + 4, true);
    if (offset + 8 + length > bytes.length) throw new Error("Damaged WebP");
    const data = bytes.subarray(offset + 8, offset + 8 + length);
    if (type === "EXIF") removed.add("EXIF");
    else if (type === "XMP ") removed.add("XMP");
    else if (type === "C2PA" || type === "c2pa" || type === "JUMB" || type === "jumb") removed.add("C2PA");
    else chunks.push({ type, data });
    offset += 8 + length + (length & 1);
  }
  if (chunks[0]?.type === "VP8X" && chunks[0].data.length >= 4) {
    const flags = new Uint8Array(chunks[0].data);
    flags[0] &= ~0x08 & ~0x04;
    chunks[0] = { type: "VP8X", data: flags };
  }
  const bodyLength = chunks.reduce((n, c) => n + 8 + c.data.length + (c.data.length & 1), 0);
  const out = new Uint8Array(12 + bodyLength);
  out.set(bytes.subarray(0, 4), 0);
  new DataView(out.buffer).setUint32(4, 4 + bodyLength, true);
  out.set(bytes.subarray(8, 12), 8);
  let at = 12;
  for (const chunk of chunks) {
    out.set(new TextEncoder().encode(chunk.type), at);
    new DataView(out.buffer).setUint32(at + 4, chunk.data.length, true);
    out.set(chunk.data, at + 8);
    at += 8 + chunk.data.length + (chunk.data.length & 1);
  }
  return { bytes: out, removed: [...removed], format: "webp" };
}

export function stripMetadata(bytes: Uint8Array): StripResult {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return stripJpeg(bytes);
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47])) return stripPng(bytes);
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) return stripWebp(bytes);
  throw new UnsupportedFormatError("This image format can't be cleaned losslessly.");
}
