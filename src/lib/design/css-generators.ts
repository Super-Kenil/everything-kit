export type CssGeneratorId =
  | "text-shadow"
  | "glassmorphism"
  | "neumorphism"
  | "neo-brutalism"
  | "button"
  | "blob"
  | "noise";

export interface CssControlOption {
  value: string;
  label: string;
}

export type CssControl =
  | {
      key: string;
      label: string;
      type: "range";
      min: number;
      max: number;
      step?: number;
      unit?: string;
      default: number;
    }
  | {
      key: string;
      label: string;
      type: "color";
      default: string;
    }
  | {
      key: string;
      label: string;
      type: "select";
      default: string;
      options: CssControlOption[];
    }
  | {
      key: string;
      label: string;
      type: "toggle";
      default: boolean;
    }
  | {
      key: string;
      label: string;
      type: "text";
      default: string;
    };

export type CssControlValues = Record<string, string | number | boolean>;

export interface CssGeneratorSpec {
  id: CssGeneratorId;
  preview: "text" | "glass" | "surface" | "box" | "button" | "blob";
  controls: CssControl[];
  css: (vals: CssControlValues) => string;
  style: (vals: CssControlValues) => React.CSSProperties;
  label?: (vals: CssControlValues) => string;
  stage?: (vals: CssControlValues) => string;
}

function hexTuple(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const full =
    clean.length === 3
      ? clean.replace(/./g, "$&$&")
      : clean.padEnd(6, "0").slice(0, 6);
  const val = parseInt(full, 16);
  return [(val >> 16) & 255, (val >> 8) & 255, val & 255];
}

const rgbaStr = (hex: string, alpha: number) =>
  `rgba(${hexTuple(hex).join(", ")}, ${+alpha.toFixed(3)})`;

function adjustHex(hex: string, amount: number): string {
  const adjusted = hexTuple(hex).map((v) =>
    Math.round(Math.min(255, Math.max(0, amount > 0 ? v + (255 - v) * amount : v * (1 + amount))))
  );
  return `#${adjusted.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

const numVal = (vals: CssControlValues, key: string) => Number(vals[key]);
const strVal = (vals: CssControlValues, key: string) => String(vals[key]);

function blobBorderRadius(seed: number, complexity: number): string {
  let state = seed >>> 0;
  const spread = 20 + 0.6 * complexity;
  const next = () => {
    state = (1664525 * state + 0x3c6ef35f) >>> 0;
    return Math.round(50 - spread / 2 + (state / 0x100000000) * spread);
  };
  const [a, b, c, d] = [next(), next(), next(), next()];
  return `${a}% ${100 - a}% ${b}% ${100 - b}% / ${c}% ${d}% ${100 - d}% ${100 - c}%`;
}

function noiseBgImage(freq: number, octaves: number, opacity: number): string {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='${freq}' numOctaves='${octaves}' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 ${opacity} 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>`;
  return `url("data:image/svg+xml,${svg.replace(/"/g, "'").replace(/</g, "%3C").replace(/>/g, "%3E")}")`;
}

function buildTextShadow(vals: CssControlValues): string {
  const layers = Math.max(1, numVal(vals, "layers"));
  const color = rgbaStr(strVal(vals, "color"), numVal(vals, "opacity") / 100);
  if (layers === 1) {
    return `${numVal(vals, "x")}px ${numVal(vals, "y")}px ${numVal(vals, "blur")}px ${color}`;
  }
  return Array.from({ length: layers }, (_, idx) => {
    const t = (idx + 1) / layers;
    return `${Math.round(numVal(vals, "x") * t)}px ${Math.round(numVal(vals, "y") * t)}px ${numVal(vals, "blur")}px ${color}`;
  }).join(", ");
}

function buildNeumorphismCss(vals: CssControlValues): string {
  const color = strVal(vals, "color");
  const dist = numVal(vals, "distance");
  const blur = numVal(vals, "blur");
  const intensity = numVal(vals, "intensity") / 100;
  const dark = adjustHex(color, -(1.4 * intensity));
  const light = adjustHex(color, 2.2 * intensity);
  const shape = strVal(vals, "shape");
  const shadow =
    shape === "pressed"
      ? `inset ${dist}px ${dist}px ${blur}px ${dark}, inset -${dist}px -${dist}px ${blur}px ${light}`
      : `${dist}px ${dist}px ${blur}px ${dark}, -${dist}px -${dist}px ${blur}px ${light}`;
  const bg =
    shape === "concave"
      ? `linear-gradient(145deg, ${adjustHex(color, -0.07)}, ${adjustHex(color, 0.07)})`
      : shape === "convex"
        ? `linear-gradient(145deg, ${adjustHex(color, 0.07)}, ${adjustHex(color, -0.07)})`
        : color;
  return `border-radius: ${numVal(vals, "radius")}px;\nbackground: ${bg};\nbox-shadow: ${shadow};`;
}

function buildButtonCss(vals: CssControlValues): string {
  const bg = strVal(vals, "bg");
  const fg = strVal(vals, "fg");
  const variant = strVal(vals, "style");
  const shared = `  padding: ${numVal(vals, "py")}px ${numVal(vals, "px")}px;\n  border-radius: ${numVal(vals, "radius")}px;\n  font-size: ${numVal(vals, "font")}px;\n  font-weight: ${strVal(vals, "weight")};\n  cursor: pointer;\n  transition: transform 120ms ease, box-shadow 120ms ease, background 120ms ease;`;
  const base =
    variant === "outline"
      ? `  background: transparent;\n  color: ${bg};\n  border: 2px solid ${bg};`
      : variant === "brutal"
        ? `  background: ${bg};\n  color: ${fg};\n  border: 2px solid #111111;\n  box-shadow: 4px 4px 0 #111111;`
        : variant === "soft"
          ? `  background: ${bg};\n  color: ${fg};\n  border: 0;\n  box-shadow: 0 6px 18px ${rgbaStr(bg, 0.45)};`
          : `  background: ${bg};\n  color: ${fg};\n  border: 0;`;
  const hover =
    variant === "brutal"
      ? "  transform: translate(-2px, -2px);\n  box-shadow: 6px 6px 0 #111111;"
      : variant === "outline"
        ? `  background: ${bg};\n  color: ${fg};`
        : `  background: ${adjustHex(bg, -0.12)};`;
  const active =
    variant === "brutal"
      ? "  transform: translate(2px, 2px);\n  box-shadow: 1px 1px 0 #111111;"
      : "  transform: translateY(1px);";

  return `.button {\n${base}\n${shared}\n}\n.button:hover {\n${hover}\n}\n.button:active {\n${active}\n}`;
}

function parseDeclarations(declBlock: string): React.CSSProperties {
  const out: Record<string, string> = {};
  for (const line of declBlock.split(/;\s*\n?|\n/)) {
    const m = line.trim().match(/^([a-z-]+)\s*:\s*(.+)$/i);
    if (m) {
      const prop = m[1]
        .replace(/^-webkit-/, "Webkit-")
        .replace(/-([a-z])/gi, (_, ch: string) => ch.toUpperCase());
      out[prop] = m[2].replace(/;$/, "");
    }
  }
  return out as React.CSSProperties;
}

export const CSS_GENERATORS: Record<CssGeneratorId, CssGeneratorSpec> = {
  "text-shadow": {
    id: "text-shadow",
    preview: "text",
    controls: [
      { key: "text", label: "Preview text", type: "text", default: "Everything Kit" },
      { key: "x", label: "Offset X", type: "range", min: -40, max: 40, unit: "px", default: 6 },
      { key: "y", label: "Offset Y", type: "range", min: -40, max: 40, unit: "px", default: 6 },
      { key: "blur", label: "Blur", type: "range", min: 0, max: 40, unit: "px", default: 0 },
      { key: "color", label: "Shadow color", type: "color", default: "#111111" },
      { key: "opacity", label: "Shadow opacity", type: "range", min: 0, max: 100, unit: "%", default: 100 },
      { key: "fg", label: "Text color", type: "color", default: "#FFD84D" },
      { key: "size", label: "Font size", type: "range", min: 16, max: 160, unit: "px", default: 84 },
      { key: "layers", label: "Layers (3D)", type: "range", min: 1, max: 12, default: 1 },
    ],
    css: (vals) => `color: ${strVal(vals, "fg")};\ntext-shadow: ${buildTextShadow(vals)};`,
    style: (vals) => ({
      color: strVal(vals, "fg"),
      textShadow: buildTextShadow(vals),
      fontSize: numVal(vals, "size"),
      fontWeight: 900,
      letterSpacing: "-0.04em",
    }),
    label: (vals) => strVal(vals, "text"),
  },
  glassmorphism: {
    id: "glassmorphism",
    preview: "glass",
    controls: [
      { key: "blur", label: "Blur", type: "range", min: 0, max: 40, unit: "px", default: 14 },
      { key: "tint", label: "Tint", type: "color", default: "#ffffff" },
      { key: "alpha", label: "Transparency", type: "range", min: 0, max: 100, unit: "%", default: 22 },
      { key: "saturate", label: "Saturation", type: "range", min: 100, max: 200, unit: "%", default: 160 },
      { key: "border", label: "Border opacity", type: "range", min: 0, max: 100, unit: "%", default: 35 },
      { key: "radius", label: "Radius", type: "range", min: 0, max: 48, unit: "px", default: 20 },
    ],
    css: (vals) =>
      `background: ${rgbaStr(strVal(vals, "tint"), numVal(vals, "alpha") / 100)};\n` +
      `backdrop-filter: blur(${numVal(vals, "blur")}px) saturate(${numVal(vals, "saturate")}%);\n` +
      `-webkit-backdrop-filter: blur(${numVal(vals, "blur")}px) saturate(${numVal(vals, "saturate")}%);\n` +
      `border: 1px solid ${rgbaStr(strVal(vals, "tint"), numVal(vals, "border") / 100)};\n` +
      `border-radius: ${numVal(vals, "radius")}px;\n` +
      `box-shadow: 0 8px 32px rgba(0, 0, 0, 0.18);`,
    style: (vals) => ({
      background: rgbaStr(strVal(vals, "tint"), numVal(vals, "alpha") / 100),
      backdropFilter: `blur(${numVal(vals, "blur")}px) saturate(${numVal(vals, "saturate")}%)`,
      WebkitBackdropFilter: `blur(${numVal(vals, "blur")}px) saturate(${numVal(vals, "saturate")}%)`,
      border: `1px solid ${rgbaStr(strVal(vals, "tint"), numVal(vals, "border") / 100)}`,
      borderRadius: numVal(vals, "radius"),
      boxShadow: "0 8px 32px rgba(0,0,0,.18)",
    }),
    stage: () =>
      "radial-gradient(circle at 25% 30%, #FF6B5E 0 18%, transparent 19%), radial-gradient(circle at 75% 70%, #4D6FFF 0 22%, transparent 23%), linear-gradient(135deg, #FFD84D, #B8A7FF)",
  },
  neumorphism: {
    id: "neumorphism",
    preview: "surface",
    controls: [
      { key: "color", label: "Surface color", type: "color", default: "#e0e5ec" },
      {
        key: "shape",
        label: "Shape",
        type: "select",
        default: "flat",
        options: [
          { value: "flat", label: "Flat" },
          { value: "concave", label: "Concave" },
          { value: "convex", label: "Convex" },
          { value: "pressed", label: "Pressed" },
        ],
      },
      { key: "distance", label: "Distance", type: "range", min: 2, max: 40, unit: "px", default: 14 },
      { key: "blur", label: "Blur", type: "range", min: 0, max: 80, unit: "px", default: 28 },
      { key: "intensity", label: "Intensity", type: "range", min: 5, max: 60, unit: "%", default: 18 },
      { key: "radius", label: "Radius", type: "range", min: 0, max: 100, unit: "px", default: 32 },
    ],
    css: (vals) => buildNeumorphismCss(vals),
    style: (vals) => parseDeclarations(buildNeumorphismCss(vals)),
    stage: (vals) => strVal(vals, "color"),
  },
  "neo-brutalism": {
    id: "neo-brutalism",
    preview: "box",
    controls: [
      { key: "bg", label: "Background", type: "color", default: "#FFD84D" },
      { key: "ink", label: "Border & shadow", type: "color", default: "#111111" },
      { key: "border", label: "Border width", type: "range", min: 1, max: 6, unit: "px", default: 2 },
      { key: "offset", label: "Shadow offset", type: "range", min: 0, max: 16, unit: "px", default: 6 },
      { key: "radius", label: "Radius", type: "range", min: 0, max: 24, unit: "px", default: 8 },
      { key: "hover", label: "Tactile hover/press", type: "toggle", default: true },
    ],
    css: (vals) => {
      const off = numVal(vals, "offset");
      const ink = strVal(vals, "ink");
      const base =
        `.card {\n  background: ${strVal(vals, "bg")};\n  border: ${numVal(vals, "border")}px solid ${ink};\n  border-radius: ${numVal(vals, "radius")}px;\n  box-shadow: ${off}px ${off}px 0 ${ink};\n  transition: transform 120ms ease, box-shadow 120ms ease;\n}`;
      if (!vals.hover) return base;
      return (
        `${base}\n` +
        `.card:hover {\n  transform: translate(-2px, -2px);\n  box-shadow: ${off + 2}px ${off + 2}px 0 ${ink};\n}\n` +
        `.card:active {\n  transform: translate(${Math.round(off / 2)}px, ${Math.round(off / 2)}px);\n  box-shadow: ${Math.round(off / 3)}px ${Math.round(off / 3)}px 0 ${ink};\n}`
      );
    },
    style: (vals) => ({
      background: strVal(vals, "bg"),
      border: `${numVal(vals, "border")}px solid ${strVal(vals, "ink")}`,
      borderRadius: numVal(vals, "radius"),
      boxShadow: `${numVal(vals, "offset")}px ${numVal(vals, "offset")}px 0 ${strVal(vals, "ink")}`,
    }),
  },
  button: {
    id: "button",
    preview: "button",
    controls: [
      { key: "text", label: "Label", type: "text", default: "Get started" },
      { key: "bg", label: "Background", type: "color", default: "#4D6FFF" },
      { key: "fg", label: "Text", type: "color", default: "#ffffff" },
      { key: "px", label: "Padding X", type: "range", min: 4, max: 48, unit: "px", default: 22 },
      { key: "py", label: "Padding Y", type: "range", min: 2, max: 28, unit: "px", default: 12 },
      { key: "radius", label: "Radius", type: "range", min: 0, max: 40, unit: "px", default: 10 },
      { key: "font", label: "Font size", type: "range", min: 11, max: 28, unit: "px", default: 16 },
      {
        key: "weight",
        label: "Weight",
        type: "select",
        default: "700",
        options: ["400", "500", "600", "700", "800", "900"].map((w) => ({ value: w, label: w })),
      },
      {
        key: "style",
        label: "Style",
        type: "select",
        default: "solid",
        options: [
          { value: "solid", label: "Solid" },
          { value: "outline", label: "Outline" },
          { value: "brutal", label: "Neo-brutal" },
          { value: "soft", label: "Soft shadow" },
        ],
      },
    ],
    css: (vals) => buildButtonCss(vals),
    style: (vals) => parseDeclarations(buildButtonCss(vals).split("\n}")[0].replace(/^\.button \{\n/, "")),
    label: (vals) => strVal(vals, "text"),
  },
  blob: {
    id: "blob",
    preview: "blob",
    controls: [
      { key: "seed", label: "Shape", type: "range", min: 1, max: 999, default: 42 },
      { key: "complexity", label: "Randomness", type: "range", min: 0, max: 100, unit: "%", default: 60 },
      { key: "bg", label: "Fill", type: "color", default: "#B8F34A" },
      { key: "outline", label: "Ink outline", type: "toggle", default: true },
    ],
    css: (vals) =>
      `border-radius: ${blobBorderRadius(numVal(vals, "seed"), numVal(vals, "complexity"))};\nbackground: ${strVal(vals, "bg")};${vals.outline ? "\nborder: 2px solid #111;" : ""}`,
    style: (vals) => ({
      borderRadius: blobBorderRadius(numVal(vals, "seed"), numVal(vals, "complexity")),
      background: strVal(vals, "bg"),
      border: vals.outline ? "2px solid #111" : undefined,
    }),
  },
  noise: {
    id: "noise",
    preview: "box",
    controls: [
      { key: "bg", label: "Base color", type: "color", default: "#4D6FFF" },
      { key: "freq", label: "Grain size", type: "range", min: 20, max: 200, default: 80 },
      { key: "octaves", label: "Detail", type: "range", min: 1, max: 6, default: 3 },
      { key: "opacity", label: "Strength", type: "range", min: 5, max: 100, unit: "%", default: 45 },
    ],
    css: (vals) =>
      `background-color: ${strVal(vals, "bg")};\nbackground-image: ${noiseBgImage(numVal(vals, "freq") / 100, numVal(vals, "octaves"), numVal(vals, "opacity") / 100)};`,
    style: (vals) => ({
      backgroundColor: strVal(vals, "bg"),
      backgroundImage: noiseBgImage(numVal(vals, "freq") / 100, numVal(vals, "octaves"), numVal(vals, "opacity") / 100),
      border: "2px solid #111",
    }),
  },
};

export function clampCss(minPx: number, maxPx: number, minVw: number, maxVw: number, root = 16) {
  const slope = (maxPx - minPx) / (maxVw - minVw);
  const intercept = minPx - slope * minVw;
  return {
    value: `clamp(${+(minPx / root).toFixed(4)}rem, ${+(intercept / root).toFixed(4)}rem + ${+(100 * slope).toFixed(4)}vw, ${+(maxPx / root).toFixed(4)}rem)`,
    slope,
    intercept,
  };
}
