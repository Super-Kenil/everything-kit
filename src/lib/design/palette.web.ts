export interface PaletteSwatch {
  r: number;
  g: number;
  b: number;
  share: number;
}

export function extractPalette(
  rgba: Uint8ClampedArray,
  count: number,
  opts: { maxSamples?: number; seed?: number } = {}
): PaletteSwatch[] {
  const maxSamples = opts.maxSamples ?? 20000;
  const samples: [number, number, number][] = [];
  const totalPixels = rgba.length / 4;
  const stride = Math.max(1, Math.floor(totalPixels / maxSamples));

  for (let i = 0; i < totalPixels; i += stride) {
    const off = i * 4;
    if (rgba[off + 3] >= 128) {
      samples.push([rgba[off], rgba[off + 1], rgba[off + 2]]);
    }
  }
  if (!samples.length) return [];

  let seed = opts.seed ?? 7;
  const rnd = () => ((seed = (1664525 * seed + 0x3c6ef35f) >>> 0) / 0x100000000);
  const distSq = (a: number[], b: number[]) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

  const centroids: [number, number, number][] = [[...samples[Math.floor(rnd() * samples.length)]]];
  while (centroids.length < Math.min(count, samples.length)) {
    const weights = samples.map((p) => Math.min(...centroids.map((c) => distSq(p, c))));
    const total = weights.reduce((a, b) => a + b, 0);
    if (total === 0) break;
    let pick = rnd() * total;
    let idx = 0;
    while ((pick -= weights[idx]) > 0 && idx < samples.length - 1) idx++;
    centroids.push([...samples[idx]]);
  }

  const assignments = new Int32Array(samples.length);
  for (let iter = 0; iter < 12; iter++) {
    for (let i = 0; i < samples.length; i++) {
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let c = 0; c < centroids.length; c++) {
        const d = distSq(samples[i], centroids[c]);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = c;
        }
      }
      assignments[i] = bestIdx;
    }

    const accum = centroids.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < samples.length; i++) {
      const a = accum[assignments[i]];
      a[0] += samples[i][0];
      a[1] += samples[i][1];
      a[2] += samples[i][2];
      a[3]++;
    }
    accum.forEach((a, idx) => {
      if (a[3]) centroids[idx] = [a[0] / a[3], a[1] / a[3], a[2] / a[3]];
    });
  }

  const counts = centroids.map(() => 0);
  for (let i = 0; i < samples.length; i++) counts[assignments[i]]++;

  return centroids
    .map((c, idx) => ({
      r: Math.round(c[0]),
      g: Math.round(c[1]),
      b: Math.round(c[2]),
      share: counts[idx] / samples.length,
    }))
    .filter((s) => s.share > 0)
    .sort((a, b) => b.share - a.share);
}

export async function extractPaletteFromFile(file: File, count: number): Promise<PaletteSwatch[]> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const scale = Math.min(1, 200 / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(bmp, 0, 0, w, h);
    return extractPalette(ctx.getImageData(0, 0, w, h).data, count);
  } finally {
    bmp.close();
  }
}
