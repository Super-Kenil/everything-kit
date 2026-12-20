export class UnsupportedFormatError extends Error {}

const u16be = (b: Uint8Array, i: number) => (b[i] << 8) | b[i + 1];
const ascii = (b: Uint8Array, i: number, len: number) => String.fromCharCode(...b.subarray(i, i + len));

function concatBytes(chunks: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(chunks.reduce((sum, c) => sum + c.length, 0)));
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

export function extractPalette(rgba: Uint8ClampedArray, count: number, opts: { maxSamples?: number; seed?: number } = {}) {
  const maxSamples = opts.maxSamples ?? 20000;
  const totalPixels = rgba.length / 4;
  const step = Math.max(1, Math.floor(totalPixels / maxSamples));
  const samples: Array<[number, number, number]> = [];
  for (let i = 0; i < totalPixels; i += step) {
    const off = 4 * i;
    if (rgba[off + 3] >= 128) samples.push([rgba[off], rgba[off + 1], rgba[off + 2]]);
  }
  if (!samples.length) return [];

  let rng = opts.seed ?? 7;
  const rand = () => (rng = (1664525 * rng + 0x3c6ef35f) >>> 0) / 0x100000000;
  const distSq = (a: [number, number, number], b: [number, number, number]) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

  const centers: Array<[number, number, number]> = [[...samples[Math.floor(rand() * samples.length)]]];
  while (centers.length < Math.min(count, samples.length)) {
    const d = samples.map((p) => Math.min(...centers.map((c) => distSq(p, c))));
    const total = d.reduce((s, v) => s + v, 0);
    if (total === 0) break;
    let pick = rand() * total;
    let idx = 0;
    while ((pick -= d[idx]) > 0 && idx < samples.length - 1) idx++;
    centers.push([...samples[idx]]);
  }

  const assign = new Int32Array(samples.length);
  for (let iter = 0; iter < 12; iter++) {
    for (let i = 0; i < samples.length; i++) {
      let best = 0;
      let bestD = Infinity;
      for (let k = 0; k < centers.length; k++) {
        const d = distSq(samples[i], centers[k]);
        if (d < bestD) {
          bestD = d;
          best = k;
        }
      }
      assign[i] = best;
    }
    const sums = centers.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < samples.length; i++) {
      const acc = sums[assign[i]];
      acc[0] += samples[i][0];
      acc[1] += samples[i][1];
      acc[2] += samples[i][2];
      acc[3]++;
    }
    sums.forEach((acc, k) => {
      if (acc[3]) centers[k] = [acc[0] / acc[3], acc[1] / acc[3], acc[2] / acc[3]];
    });
  }

  const counts = centers.map(() => 0);
  for (let i = 0; i < samples.length; i++) counts[assign[i]]++;

  return centers
    .map((c, idx) => ({ r: Math.round(c[0]), g: Math.round(c[1]), b: Math.round(c[2]), share: counts[idx] / samples.length }))
    .filter((s) => s.share > 0)
    .sort((a, b) => b.share - a.share);
}

export function gridTiles(w: number, h: number, cols: number, rows: number) {
  const tw = Math.floor(w / cols);
  const th = Math.floor(h / rows);
  const out: Array<{ x: number; y: number; w: number; h: number; row: number; col: number }> = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      out.push({
        x: c * tw,
        y: r * th,
        w: c === cols - 1 ? w - c * tw : tw,
        h: r === rows - 1 ? h - r * th : th,
        row: r,
        col: c,
      });
    }
  }
  return out;
}

const PNG_SIG = [137, 80, 78, 71, 13, 10, 26, 10];
const PNG_META_CHUNKS = new Set(["tEXt", "zTXt", "iTXt", "eXIf", "tIME"]);

function readJpegOrientation(bytes: Uint8Array): number {
  let pos = 2;
  while (pos + 4 < bytes.length && bytes[pos] === 255) {
    const marker = bytes[pos + 1];
    if (marker === 218) break;
    const len = u16be(bytes, pos + 2);
    if (marker === 225 && ascii(bytes, pos + 4, 4) === "Exif") {
      const base = pos + 10;
      const le = bytes[base] === 73;
      const r16 = (off: number) => (le ? bytes[base + off] | (bytes[base + off + 1] << 8) : (bytes[base + off] << 8) | bytes[base + off + 1]);
      const ifdOff = le
        ? (bytes[base + 4] | (bytes[base + 5] << 8) | (bytes[base + 6] << 16) | (bytes[base + 7] << 24)) >>> 0
        : ((bytes[base + 4] << 24) | (bytes[base + 5] << 16) | (bytes[base + 6] << 8) | bytes[base + 7]) >>> 0;
      const count = r16(ifdOff);
      for (let i = 0; i < count; i++) {
        const entry = ifdOff + 2 + 12 * i;
        if (r16(entry) === 274) return r16(entry + 8) || 1;
      }
    }
    pos += 2 + len;
  }
  return 1;
}

export function stripMetadata(bytes: Uint8Array): { bytes: Uint8Array<ArrayBuffer>; removed: string[]; format: "jpeg" | "png" | "webp" } {
  if (bytes[0] === 255 && bytes[1] === 216) {
    const ori = readJpegOrientation(bytes);
    const out: Uint8Array[] = [bytes.subarray(0, 2)];
    const removed = new Set<string>();
    let pos = 2;
    let wroteOri = false;
    const injectOri = () => {
      if (wroteOri || ori === 1) {
        wroteOri = true;
        return;
      }
      const exifBody = [69, 120, 105, 102, 0, 0, 77, 77, 0, 42, 0, 0, 0, 8, 0, 1, 1, 18, 0, 3, 0, 0, 0, 1, 0, ori & 255, 0, 0, 0, 0, 0, 0];
      const len = exifBody.length + 2;
      out.push(Uint8Array.from([255, 225, len >> 8, len & 255, ...exifBody]));
      wroteOri = true;
    };

    while (pos < bytes.length) {
      if (bytes[pos] !== 255) throw new UnsupportedFormatError("Corrupt JPEG segment structure");
      const marker = bytes[pos + 1];
      if (marker === 216 || (marker >= 208 && marker <= 215) || marker === 1 || marker === 255) {
        out.push(bytes.subarray(pos, pos + 2));
        pos += 2;
        continue;
      }
      if (marker === 218 || marker === 217) {
        injectOri();
        out.push(bytes.subarray(pos));
        break;
      }
      const len = u16be(bytes, pos + 2);
      const seg = bytes.subarray(pos, pos + 2 + len);
      const head = ascii(bytes, pos + 4, 12);
      let drop = false;
      if (marker === 225) {
        drop = true;
        removed.add(head.startsWith("Exif") ? "EXIF" : head.startsWith("http://ns.adobe") ? "XMP" : "APP1");
      } else if (marker === 226 && !head.startsWith("ICC_PROFILE")) {
        drop = true;
        removed.add(head.startsWith("MPF") ? "MPF" : "APP2");
      } else if ((marker >= 227 && marker <= 237) || marker === 239) {
        drop = true;
        removed.add(marker === 237 ? "IPTC / Photoshop" : `APP${marker - 224}`);
      } else if (marker === 254) {
        drop = true;
        removed.add("Comment");
      }
      if (!drop) out.push(seg);
      if (marker === 224 || !drop) injectOri();
      pos += 2 + len;
    }
    return { bytes: concatBytes(out), removed: [...removed], format: "jpeg" };
  }

  if (PNG_SIG.every((v, i) => bytes[i] === v)) {
    const out: Uint8Array[] = [bytes.subarray(0, 8)];
    const removed = new Set<string>();
    let pos = 8;
    while (pos + 8 <= bytes.length) {
      const len = ((bytes[pos] << 24) | (bytes[pos + 1] << 16) | (bytes[pos + 2] << 8) | bytes[pos + 3]) >>> 0;
      const type = ascii(bytes, pos + 4, 4);
      const end = pos + 12 + len;
      if (PNG_META_CHUNKS.has(type)) {
        removed.add(type === "eXIf" ? "EXIF" : type === "tIME" ? "Timestamp" : "Text chunks");
      } else {
        out.push(bytes.subarray(pos, end));
      }
      pos = end;
      if (type === "IEND") break;
    }
    return { bytes: concatBytes(out), removed: [...removed], format: "png" };
  }

  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") {
    const out: Uint8Array[] = [];
    const removed = new Set<string>();
    let pos = 12;
    while (pos + 8 <= bytes.length) {
      const id = ascii(bytes, pos, 4);
      const size = (bytes[pos + 4] | (bytes[pos + 5] << 8) | (bytes[pos + 6] << 16) | (bytes[pos + 7] << 24)) >>> 0;
      const end = pos + 8 + size + (size & 1);
      if (id === "EXIF" || id === "XMP ") removed.add(id.trim());
      else {
        const chunk = bytes.slice(pos, end);
        if (id === "VP8X") chunk[8] &= -13;
        out.push(chunk);
      }
      pos = end;
    }
    const payload = concatBytes(out);
    const header = new Uint8Array(12);
    header.set(bytes.subarray(0, 12));
    const totalLen = payload.length + 4;
    header[4] = totalLen & 255;
    header[5] = (totalLen >> 8) & 255;
    header[6] = (totalLen >> 16) & 255;
    header[7] = (totalLen >> 24) & 255;
    return { bytes: concatBytes([header, payload]), removed: [...removed], format: "webp" };
  }

  throw new UnsupportedFormatError("Lossless metadata removal supports JPEG, PNG and WebP.");
}
