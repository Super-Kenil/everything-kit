export interface RGBA {
  r: number;
  g: number;
  b: number;
  a: number;
}

export interface HSL {
  h: number;
  s: number;
  l: number;
}

export interface HSV {
  h: number;
  s: number;
  v: number;
}

export type HarmonyKind =
  | "complementary"
  | "analogous"
  | "triadic"
  | "split"
  | "tetradic"
  | "monochromatic";

const clamp = (v: number, min = 0, max = 255) => Math.min(max, Math.max(min, v));
const roundTo = (v: number, dp = 0) => Math.round(v * 10 ** dp) / 10 ** dp;

const NAMED_COLORS: Record<string, string> = {
  black: "#000000",
  white: "#ffffff",
  red: "#ff0000",
  green: "#008000",
  blue: "#0000ff",
  yellow: "#ffff00",
  cyan: "#00ffff",
  magenta: "#ff00ff",
  gray: "#808080",
  grey: "#808080",
  orange: "#ffa500",
  purple: "#800080",
  pink: "#ffc0cb",
  brown: "#a52a2a",
  navy: "#000080",
  teal: "#008080",
  olive: "#808000",
  maroon: "#800000",
  lime: "#00ff00",
  aqua: "#00ffff",
  silver: "#c0c0c0",
  gold: "#ffd700",
  indigo: "#4b0082",
  violet: "#ee82ee",
  coral: "#ff7f50",
  salmon: "#fa8072",
  crimson: "#dc143c",
  tomato: "#ff6347",
  turquoise: "#40e0d0",
  rebeccapurple: "#663399",
  transparent: "#00000000",
};

export function rgbToHsl({ r, g, b }: Pick<RGBA, "r" | "g" | "b">): HSL {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h =
      (max === rn
        ? (gn - bn) / d + (gn < bn ? 6 : 0)
        : max === gn
          ? (bn - rn) / d + 2
          : (rn - gn) / d + 4) * 60;
  }
  return { h, s: 100 * s, l: 100 * l };
}

export function hslToRgb({ h, s, l }: HSL, a = 1): RGBA {
  const sn = s / 100;
  const ln = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const f = (n: number) => ln - sn * Math.min(ln, 1 - ln) * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return { r: 255 * f(0), g: 255 * f(8), b: 255 * f(4), a };
}

function hsvToRgb({ h, s, v }: HSV, a = 1): RGBA {
  const sn = s / 100;
  const vn = v / 100;
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return vn - vn * sn * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return { r: 255 * f(5), g: 255 * f(3), b: 255 * f(1), a };
}

export function parseColor(input: string): RGBA | null {
  const raw = input.trim().toLowerCase();
  if (NAMED_COLORS[raw]) return parseColor(NAMED_COLORS[raw]);

  let m = raw.match(/^#?([0-9a-f]{3,8})$/);
  if (m) {
    let hex = m[1];
    if (hex.length === 3 || hex.length === 4) {
      hex = [...hex].map((ch) => ch + ch).join("");
    }
    if (hex.length !== 6 && hex.length !== 8) return null;
    const byte = (idx: number) => parseInt(hex.slice(idx, idx + 2), 16);
    return {
      r: byte(0),
      g: byte(2),
      b: byte(4),
      a: hex.length === 8 ? roundTo(byte(6) / 255, 3) : 1,
    };
  }

  const splitArgs = (str: string) => str.split(/[\s,/]+/).filter(Boolean);
  const parseAlpha = (val?: string) => {
    if (val === undefined) return 1;
    return val.endsWith("%") ? parseFloat(val) / 100 : parseFloat(val);
  };

  m = raw.match(/^rgba?\(([^)]+)\)$/);
  if (m) {
    const parts = splitArgs(m[1]);
    if (parts.length < 3) return null;
    const ch = (v: string) => (v.endsWith("%") ? (parseFloat(v) / 100) * 255 : parseFloat(v));
    const parsed = { r: ch(parts[0]), g: ch(parts[1]), b: ch(parts[2]), a: parseAlpha(parts[3]) };
    if ([parsed.r, parsed.g, parsed.b, parsed.a].some(Number.isNaN)) return null;
    return { r: clamp(parsed.r), g: clamp(parsed.g), b: clamp(parsed.b), a: clamp(parsed.a, 0, 1) };
  }

  m = raw.match(/^(hsla?|hsv)\(([^)]+)\)$/);
  if (m) {
    const parts = splitArgs(m[2]);
    if (parts.length < 3) return null;
    const h = parseFloat(parts[0]);
    const s = parseFloat(parts[1]);
    const lv = parseFloat(parts[2]);
    if ([h, s, lv].some(Number.isNaN)) return null;
    const normH = ((h % 360) + 360) % 360;
    const a = parseAlpha(parts[3]);
    if (m[1] === "hsv") return hsvToRgb({ h: normH, s, v: lv }, clamp(a, 0, 1));
    return hslToRgb({ h: normH, s, l: lv }, clamp(a, 0, 1));
  }

  return null;
}

export function rgbToHex({ r, g, b, a }: RGBA, includeAlpha = a < 1): string {
  const hexByte = (v: number) => Math.round(clamp(v)).toString(16).padStart(2, "0");
  return `#${hexByte(r)}${hexByte(g)}${hexByte(b)}${includeAlpha ? hexByte(255 * a) : ""}`;
}

export function formatRgb(c: RGBA): string {
  const [r, g, b] = [c.r, c.g, c.b].map((v) => Math.round(v));
  return c.a < 1 ? `rgb(${r} ${g} ${b} / ${roundTo(c.a, 2)})` : `rgb(${r}, ${g}, ${b})`;
}

export function formatHsl(c: RGBA): string {
  const { h, s, l } = rgbToHsl(c);
  return c.a < 1
    ? `hsl(${roundTo(h)} ${roundTo(s)}% ${roundTo(l)}% / ${roundTo(c.a, 2)})`
    : `hsl(${roundTo(h)}, ${roundTo(s)}%, ${roundTo(l)}%)`;
}

export function formatHsv(c: RGBA): string {
  const rn = c.r / 255;
  const gn = c.g / 255;
  const bn = c.b / 255;
  const max = Math.max(rn, gn, bn);
  const diff = max - Math.min(rn, gn, bn);
  const { h } = rgbToHsl(c);
  const s = max === 0 ? 0 : (diff / max) * 100;
  const v = max * 100;
  return `hsv(${roundTo(h)}, ${roundTo(s)}%, ${roundTo(v)}%)`;
}

function relativeLuminance({ r, g, b }: Pick<RGBA, "r" | "g" | "b">): number {
  const lin = (v: number) => {
    const n = v / 255;
    return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrastRatio(fg: RGBA, bg: RGBA): number {
  const blended =
    fg.a < 1
      ? {
          r: fg.r * fg.a + bg.r * (1 - fg.a),
          g: fg.g * fg.a + bg.g * (1 - fg.a),
          b: fg.b * fg.a + bg.b * (1 - fg.a),
          a: 1,
        }
      : fg;
  const l1 = relativeLuminance(blended);
  const l2 = relativeLuminance(bg);
  const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

export function wcag(fg: RGBA, bg: RGBA) {
  const ratio = contrastRatio(fg, bg);
  return {
    ratio,
    aaNormal: ratio >= 4.5,
    aaLarge: ratio >= 3,
    aaaNormal: ratio >= 7,
    aaaLarge: ratio >= 4.5,
    uiComponents: ratio >= 3,
  };
}

export function readableTextOn(bg: RGBA): RGBA {
  const white = { r: 255, g: 255, b: 255, a: 1 };
  const black = { r: 0, g: 0, b: 0, a: 1 };
  return contrastRatio(white, bg) >= contrastRatio(black, bg)
    ? white
    : { r: 17, g: 17, b: 17, a: 1 };
}

function rotateHue(c: RGBA, deg: number): RGBA {
  const hsl = rgbToHsl(c);
  return hslToRgb({ ...hsl, h: (((hsl.h + deg) % 360) + 360) % 360 }, c.a);
}

function mixRgb(a: RGBA, b: RGBA, t: number): RGBA {
  return {
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
    a: a.a + (b.a - a.a) * t,
  };
}

export function tints(c: RGBA, count = 5): RGBA[] {
  return Array.from({ length: count }, (_, idx) => mixRgb(c, { r: 255, g: 255, b: 255, a: 1 }, (idx + 1) / (count + 1)));
}

export function shades(c: RGBA, count = 5): RGBA[] {
  return Array.from({ length: count }, (_, idx) => mixRgb(c, { r: 0, g: 0, b: 0, a: 1 }, (idx + 1) / (count + 1)));
}

export function harmony(c: RGBA, kind: HarmonyKind): RGBA[] {
  switch (kind) {
    case "complementary":
      return [c, rotateHue(c, 180)];
    case "analogous":
      return [rotateHue(c, -30), c, rotateHue(c, 30)];
    case "triadic":
      return [c, rotateHue(c, 120), rotateHue(c, 240)];
    case "split":
      return [c, rotateHue(c, 150), rotateHue(c, 210)];
    case "tetradic":
      return [c, rotateHue(c, 90), rotateHue(c, 180), rotateHue(c, 270)];
    case "monochromatic": {
      const { h, s } = rgbToHsl(c);
      return [20, 35, 50, 65, 80].map((l) => hslToRgb({ h, s, l }));
    }
  }
}

export function scale(c: RGBA): { stop: number; color: RGBA }[] {
  const { h, s } = rgbToHsl(c);
  const stops: [number, number][] = [
    [50, 97],
    [100, 94],
    [200, 86],
    [300, 76],
    [400, 64],
    [500, 52],
    [600, 43],
    [700, 35],
    [800, 27],
    [900, 20],
    [950, 12],
  ];
  return stops.map(([stop, l]) => ({
    stop,
    color: hslToRgb({ h, s: Math.min(100, s * (l > 85 || l < 20 ? 0.9 : 1)), l }),
  }));
}

export function randomColor(): RGBA {
  const bytes = crypto.getRandomValues(new Uint8Array(3));
  return hslToRgb({
    h: (bytes[0] / 255) * 360,
    s: 45 + (bytes[1] / 255) * 45,
    l: 40 + (bytes[2] / 255) * 25,
  });
}

export function suggestAccessible(fg: RGBA, bg: RGBA, targetRatio = 4.5): RGBA | null {
  if (contrastRatio(fg, bg) >= targetRatio) return fg;
  const hsl = rgbToHsl(fg);
  let best: RGBA | null = null;
  let bestDist = Infinity;
  for (let l = 0; l <= 100; l += 0.5) {
    const candidate = hslToRgb({ ...hsl, l }, 1);
    if (contrastRatio(candidate, bg) >= targetRatio) {
      const d = Math.abs(l - hsl.l);
      if (d < bestDist) {
        bestDist = d;
        best = candidate;
      }
    }
  }
  return best;
}
