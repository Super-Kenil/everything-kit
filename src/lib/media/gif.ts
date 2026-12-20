/* Minimal GIF encoder + decoder, ported from the decompiled Jellykit worker. */

type Rgb = [number, number, number];

/* -------------------------------------------------------------------------- */
/* Quantization                                                               */
/* -------------------------------------------------------------------------- */

type ColorCount = { r: number; g: number; b: number; count: number };

function channelRanges(box: ColorCount[]): [number, number, number] {
  let rMin = 255, rMax = 0, gMin = 255, gMax = 0, bMin = 255, bMax = 0;
  for (const color of box) {
    if (color.r < rMin) rMin = color.r;
    if (color.r > rMax) rMax = color.r;
    if (color.g < gMin) gMin = color.g;
    if (color.g > gMax) gMax = color.g;
    if (color.b < bMin) bMin = color.b;
    if (color.b > bMax) bMax = color.b;
  }
  return [rMax - rMin, gMax - gMin, bMax - bMin];
}

export function quantize(rgba: Uint8ClampedArray, maxColors = 256): Rgb[] {
  const counts = new Map<number, number>();
  for (let index = 0; index < rgba.length; index += 4) {
    if (rgba[index + 3] < 128) continue;
    const key = (rgba[index] << 16) | (rgba[index + 1] << 8) | rgba[index + 2];
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  let colors: ColorCount[] = [...counts].map(([key, count]) => ({ r: (key >> 16) & 255, g: (key >> 8) & 255, b: key & 255, count }));
  if (!colors.length) colors = [{ r: 0, g: 0, b: 0, count: 1 }];
  const boxes: ColorCount[][] = [colors];
  while (boxes.length < maxColors) {
    let best = -1;
    let bestScore = 0;
    boxes.forEach((box, index) => {
      if (box.length < 2) return;
      const score = Math.max(...channelRanges(box)) * box.length;
      if (score > bestScore) {
        bestScore = score;
        best = index;
      }
    });
    if (best < 0) break;
    const box = boxes[best];
    const ranges = channelRanges(box);
    const channel = ranges.indexOf(Math.max(...ranges));
    const key = channel === 0 ? "r" : channel === 1 ? "g" : "b";
    box.sort((a, b) => a[key] - b[key]);
    const total = box.reduce((sum, color) => sum + color.count, 0);
    let acc = 0;
    let split = 1;
    for (let index = 0; index < box.length - 1; index++) {
      acc += box[index].count;
      if (acc >= total / 2) {
        split = index + 1;
        break;
      }
    }
    boxes.splice(best, 1, box.slice(0, split), box.slice(split));
  }
  return boxes.map((box) => {
    const total = box.reduce((sum, color) => sum + color.count, 0) || 1;
    return [
      Math.round(box.reduce((sum, color) => sum + color.r * color.count, 0) / total),
      Math.round(box.reduce((sum, color) => sum + color.g * color.count, 0) / total),
      Math.round(box.reduce((sum, color) => sum + color.b * color.count, 0) / total),
    ] as Rgb;
  });
}

export function applyPalette(rgba: Uint8ClampedArray, palette: Rgb[]): Uint8Array {
  const out = new Uint8Array(rgba.length / 4);
  const cache = new Map<number, number>();
  for (let index = 0, pixel = 0; index < rgba.length; index += 4, pixel++) {
    const key = (rgba[index] << 16) | (rgba[index + 1] << 8) | rgba[index + 2];
    let found = cache.get(key);
    if (found === undefined) {
      let best = 0;
      let bestDistance = Infinity;
      for (let entry = 0; entry < palette.length; entry++) {
        const dr = palette[entry][0] - rgba[index];
        const dg = palette[entry][1] - rgba[index + 1];
        const db = palette[entry][2] - rgba[index + 2];
        const distance = dr * dr + dg * dg + db * db;
        if (distance < bestDistance) {
          bestDistance = distance;
          best = entry;
        }
      }
      cache.set(key, (found = best));
    }
    out[pixel] = found;
  }
  return out;
}

/* -------------------------------------------------------------------------- */
/* LZW                                                                        */
/* -------------------------------------------------------------------------- */

function lzwEncode(indices: Uint8Array, minCodeSize: number): Uint8Array {
  const HASH_SIZE = 5003;
  const MASKS = [0, 1, 3, 7, 15, 31, 63, 127, 255, 511, 1023, 2047, 4095, 8191, 16383, 32767, 65535];
  const out: number[] = [];
  const block = new Uint8Array(256);
  let blockPos = 0;
  const hashKeys = new Int32Array(HASH_SIZE).fill(-1);
  const hashVals = new Int32Array(HASH_SIZE);
  let bitBuffer = 0;
  let bitCount = 0;
  const minCode = Math.max(2, minCodeSize);
  const clear = 1 << minCode;
  const eoi = clear + 1;
  let codeSize = minCode + 1;
  let maxCode = (1 << codeSize) - 1;
  let next = clear + 2;
  let resetPending = false;
  let prefix = indices[0];

  const writeBlock = () => {
    if (blockPos > 0) {
      out.push(blockPos, ...block.subarray(0, blockPos));
      blockPos = 0;
    }
  };

  const emit = (code: number) => {
    bitBuffer &= MASKS[bitCount];
    bitBuffer = bitCount > 0 ? bitBuffer | (code << bitCount) : code;
    bitCount += codeSize;
    while (bitCount >= 8) {
      block[blockPos++] = bitBuffer & 255;
      if (blockPos >= 254) writeBlock();
      bitBuffer >>= 8;
      bitCount -= 8;
    }
    if (next > maxCode || resetPending) {
      if (resetPending) {
        codeSize = minCode + 1;
        maxCode = (1 << codeSize) - 1;
        resetPending = false;
      } else {
        codeSize++;
        maxCode = codeSize === 12 ? 1 << codeSize : (1 << codeSize) - 1;
      }
    }
    if (code === eoi) {
      while (bitCount > 0) {
        block[blockPos++] = bitBuffer & 255;
        if (blockPos >= 254) writeBlock();
        bitBuffer >>= 8;
        bitCount -= 8;
      }
      writeBlock();
    }
  };

  emit(clear);
  const shift = 8 - Math.ceil(Math.log2(65536 / HASH_SIZE));

  for (let index = 1; index < indices.length; index++) {
    const value = indices[index];
    const key = (value << 12) + prefix;
    let hash = (value << shift) ^ prefix;
    let found = false;
    if (hashKeys[hash] === key) {
      prefix = hashVals[hash];
      found = true;
    } else {
      const step = hash === 0 ? 1 : HASH_SIZE - hash;
      while (hashKeys[hash] >= 0) {
        hash -= step;
        if (hash < 0) hash += HASH_SIZE;
        if (hashKeys[hash] === key) {
          prefix = hashVals[hash];
          found = true;
          break;
        }
      }
    }
    if (found) continue;
    emit(prefix);
    prefix = value;
    if (next < 4096) {
      hashVals[hash] = next++;
      hashKeys[hash] = key;
    } else {
      hashKeys.fill(-1);
      next = clear + 2;
      resetPending = true;
      emit(clear);
    }
  }
  emit(prefix);
  emit(eoi);
  out.push(0);
  return Uint8Array.from(out);
}

function lzwDecode(minCodeSize: number, data: Uint8Array, pixelCount: number): Uint8Array {
  const out = new Uint8Array(pixelCount);
  const prefix = new Int32Array(4096);
  const suffix = new Int32Array(4096);
  const stack = new Int32Array(4097);
  const clear = 1 << minCodeSize;
  let codeSize = minCodeSize + 1;
  let mask = (1 << codeSize) - 1;
  let next = clear + 2;
  let old = -1;
  let first = 0;
  let bits = 0;
  let bitCount = 0;
  let pos = 0;
  let stackTop = 0;
  let outPos = 0;
  for (let index = 0; index < clear; index++) suffix[index] = index;
  while (outPos < pixelCount) {
    if (stackTop === 0) {
      if (bitCount < codeSize) {
        if (pos >= data.length) break;
        bits += data[pos++] << bitCount;
        bitCount += 8;
        continue;
      }
      let code = bits & mask;
      bits >>= codeSize;
      bitCount -= codeSize;
      if (code > next || code === clear + 1) break;
      if (code === clear) {
        codeSize = minCodeSize + 1;
        mask = (1 << codeSize) - 1;
        next = clear + 2;
        old = -1;
        continue;
      }
      if (old === -1) {
        stack[stackTop++] = suffix[code];
        old = code;
        first = code;
        continue;
      }
      const inCode = code;
      if (code === next) {
        stack[stackTop++] = first;
        code = old;
      }
      while (code > clear) {
        stack[stackTop++] = suffix[code];
        code = prefix[code];
      }
      first = suffix[code] & 255;
      stack[stackTop++] = first;
      if (next < 4096) {
        prefix[next] = old;
        suffix[next] = first;
        next++;
        if ((next & mask) === 0 && next < 4096) {
          codeSize++;
          mask += next;
        }
      }
      old = inCode;
    }
    stackTop--;
    out[outPos++] = stack[stackTop];
  }
  return out;
}

/* -------------------------------------------------------------------------- */
/* Encoder                                                                    */
/* -------------------------------------------------------------------------- */

export function encodeGif({
  frames,
  width,
  height,
  delayMs,
  loop = true,
  colors = 256,
}: {
  frames: Uint8ClampedArray[];
  width: number;
  height: number;
  delayMs: number;
  loop?: boolean;
  colors?: number;
}): Uint8Array {
  const sampleCount = Math.min(6, frames.length);
  const stride = width * height * 4;
  const sample = new Uint8ClampedArray(sampleCount * stride);
  for (let index = 0; index < sampleCount; index++) sample.set(frames[Math.floor((index * frames.length) / sampleCount)], index * stride);
  const palette = quantize(sample, colors);
  const bits = Math.max(2, Math.ceil(Math.log2(Math.max(2, palette.length))));
  const tableSize = 1 << bits;
  const parts: Uint8Array[] = [];
  const push = (...values: number[]) => parts.push(Uint8Array.from(values));
  const u16 = (value: number) => push(value & 255, (value >> 8) & 255);
  const text = (value: string) => parts.push(Uint8Array.from([...value].map((char) => char.charCodeAt(0))));

  text("GIF89a");
  u16(width);
  u16(height);
  push(0x80 | ((bits - 1) << 4) | (bits - 1), 0, 0);
  for (let entry = 0; entry < tableSize; entry++) {
    const color = palette[entry] ?? [0, 0, 0];
    push(color[0], color[1], color[2]);
  }
  if (loop) {
    push(0x21, 0xff, 0x0b);
    text("NETSCAPE2.0");
    push(0x03, 0x01, 0x00, 0x00, 0x00);
  }
  const delay = Math.max(1, Math.round(delayMs / 10));
  for (const frame of frames) {
    push(0x21, 0xf9, 0x04, 0x04);
    u16(delay);
    push(0, 0);
    push(0x2c);
    u16(0);
    u16(0);
    u16(width);
    u16(height);
    push(0);
    push(bits);
    parts.push(lzwEncode(applyPalette(frame, palette), bits));
  }
  push(0x3b);
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

/* -------------------------------------------------------------------------- */
/* Decoder                                                                    */
/* -------------------------------------------------------------------------- */

function deinterlace(pixels: Uint8Array, width: number): Uint8Array {
  const height = pixels.length / width;
  const out = new Uint8Array(pixels.length);
  const passes = [
    [0, 8],
    [4, 8],
    [2, 4],
    [1, 2],
  ];
  let source = 0;
  for (const [start, step] of passes) {
    for (let row = start; row < height; row += step) {
      out.set(pixels.subarray(source * width, (source + 1) * width), row * width);
      source++;
    }
  }
  return out;
}

export function decodeGif(bytes: Uint8Array): { width: number; height: number; frames: { rgba: Uint8ClampedArray; delay: number }[] } {
  let pos = 0;
  const u16 = () => {
    const value = bytes[pos] | (bytes[pos + 1] << 8);
    pos += 2;
    return value;
  };
  const readTable = (size: number): Rgb[] => {
    const table: Rgb[] = [];
    for (let entry = 0; entry < size; entry++) {
      table.push([bytes[pos], bytes[pos + 1], bytes[pos + 2]]);
      pos += 3;
    }
    return table;
  };
  const readBlocks = () => {
    const chunks: Uint8Array[] = [];
    let length = 0;
    let size = 0;
    while ((size = bytes[pos++]) > 0) {
      chunks.push(bytes.subarray(pos, pos + size));
      pos += size;
      length += size;
    }
    const out = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      out.set(chunk, offset);
      offset += chunk.length;
    }
    return out;
  };

  pos = 6;
  const width = u16();
  const height = u16();
  const packed = bytes[pos++];
  pos += 2;
  const gct = packed & 0x80 ? readTable(1 << ((packed & 7) + 1)) : null;
  const canvas = new Uint8ClampedArray(width * height * 4);
  let saved: Uint8ClampedArray | null = null;
  const frames: { rgba: Uint8ClampedArray; delay: number }[] = [];
  let gce = { delay: 0, disposal: 0, transparent: -1 };

  while (pos < bytes.length) {
    const block = bytes[pos++];
    if (block === 0x3b) break;
    if (block === 0x21) {
      const label = bytes[pos++];
      if (label === 0xf9) {
        pos++;
        const flags = bytes[pos++];
        const delay = u16();
        const transparentIndex = bytes[pos++];
        while (bytes[pos] !== 0) pos += bytes[pos] + 1;
        pos++;
        gce = { delay: delay * 10, disposal: (flags >> 2) & 7, transparent: flags & 1 ? transparentIndex : -1 };
      } else {
        readBlocks();
      }
      continue;
    }
    if (block !== 0x2c) break;
    const left = u16();
    const top = u16();
    const frameWidth = u16();
    const frameHeight = u16();
    const flags = bytes[pos++];
    const interlaced = !!(flags & 0x40);
    const lct = flags & 0x80 ? readTable(1 << ((flags & 7) + 1)) : null;
    const minCodeSize = bytes[pos++];
    const data = readBlocks();
    let indices = lzwDecode(minCodeSize, data, frameWidth * frameHeight);
    if (interlaced) indices = deinterlace(indices, frameWidth);
    const palette = lct ?? gct ?? [[0, 0, 0] as Rgb];
    if (gce.disposal === 3) saved = canvas.slice();
    for (let y = 0; y < frameHeight; y++) {
      for (let x = 0; x < frameWidth; x++) {
        const colorIndex = indices[y * frameWidth + x];
        if (colorIndex === gce.transparent) continue;
        const cx = left + x;
        const cy = top + y;
        if (cx >= width || cy >= height) continue;
        const color = palette[colorIndex] ?? [0, 0, 0];
        const offset = (cy * width + cx) * 4;
        canvas[offset] = color[0];
        canvas[offset + 1] = color[1];
        canvas[offset + 2] = color[2];
        canvas[offset + 3] = 255;
      }
    }
    frames.push({ rgba: canvas.slice(), delay: gce.delay || 100 });
    if (gce.disposal === 2) {
      for (let y = top; y < Math.min(height, top + frameHeight); y++) {
        canvas.fill(0, (y * width + left) * 4, (y * width + Math.min(width, left + frameWidth)) * 4);
      }
    } else if (gce.disposal === 3 && saved) {
      canvas.set(saved);
    }
    gce = { delay: 0, disposal: 0, transparent: -1 };
  }
  return { width, height, frames };
}
