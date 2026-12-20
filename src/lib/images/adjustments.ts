export interface Adjustments {
  exposure: number;
  brightness: number;
  contrast: number;
  highlights: number;
  shadows: number;
  saturation: number;
  vibrance: number;
  temperature: number;
  tint: number;
  sharpness: number;
  blur: number;
  vignette: number;
  grain: number;
}

export const DEFAULT_ADJUSTMENTS: Adjustments = {
  exposure: 0,
  brightness: 0,
  contrast: 0,
  highlights: 0,
  shadows: 0,
  saturation: 0,
  vibrance: 0,
  temperature: 0,
  tint: 0,
  sharpness: 0,
  blur: 0,
  vignette: 0,
  grain: 0,
};

export interface FilterDef {
  name: string;
  adjust: Partial<Adjustments>;
  sepia?: number;
  fade?: number;
  split?: { shadow: [number, number, number]; highlight: [number, number, number]; amount: number };
}

export const FILTERS = {
  original: { name: "Original", adjust: {} } as FilterDef,
  cinematic: {
    name: "Cinematic",
    adjust: { contrast: 18, saturation: -12, highlights: -12, shadows: 8 },
    split: { shadow: [0.05, 0.45, 0.5], highlight: [1, 0.62, 0.3], amount: 0.22 },
  } as FilterDef,
  warm: { name: "Warm", adjust: { temperature: 28, tint: 4, saturation: 6, highlights: -6 } } as FilterDef,
  cool: { name: "Cool", adjust: { temperature: -26, tint: -3, saturation: -4 } } as FilterDef,
  vintage: { name: "Vintage", adjust: { contrast: -12, saturation: -22, vignette: 28, grain: 18, temperature: 10 }, sepia: 0.35, fade: 0.12 } as FilterDef,
  noir: { name: "Noir", adjust: { saturation: -100, contrast: 42, shadows: -10, vignette: 32 } } as FilterDef,
  fade: { name: "Fade", adjust: { contrast: -18, saturation: -20, highlights: -8 }, fade: 0.16 } as FilterDef,
  dramatic: { name: "Dramatic", adjust: { contrast: 38, saturation: 12, highlights: -26, shadows: -8, vignette: 22, sharpness: 22 } } as FilterDef,
  mono: { name: "Mono", adjust: { saturation: -100 } } as FilterDef,
  sepia: { name: "Sepia", adjust: { contrast: 4 }, sepia: 1 } as FilterDef,
  film: {
    name: "Film",
    adjust: { contrast: 10, saturation: -8, grain: 24, temperature: 6, highlights: -10 },
    fade: 0.08,
    split: { shadow: [0.15, 0.3, 0.45], highlight: [1, 0.9, 0.7], amount: 0.12 },
  } as FilterDef,
  matte: { name: "Matte", adjust: { contrast: -14, saturation: -10, shadows: 10 }, fade: 0.2 } as FilterDef,
} as const satisfies Record<string, FilterDef>;

export type FilterId = keyof typeof FILTERS;

function boxBlur3(rgba: Uint8ClampedArray, w: number, h: number, radius: number) {
  const n = w * h;
  const ch = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  for (let i = 0; i < n; i++) {
    ch[0][i] = rgba[4 * i];
    ch[1][i] = rgba[4 * i + 1];
    ch[2][i] = rgba[4 * i + 2];
  }
  const tmp = new Float32Array(n);
  const k = 2 * radius + 1;
  if (radius >= 1) {
    for (const buf of ch) {
      for (let pass = 0; pass < 3; pass++) {
        for (let y = 0; y < h; y++) {
          const row = y * w;
          let sum = 0;
          for (let x = -radius; x <= radius; x++) sum += buf[row + Math.min(w - 1, Math.max(0, x))];
          for (let x = 0; x < w; x++) {
            tmp[row + x] = sum / k;
            sum += buf[row + Math.min(w - 1, x + radius + 1)] - buf[row + Math.max(0, x - radius)];
          }
        }
        for (let x = 0; x < w; x++) {
          let sum = 0;
          for (let y = -radius; y <= radius; y++) sum += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
          for (let y = 0; y < h; y++) {
            buf[y * w + x] = sum / k;
            sum += tmp[Math.min(h - 1, y + radius + 1) * w + x] - tmp[Math.max(0, y - radius) * w + x];
          }
        }
      }
    }
  }
  return ch;
}

const smoothstep = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

export function applyPipeline(
  rgba: Uint8ClampedArray,
  w: number,
  h: number,
  opts: {
    adjust: Adjustments;
    filter: string;
    filterAmount: number;
    scale: number;
    focus?: { x: number; y: number; w: number; h: number };
  }
) {
  if ((opts.filter === "original" || opts.filterAmount <= 0) && (Object.keys(DEFAULT_ADJUSTMENTS) as Array<keyof Adjustments>).every((k) => opts.adjust[k] === 0)) {
    return;
  }

  const preset = (FILTERS as Record<string, FilterDef>)[opts.filter] ?? FILTERS.original;
  const amt = opts.filterAmount / 100;
  const eff: Adjustments = { ...opts.adjust };
  for (const [k, delta] of Object.entries(preset.adjust) as Array<[keyof Adjustments, number]>) {
    const val = eff[k] + delta * amt;
    const min = k === "sharpness" || k === "blur" || k === "grain" ? 0 : -100;
    eff[k] = Math.max(min, Math.min(100, val));
  }

  const sepia = (preset.sepia ?? 0) * amt;
  const fade = (preset.fade ?? 0) * amt;
  const split = preset.split ? { ...preset.split, amount: preset.split.amount * amt } : null;
  const scale = Math.max(0.01, opts.scale);
  const fullMax = Math.max(w, h) / scale;

  if (eff.blur > 0) {
    const [r, g, b] = boxBlur3(rgba, w, h, Math.max(1, Math.round((eff.blur / 100) * fullMax * 0.012 * scale)));
    for (let i = 0, p = 0; i < rgba.length; i += 4, p++) {
      rgba[i] = r[p];
      rgba[i + 1] = g[p];
      rgba[i + 2] = b[p];
    }
  } else if (eff.sharpness > 0) {
    const [r, g, b] = boxBlur3(rgba, w, h, Math.max(1, Math.round(Math.max(1, fullMax / 1500) * scale)));
    const boost = (eff.sharpness / 100) * 1.6;
    for (let i = 0, p = 0; i < rgba.length; i += 4, p++) {
      rgba[i] = rgba[i] + (rgba[i] - r[p]) * boost;
      rgba[i + 1] = rgba[i + 1] + (rgba[i + 1] - g[p]) * boost;
      rgba[i + 2] = rgba[i + 2] + (rgba[i + 2] - b[p]) * boost;
    }
  }

  const exp = Math.pow(2, (eff.exposure / 100) * 2);
  const bright = (eff.brightness / 100) * 0.3;
  const contrast = 1 + eff.contrast / 100;
  const hi = (eff.highlights / 100) * 0.4;
  const sh = (eff.shadows / 100) * 0.4;
  const sat = 1 + eff.saturation / 100;
  const vib = eff.vibrance / 100;
  const temp = (eff.temperature / 100) * 0.12;
  const tint = (eff.tint / 100) * 0.1;
  const vig = eff.vignette / 100;
  const grain = (eff.grain / 100) * 0.22;
  const grainStep = Math.max(1, Math.round(Math.max(1, fullMax / 2000) * scale));
  const focus = opts.focus ?? { x: 0, y: 0, w, h };
  const fcx = focus.x + focus.w / 2;
  const fcy = focus.y + focus.h / 2;
  const frx = focus.w / 2;
  const fry = focus.h / 2;

  for (let y = 0; y < h; y++) {
    const ny = (y - fcy) / fry;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      let r = rgba[i] / 255;
      let g = rgba[i + 1] / 255;
      let b = rgba[i + 2] / 255;

      if (exp !== 1) {
        r *= exp;
        g *= exp;
        b *= exp;
      }
      if (bright) {
        r += bright;
        g += bright;
        b += bright;
      }
      if (contrast !== 1) {
        r = (r - 0.5) * contrast + 0.5;
        g = (g - 0.5) * contrast + 0.5;
        b = (b - 0.5) * contrast + 0.5;
      }
      if (hi || sh) {
        const lum = Math.min(1, Math.max(0, 0.2126 * r + 0.7152 * g + 0.0722 * b));
        const delta = sh * (1 - lum) * (1 - lum) + hi * lum * lum;
        r += delta;
        g += delta;
        b += delta;
      }
      if (temp || tint) {
        r += temp + 0.5 * tint;
        b -= temp - 0.5 * tint;
        g -= tint;
      }
      if (sat !== 1 || vib) {
        const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        let s = sat;
        if (vib) s *= 1 + vib * (1 - Math.min(1, 1.5 * (Math.max(r, g, b) - Math.min(r, g, b))));
        r = lum + (r - lum) * s;
        g = lum + (g - lum) * s;
        b = lum + (b - lum) * s;
      }
      if (sepia) {
        const sr = 0.393 * r + 0.769 * g + 0.189 * b;
        const sg = 0.349 * r + 0.686 * g + 0.168 * b;
        const sb = 0.272 * r + 0.534 * g + 0.131 * b;
        r += (sr - r) * sepia;
        g += (sg - g) * sepia;
        b += (sb - b) * sepia;
      }
      if (split) {
        const lum = Math.min(1, Math.max(0, 0.2126 * r + 0.7152 * g + 0.0722 * b));
        const sw = (1 - lum) * split.amount;
        const hw = lum * split.amount;
        r += (split.shadow[0] - 0.5) * sw + (split.highlight[0] - 0.5) * hw;
        g += (split.shadow[1] - 0.5) * sw + (split.highlight[1] - 0.5) * hw;
        b += (split.shadow[2] - 0.5) * sw + (split.highlight[2] - 0.5) * hw;
      }
      if (fade) {
        r = fade + r * (1 - fade);
        g = fade + g * (1 - fade);
        b = fade + b * (1 - fade);
      }
      if (vig) {
        const nx = (x - fcx) / frx;
        const v = smoothstep(0.35, 1.05, Math.sqrt(nx * nx + ny * ny) / Math.SQRT2) * vig;
        if (v > 0) {
          r *= 1 - v;
          g *= 1 - v;
          b *= 1 - v;
        } else {
          r += -((1 - r) * v);
          g += -((1 - g) * v);
          b += -((1 - b) * v);
        }
      }
      if (grain) {
        let seed = (65536 * Math.floor(y / grainStep) + Math.floor(x / grainStep)) * 0x165667b1 ^ 0x9e3779b9;
        seed = Math.imul(seed ^ (seed >>> 13), 0x4bf19f61);
        const noise = (((seed ^ (seed >>> 16)) >>> 0) / 0xffffffff - 0.5) * grain;
        r += noise;
        g += noise;
        b += noise;
      }

      rgba[i] = 255 * r;
      rgba[i + 1] = 255 * g;
      rgba[i + 2] = 255 * b;
    }
  }
}
