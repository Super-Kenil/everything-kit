import { exposeWorker } from "@/lib/workers/expose";
import { withTransfer } from "@/lib/workers/transfer";
import { applyEffect, simulateCvd, type CvdType, type EffectParams } from "./effects";
import { drawTransformed, layout, type TransformSpec } from "./transform";

function colorDistance(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number) {
  const rm = (r1 + r2) / 2;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return (Math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db) / 764.8) * 100;
}

const keyChannel = (rgb: [number, number, number]) => (rgb[2] > rgb[1] ? 2 : 1);

function sampleBorderColor(px: Uint8ClampedArray, w: number, h: number): [number, number, number] {
  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];
  const step = Math.max(1, Math.floor((w + h) / 400));
  const push = (x: number, y: number) => {
    const idx = (y * w + x) * 4;
    rs.push(px[idx]);
    gs.push(px[idx + 1]);
    bs.push(px[idx + 2]);
  };
  for (let x = 0; x < w; x += step) {
    push(x, 0);
    push(x, h - 1);
  }
  for (let y = 0; y < h; y += step) {
    push(0, y);
    push(w - 1, y);
  }
  const median = (arr: number[]) => arr.sort((a, b) => a - b)[arr.length >> 1];
  return [median(rs), median(gs), median(bs)];
}

function featherAlpha(alpha: Float32Array, w: number, h: number, radius: number): Float32Array {
  const tmp = new Float32Array(alpha.length);
  const out = new Float32Array(alpha.length);
  const r = Math.max(1, Math.round(radius));
  const k = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    let sum = 0;
    for (let x = -r; x <= r; x++) sum += alpha[y * w + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) {
      tmp[y * w + x] = sum / k;
      sum += alpha[y * w + Math.min(w - 1, x + r + 1)] - alpha[y * w + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let y = -r; y <= r; y++) sum += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = sum / k;
      sum += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
    }
  }
  return out;
}

function removeBg(
  px: Uint8ClampedArray,
  w: number,
  h: number,
  opts: { mode: "contiguous" | "global" | "chroma"; tolerance: number; feather: number; defringe: boolean; color?: [number, number, number] }
) {
  const n = w * h;
  const key = opts.color ?? sampleBorderColor(px, w, h);
  const mask = new Float32Array(n).fill(1);
  const tol = opts.tolerance;
  const soft = Math.max(3, 0.5 * tol);
  const ramp = (d: number) => (d <= tol ? 0 : d >= tol + soft ? 1 : (d - tol) / soft);

  if (opts.mode === "chroma") {
    const ch = keyChannel(key);
    const otherMax = (idx: number) => Math.max(px[idx], px[idx + (ch === 1 ? 2 : 1)]);
    const minDiff = (100 - tol) * 0.9;
    const maxDiff = minDiff + 40;
    for (let i = 0; i < n; i++) {
      const idx = 4 * i;
      const diff = px[idx + ch] - otherMax(idx);
      mask[i] = diff <= minDiff ? 1 : diff >= maxDiff ? 0 : 1 - (diff - minDiff) / (maxDiff - minDiff);
    }
  } else if (opts.mode === "global") {
    for (let i = 0; i < n; i++) {
      const idx = 4 * i;
      mask[i] = ramp(colorDistance(px[idx], px[idx + 1], px[idx + 2], key[0], key[1], key[2]));
    }
  } else {
    const dist = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const idx = 4 * i;
      dist[i] = colorDistance(px[idx], px[idx + 1], px[idx + 2], key[0], key[1], key[2]);
    }
    const cutoff = tol + soft;
    const visited = new Uint8Array(n);
    const queue = new Int32Array(n);
    let head = 0;
    let tail = 0;
    const enqueue = (idx: number) => {
      if (!visited[idx] && dist[idx] < cutoff) {
        visited[idx] = 1;
        queue[tail++] = idx;
      }
    };
    for (let x = 0; x < w; x++) {
      enqueue(x);
      enqueue((h - 1) * w + x);
    }
    for (let y = 0; y < h; y++) {
      enqueue(y * w);
      enqueue(y * w + w - 1);
    }
    while (head < tail) {
      const cur = queue[head++];
      mask[cur] = ramp(dist[cur]);
      if (dist[cur] > tol) continue;
      const x = cur % w;
      if (x > 0) enqueue(cur - 1);
      if (x < w - 1) enqueue(cur + 1);
      if (cur >= w) enqueue(cur - w);
      if (cur < n - w) enqueue(cur + w);
    }
  }

  const feathered = opts.feather > 0 ? featherAlpha(mask, w, h, opts.feather) : mask;
  const out = new Uint8ClampedArray(new ArrayBuffer(px.length));
  out.set(px);
  let removed = 0;

  for (let i = 0; i < n; i++) {
    const idx = 4 * i;
    const alpha = Math.min(mask[i], feathered[i]);
    if (alpha < 0.5) removed++;
    if (alpha < 1 && alpha > 0.01) {
      if (opts.mode === "chroma") {
        const ch = keyChannel(key);
        const cap = Math.max(out[idx], out[idx + (ch === 1 ? 2 : 1)]);
        if (out[idx + ch] > cap) out[idx + ch] = cap;
      } else if (opts.defringe) {
        for (let c = 0; c < 3; c++) out[idx + c] = (px[idx + c] - key[c] * (1 - alpha)) / alpha;
      }
    }
    out[idx + 3] = Math.round(px[idx + 3] * alpha);
  }

  return { data: out, color: key, removed };
}

exposeWorker({
  effect({ buffer, w, h, id, params }: { buffer: ArrayBuffer; w: number; h: number; id: string; params: EffectParams }) {
    const out = applyEffect(id, new Uint8ClampedArray(buffer), w, h, params);
    const outBuf = out.buffer instanceof ArrayBuffer ? out.buffer : new Uint8ClampedArray(out).buffer;
    return withTransfer(outBuf, [outBuf]);
  },

  async transform({ file, spec, type, quality }: { file: Blob; spec: TransformSpec; type: string; quality?: number }) {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const lay = layout(bmp.width, bmp.height, spec);
    const canvas = new OffscreenCanvas(lay.outW, lay.outH);
    const ctx = canvas.getContext("2d")!;
    if (type === "image/jpeg" && spec.background === "transparent") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, lay.outW, lay.outH);
    }
    drawTransformed(ctx, bmp, type === "image/jpeg" && spec.background === "transparent" ? { ...spec, background: "#ffffff" } : spec, lay);
    bmp.close();
    return { blob: await canvas.convertToBlob({ type, quality }), width: lay.outW, height: lay.outH };
  },

  cvd({ buffer, type }: { buffer: ArrayBuffer; type: CvdType }) {
    const out = simulateCvd(type, new Uint8ClampedArray(buffer));
    const outBuf = out.buffer instanceof ArrayBuffer ? out.buffer : new Uint8ClampedArray(out).buffer;
    return withTransfer(outBuf, [outBuf]);
  },

  background({
    buffer,
    w,
    h,
    opts,
  }: {
    buffer: ArrayBuffer;
    w: number;
    h: number;
    opts: { mode: "contiguous" | "global" | "chroma"; tolerance: number; feather: number; defringe: boolean; color?: [number, number, number] };
  }) {
    const res = removeBg(new Uint8ClampedArray(buffer), w, h, opts);
    return withTransfer({ buffer: res.data.buffer, color: res.color, removed: res.removed }, [res.data.buffer]);
  },
});
