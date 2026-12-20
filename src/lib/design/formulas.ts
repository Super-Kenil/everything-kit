export type FormulaInput =
  | {
      key: string;
      label: string;
      default: string;
      type?: "number";
      prefix?: string;
      suffix?: string;
      hint?: string;
    }
  | {
      key: string;
      label: string;
      default: string;
      type: "select";
      options: { value: string; label: string }[];
      hint?: string;
    }
  | {
      key: string;
      label: string;
      default: string;
      type: "list";
      hint?: string;
    }
  | {
      key: string;
      label: string;
      default: string;
      type: "text";
      hint?: string;
    };

export interface FormulaResultItem {
  label: string;
  value: number | string;
  format: "text" | "number" | "percent" | "int" | "money" | "multiple";
  sub?: string;
}

export interface FormulaSpec {
  id: string;
  inputs: FormulaInput[];
  explain?: string;
  compute: (vals: Record<string, string | number | number[]>) => FormulaResultItem[] | string;
}

const asNum = (v: unknown) => (typeof v === "number" ? v : NaN);
const INVALID = "Enter numbers in every field.";

export function parseList(raw: string): number[] {
  return raw
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map(Number)
    .filter(Number.isFinite);
}

export const DESIGN_FORMULAS: Record<string, FormulaSpec> = {
  "px-rem": {
    id: "px-rem",
    inputs: [
      {
        key: "mode",
        label: "Convert",
        default: "px",
        type: "select",
        options: [
          { value: "px", label: "px → rem / em" },
          { value: "rem", label: "rem / em → px" },
        ],
      },
      { key: "value", label: "Value", default: "24" },
      { key: "root", label: "Root / parent font size", default: "16", suffix: "px" },
    ],
    explain: "rem = px ÷ root font size · em is relative to the parent font size",
    compute: (v) => {
      const val = asNum(v.value);
      const root = asNum(v.root);
      if (![val, root].every(Number.isFinite) || root <= 0) return INVALID;
      const isRem = v.mode === "rem";
      const conv = isRem ? val * root : val / root;
      const unit = isRem ? "px" : "rem";
      return [
        { label: isRem ? "Pixels" : "rem", value: `${+conv.toFixed(4)}${unit}`, format: "text" },
        {
          label: isRem ? "In px" : "em (same parent size)",
          value: `${+conv.toFixed(4)}${isRem ? "px" : "em"}`,
          format: "text",
        },
        { label: "Percent of root", value: isRem ? 100 * val : (val / root) * 100, format: "percent" },
      ];
    },
  },
  viewport: {
    id: "viewport",
    inputs: [
      { key: "value", label: "Value", default: "5" },
      {
        key: "unit",
        label: "Unit",
        default: "vw",
        type: "select",
        options: ["vw", "vh", "vmin", "vmax", "px"].map((u) => ({ value: u, label: u })),
      },
      { key: "w", label: "Viewport width", default: "1440", suffix: "px" },
      { key: "h", label: "Viewport height", default: "900", suffix: "px" },
    ],
    explain: "1vw = 1% of viewport width · 1vh = 1% of height",
    compute: (v) => {
      const val = asNum(v.value);
      const w = asNum(v.w);
      const h = asNum(v.h);
      if (![val, w, h].every(Number.isFinite) || !w || !h) return INVALID;
      const px =
        v.unit === "px"
          ? val
          : (val / 100) *
            (v.unit === "vw"
              ? w
              : v.unit === "vh"
                ? h
                : v.unit === "vmin"
                  ? Math.min(w, h)
                  : Math.max(w, h));
      return [
        { label: "Pixels", value: `${+px.toFixed(3)}px`, format: "text" },
        { label: "vw", value: `${+((px / w) * 100).toFixed(4)}vw`, format: "text" },
        { label: "vh", value: `${+((px / h) * 100).toFixed(4)}vh`, format: "text" },
        { label: "rem (16px root)", value: `${+(px / 16).toFixed(4)}rem`, format: "text" },
      ];
    },
  },
  "grid-8": {
    id: "grid-8",
    inputs: [
      { key: "value", label: "Value", default: "37", suffix: "px" },
      { key: "base", label: "Grid base", default: "8", suffix: "px" },
    ],
    explain: "Snap any size to the nearest multiple of the grid",
    compute: (v) => {
      const val = asNum(v.value);
      const base = asNum(v.base);
      if (![val, base].every(Number.isFinite) || base <= 0) return INVALID;
      const nearest = Math.round(val / base) * base;
      return [
        { label: "Nearest on grid", value: `${nearest}px`, format: "text", sub: `${nearest / base} × ${base}px` },
        { label: "Round down", value: `${Math.floor(val / base) * base}px`, format: "text" },
        { label: "Round up", value: `${Math.ceil(val / base) * base}px`, format: "text" },
        {
          label: "Scale",
          value: Array.from({ length: 10 }, (_, idx) => `${(idx + 1) * base}`).join(" · "),
          format: "text",
        },
      ];
    },
  },
  "golden-ratio": {
    id: "golden-ratio",
    inputs: [{ key: "value", label: "Size", default: "960", suffix: "px" }],
    explain: "φ ≈ 1.618: a : b = (a + b) : a",
    compute: (v) => {
      const val = asNum(v.value);
      if (!Number.isFinite(val)) return INVALID;
      const phi = (1 + Math.sqrt(5)) / 2;
      const fmtVal = (n: number) => +n.toFixed(2);
      return [
        {
          label: "Larger part (a)",
          value: fmtVal(val / phi),
          format: "number",
          sub: `${fmtVal(val / phi)} + ${fmtVal(val - val / phi)} = ${val}`,
        },
        { label: "Smaller part (b)", value: fmtVal(val - val / phi), format: "number" },
        { label: "× φ", value: fmtVal(val * phi), format: "number" },
        {
          label: "Type scale (÷/× φ)",
          value: [val / phi / phi, val / phi, val, val * phi, val * phi * phi].map(fmtVal).join(" · "),
          format: "text",
        },
      ];
    },
  },
};
