export { simulateCvd, simulateCvdPixel, type CvdType } from "@/lib/design/cvd";

export interface EffectParamSpec {
  label: string;
  min: number;
  max: number;
  default: number;
  unit?: string;
}

export interface EffectDef {
  id: string;
  label: string;
  colors?: 1 | 2;
  value?: EffectParamSpec;
}

export const EFFECTS: EffectDef[] = [
  { id: "grayscale", label: "Grayscale" },
  { id: "sepia", label: "Sepia" },
  { id: "invert", label: "Invert" },
  { id: "duotone", label: "Duotone", colors: 2 },
  { id: "posterize", label: "Posterize", value: { label: "Levels", min: 2, max: 16, default: 4 } },
  { id: "threshold", label: "Threshold (black & white)", value: { label: "Threshold", min: 1, max: 254, default: 128 } },
  { id: "emboss", label: "Emboss" },
  { id: "edges", label: "Edge detection" },
  { id: "sketch", label: "Pencil sketch", value: { label: "Line strength", min: 1, max: 10, default: 5 } },
  { id: "halftone", label: "Halftone dots", value: { label: "Dot size", min: 4, max: 40, default: 10, unit: "px" } },
  { id: "pixelate", label: "Pixelate", value: { label: "Block size", min: 2, max: 80, default: 12, unit: "px" } },
  { id: "colorize", label: "Colorize", colors: 1 },
  { id: "vignette", label: "Vignette", value: { label: "Size", min: 10, max: 100, default: 60, unit: "%" } },
  { id: "grain", label: "Film grain", value: { label: "Grain", min: 1, max: 100, default: 25 } },
  { id: "gamma", label: "Gamma", value: { label: "Gamma ×100", min: 20, max: 300, default: 100 } },
  { id: "sharpen", label: "Sharpen" },
  { id: "blur", label: "Blur", value: { label: "Radius", min: 1, max: 40, default: 6, unit: "px" } },
  { id: "solarize", label: "Solarize", value: { label: "Threshold", min: 1, max: 254, default: 128 } },
  { id: "brightness-contrast", label: "Brightness & contrast", value: { label: "Contrast", min: -100, max: 100, default: 20 } },
  { id: "hue-saturation", label: "Hue shift", value: { label: "Hue", min: -180, max: 180, default: 90, unit: "°" } },
  { id: "temperature", label: "Warm / cool", value: { label: "Temperature", min: -100, max: 100, default: 30 } },
];

const parseHex = (hex: string): [number, number, number] => {
  const n = parseInt(hex.replace("#", "").padEnd(6, "0").slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, 255 & n];
};

const lum = (d: Uint8ClampedArray, i: number) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];

function convolve3x3(src: Uint8ClampedArray, w: number, h: number, k: number[], bias = 0, gray = false) {
  const out = new Uint8ClampedArray(src.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let ky = -1; ky <= 1; ky++) {
        for (let kx = -1; kx <= 1; kx++) {
          const sx = Math.min(w - 1, Math.max(0, x + kx));
          const sy = Math.min(h - 1, Math.max(0, y + ky));
          const idx = (sy * w + sx) * 4;
          const wt = k[(ky + 1) * 3 + kx + 1];
          if (gray) r += lum(src, idx) * wt;
          else {
            r += src[idx] * wt;
            g += src[idx + 1] * wt;
            b += src[idx + 2] * wt;
          }
        }
      }
      const dst = (y * w + x) * 4;
      out[dst] = r + bias;
      out[dst + 1] = gray ? r + bias : g + bias;
      out[dst + 2] = gray ? r + bias : b + bias;
      out[dst + 3] = src[dst + 3];
    }
  }
  return out;
}

function boxBlurRgba(src: Uint8ClampedArray, w: number, h: number, radius: number) {
  let a: Uint8ClampedArray<ArrayBuffer> = new Uint8ClampedArray(src);
  let b: Uint8ClampedArray<ArrayBuffer> = new Uint8ClampedArray(src.length);
  const r = Math.max(1, Math.round(radius / 2));
  const diam = 2 * r + 1;
  for (let pass = 0; pass < 3; pass++) {
    for (const horiz of [true, false]) {
      const main = horiz ? w : h;
      const cross = horiz ? h : w;
      for (let c = 0; c < cross; c++) {
        const sum = [0, 0, 0, 0];
        const idxOf = (m: number) => (horiz ? c * w + m : m * w + c) * 4;
        for (let i = -r; i <= r; i++) {
          const idx = idxOf(Math.min(main - 1, Math.max(0, i)));
          for (let ch = 0; ch < 4; ch++) sum[ch] += a[idx + ch];
        }
        for (let m = 0; m < main; m++) {
          const dst = idxOf(m);
          for (let ch = 0; ch < 4; ch++) b[dst + ch] = sum[ch] / diam;
          const nextIdx = idxOf(Math.min(main - 1, m + r + 1));
          const prevIdx = idxOf(Math.max(0, m - r));
          for (let ch = 0; ch < 4; ch++) sum[ch] += a[nextIdx + ch] - a[prevIdx + ch];
        }
      }
      [a, b] = [b, a];
    }
  }
  return a;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const h =
    (max === rn ? (gn - bn) / d + 6 * +(gn < bn) : max === gn ? (bn - rn) / d + 2 : (rn - gn) / d + 4) / 6;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (!s) return [255 * l, 255 * l, 255 * l];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t: number) => {
    const x = (t + 1) % 1;
    if (x < 1 / 6) return (p + (q - p) * 6 * x) * 255;
    if (x < 0.5) return q * 255;
    if (x < 2 / 3) return (p + (q - p) * (2 / 3 - x) * 6) * 255;
    return p * 255;
  };
  return [hue2rgb(h + 1 / 3), hue2rgb(h), hue2rgb(h - 1 / 3)];
}

export interface EffectParams {
  value: number;
  amount: number;
  color1: string;
  color2: string;
  seed: number;
}

export function applyEffect(
  id: string,
  buf: Uint8ClampedArray,
  w: number,
  h: number,
  params: EffectParams
): Uint8ClampedArray {
  const orig = new Uint8ClampedArray(buf);
  let out: Uint8ClampedArray = buf;
  const n = buf.length;
  const val = params.value;

  switch (id) {
    case "grayscale":
      for (let i = 0; i < n; i += 4) out[i] = out[i + 1] = out[i + 2] = lum(buf, i);
      break;
    case "sepia":
      for (let i = 0; i < n; i += 4) {
        const [r, g, b] = [buf[i], buf[i + 1], buf[i + 2]];
        out[i] = 0.393 * r + 0.769 * g + 0.189 * b;
        out[i + 1] = 0.349 * r + 0.686 * g + 0.168 * b;
        out[i + 2] = 0.272 * r + 0.534 * g + 0.131 * b;
      }
      break;
    case "invert":
      for (let i = 0; i < n; i += 4) {
        out[i] = 255 - buf[i];
        out[i + 1] = 255 - buf[i + 1];
        out[i + 2] = 255 - buf[i + 2];
      }
      break;
    case "duotone": {
      const c1 = parseHex(params.color1);
      const c2 = parseHex(params.color2);
      for (let i = 0; i < n; i += 4) {
        const t = lum(buf, i) / 255;
        out[i] = c1[0] + (c2[0] - c1[0]) * t;
        out[i + 1] = c1[1] + (c2[1] - c1[1]) * t;
        out[i + 2] = c1[2] + (c2[2] - c1[2]) * t;
      }
      break;
    }
    case "colorize": {
      const [h0, s0] = rgbToHsl(...parseHex(params.color1));
      for (let i = 0; i < n; i += 4) {
        const [r, g, b] = hslToRgb(h0, s0, lum(buf, i) / 255);
        out[i] = r;
        out[i + 1] = g;
        out[i + 2] = b;
      }
      break;
    }
    case "posterize": {
      const step = 255 / (Math.max(2, Math.round(val)) - 1);
      for (let i = 0; i < n; i += 4) {
        for (let c = 0; c < 3; c++) out[i + c] = Math.round(Math.round(buf[i + c] / step) * step);
      }
      break;
    }
    case "threshold":
      for (let i = 0; i < n; i += 4) out[i] = out[i + 1] = out[i + 2] = 255 * +(lum(buf, i) >= val);
      break;
    case "solarize":
      for (let i = 0; i < n; i += 4) {
        for (let c = 0; c < 3; c++) out[i + c] = buf[i + c] > val ? 255 - buf[i + c] : buf[i + c];
      }
      break;
    case "emboss":
      out = convolve3x3(orig, w, h, [-2, -1, 0, -1, 1, 1, 0, 1, 2], 0, false);
      break;
    case "sharpen":
      out = convolve3x3(orig, w, h, [0, -1, 0, -1, 5, -1, 0, -1, 0]);
      break;
    case "edges": {
      const gx = convolve3x3(orig, w, h, [-1, 0, 1, -2, 0, 2, -1, 0, 1], 128, true);
      const gy = convolve3x3(orig, w, h, [-1, -2, -1, 0, 0, 0, 1, 2, 1], 128, true);
      out = new Uint8ClampedArray(n);
      for (let i = 0; i < n; i += 4) {
        out[i] = out[i + 1] = out[i + 2] = Math.hypot(gx[i] - 128, gy[i] - 128);
        out[i + 3] = buf[i + 3];
      }
      break;
    }
    case "sketch": {
      const inv = new Uint8ClampedArray(n);
      for (let i = 0; i < n; i += 4) {
        inv[i] = inv[i + 1] = inv[i + 2] = 255 - lum(buf, i);
        inv[i + 3] = 255;
      }
      const blurred = boxBlurRgba(inv, w, h, 2 + (11 - val) * 1.5);
      for (let i = 0; i < n; i += 4) {
        const dodge = Math.min(255, (255 * lum(buf, i)) / Math.max(1, 255 - blurred[i]));
        out[i] = out[i + 1] = out[i + 2] = 255 * Math.pow(dodge / 255, 1 + val / 4);
      }
      break;
    }
    case "pixelate": {
      const block = Math.max(2, Math.round(val));
      for (let y = 0; y < h; y += block) {
        for (let x = 0; x < w; x += block) {
          const sum = [0, 0, 0, 0];
          let cnt = 0;
          const yEnd = Math.min(h, y + block);
          const xEnd = Math.min(w, x + block);
          for (let yy = y; yy < yEnd; yy++) {
            for (let xx = x; xx < xEnd; xx++) {
              const idx = (yy * w + xx) * 4;
              for (let c = 0; c < 4; c++) sum[c] += buf[idx + c];
              cnt++;
            }
          }
          for (let yy = y; yy < yEnd; yy++) {
            for (let xx = x; xx < xEnd; xx++) {
              const idx = (yy * w + xx) * 4;
              for (let c = 0; c < 4; c++) out[idx + c] = sum[c] / cnt;
            }
          }
        }
      }
      break;
    }
    case "halftone": {
      const step = Math.max(4, Math.round(val));
      const dots = new Uint8ClampedArray(n).fill(255);
      for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
          let sum = 0;
          let cnt = 0;
          const yEnd = Math.min(h, y + step);
          const xEnd = Math.min(w, x + step);
          for (let yy = y; yy < yEnd; yy++) {
            for (let xx = x; xx < xEnd; xx++) {
              sum += lum(buf, (yy * w + xx) * 4);
              cnt++;
            }
          }
          const radius = (step / 2) * Math.sqrt(1 - sum / cnt / 255) * 1.15;
          const cx = x + step / 2;
          const cy = y + step / 2;
          for (let yy = y; yy < yEnd; yy++) {
            for (let xx = x; xx < xEnd; xx++) {
              if ((xx + 0.5 - cx) ** 2 + (yy + 0.5 - cy) ** 2 <= radius * radius) {
                const idx = (yy * w + xx) * 4;
                dots[idx] = dots[idx + 1] = dots[idx + 2] = 17;
              }
            }
          }
        }
      }
      for (let i = 3; i < n; i += 4) dots[i] = buf[i];
      out = dots;
      break;
    }
    case "vignette": {
      const cx = w / 2;
      const cy = h / 2;
      const maxD = Math.hypot(cx, cy);
      const r0 = (val / 100) * 0.9;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const d = Math.hypot(x - cx, y - cy) / maxD;
          const f = d <= r0 ? 1 : Math.max(0, 1 - ((d - r0) / (1 - r0)) ** 2 * 0.85);
          const idx = (y * w + x) * 4;
          out[idx] *= f;
          out[idx + 1] *= f;
          out[idx + 2] *= f;
        }
      }
      break;
    }
    case "grain": {
      let s = params.seed >>> 0 || 1;
      for (let i = 0; i < n; i += 4) {
        s ^= s << 13;
        s ^= s >>> 17;
        s ^= s << 5;
        const delta = (((s >>> 0) / 0x100000000) - 0.5) * val * 1.6;
        out[i] += delta;
        out[i + 1] += delta;
        out[i + 2] += delta;
      }
      break;
    }
    case "gamma": {
      const exp = 100 / Math.max(1, val);
      const lut = Array.from({ length: 256 }, (_, v) => 255 * Math.pow(v / 255, exp));
      for (let i = 0; i < n; i += 4) {
        out[i] = lut[buf[i]];
        out[i + 1] = lut[buf[i + 1]];
        out[i + 2] = lut[buf[i + 2]];
      }
      break;
    }
    case "blur":
      out = boxBlurRgba(orig, w, h, val);
      break;
    case "brightness-contrast": {
      const f = (259 * (val + 255)) / (255 * (259 - val));
      for (let i = 0; i < n; i += 4) {
        for (let c = 0; c < 3; c++) out[i + c] = f * (buf[i + c] - 128) + 128;
      }
      break;
    }
    case "hue-saturation":
      for (let i = 0; i < n; i += 4) {
        const [hue, sat, lgt] = rgbToHsl(buf[i], buf[i + 1], buf[i + 2]);
        const [r, g, b] = hslToRgb((hue + val / 360 + 1) % 1, sat, lgt);
        out[i] = r;
        out[i + 1] = g;
        out[i + 2] = b;
      }
      break;
    case "temperature":
      for (let i = 0; i < n; i += 4) {
        out[i] = buf[i] + 0.6 * val;
        out[i + 2] = buf[i + 2] - 0.6 * val;
      }
      break;
  }

  if (params.amount < 100) {
    const t = params.amount / 100;
    for (let i = 0; i < n; i += 4) {
      for (let c = 0; c < 3; c++) out[i + c] = orig[i + c] + (out[i + c] - orig[i + c]) * t;
    }
  }
  return out;
}
