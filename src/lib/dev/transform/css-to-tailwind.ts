// Pure client-side CSS -> Tailwind CSS utility translator (zero external deps)

export interface CssToTailwindOptions {
  outputFormat?: "rules" | "classes" | "jsx";
  remBase?: number;
}

export interface CssToTailwindResult {
  output: string;
  classes: string[];
  unmapped: string[];
}

const SPACING_SCALE: Record<number, string> = {
  0: "0",
  1: "px",
  2: "0.5",
  4: "1",
  6: "1.5",
  8: "2",
  10: "2.5",
  12: "3",
  14: "3.5",
  16: "4",
  20: "5",
  24: "6",
  28: "7",
  32: "8",
  36: "9",
  40: "10",
  44: "11",
  48: "12",
  56: "14",
  64: "16",
  80: "20",
  96: "24",
  112: "28",
  128: "32",
  144: "36",
  160: "40",
  176: "44",
  192: "48",
  208: "52",
  224: "56",
  240: "60",
  256: "64",
  288: "72",
  320: "80",
  384: "96",
};

const COLOR_HEX_MAP: Record<string, string> = {
  "#000": "black",
  "#000000": "black",
  "#fff": "white",
  "#ffffff": "white",
  black: "black",
  white: "white",
  transparent: "transparent",
  currentcolor: "current",
  inherit: "inherit",
  "#f8fafc": "slate-50", "#f1f5f9": "slate-100", "#e2e8f0": "slate-200", "#cbd5e1": "slate-300",
  "#94a3b8": "slate-400", "#64748b": "slate-500", "#475569": "slate-600", "#334155": "slate-700",
  "#1e293b": "slate-800", "#0f172a": "slate-900", "#020617": "slate-950",
  "#f9fafb": "gray-50", "#f3f4f6": "gray-100", "#e5e7eb": "gray-200", "#d1d5db": "gray-300",
  "#9ca3af": "gray-400", "#6b7280": "gray-500", "#4b5563": "gray-600", "#374151": "gray-700",
  "#1f2937": "gray-800", "#111827": "gray-900", "#030712": "gray-950",
  "#ef4444": "red-500", "#dc2626": "red-600", "#b91c1c": "red-700",
  "#22c55e": "green-500", "#16a34a": "green-600", "#15803d": "green-700",
  "#3b82f6": "blue-500", "#2563eb": "blue-600", "#1d4ed8": "blue-700",
  "#eab308": "yellow-500", "#f59e0b": "amber-500", "#f97316": "orange-500",
  "#a855f7": "purple-500", "#8b5cf6": "violet-500", "#ec4899": "pink-500",
  "#06b6d4": "cyan-500", "#14b8a6": "teal-500", "#6366f1": "indigo-500",
};

const FONT_SIZE_MAP: Record<string, string> = {
  "12px": "text-xs", "0.75rem": "text-xs",
  "14px": "text-sm", "0.875rem": "text-sm",
  "16px": "text-base", "1rem": "text-base",
  "18px": "text-lg", "1.125rem": "text-lg",
  "20px": "text-xl", "1.25rem": "text-xl",
  "24px": "text-2xl", "1.5rem": "text-2xl",
  "30px": "text-3xl", "1.875rem": "text-3xl",
  "36px": "text-4xl", "2.25rem": "text-4xl",
  "48px": "text-5xl", "3rem": "text-5xl",
  "60px": "text-6xl", "3.75rem": "text-6xl",
  "72px": "text-7xl", "4.5rem": "text-7xl",
  "96px": "text-8xl", "6rem": "text-8xl",
  "128px": "text-9xl", "8rem": "text-9xl",
};

const FONT_WEIGHT_MAP: Record<string, string> = {
  "100": "font-thin", "200": "font-extralight", "300": "font-light",
  "400": "font-normal", normal: "font-normal",
  "500": "font-medium", "600": "font-semibold",
  "700": "font-bold", bold: "font-bold",
  "800": "font-extrabold", "900": "font-black",
};

const RADIUS_MAP: Record<string, string> = {
  "0": "rounded-none", "0px": "rounded-none", none: "rounded-none",
  "2px": "rounded-sm", "0.125rem": "rounded-sm",
  "4px": "rounded", "0.25rem": "rounded",
  "6px": "rounded-md", "0.375rem": "rounded-md",
  "8px": "rounded-lg", "0.5rem": "rounded-lg",
  "12px": "rounded-xl", "0.75rem": "rounded-xl",
  "16px": "rounded-2xl", "1rem": "rounded-2xl",
  "24px": "rounded-3xl", "1.5rem": "rounded-3xl",
  "9999px": "rounded-full", "50%": "rounded-full",
};

const LINE_HEIGHT_MAP: Record<string, string> = {
  "1": "leading-none", "1.25": "leading-tight", "1.375": "leading-snug",
  "1.5": "leading-normal", "1.625": "leading-relaxed", "2": "leading-loose",
};

const LETTER_SPACING_MAP: Record<string, string> = {
  "-0.05em": "tracking-tighter", "-0.025em": "tracking-tight",
  "0": "tracking-normal", "0em": "tracking-normal",
  "0.025em": "tracking-wide", "0.05em": "tracking-wider", "0.1em": "tracking-widest",
};

const SIMPLE_EXACT: Record<string, Record<string, string>> = {
  display: {
    block: "block", "inline-block": "inline-block", inline: "inline",
    flex: "flex", "inline-flex": "inline-flex", grid: "grid", "inline-grid": "inline-grid",
    table: "table", contents: "contents", none: "hidden",
  },
  position: {
    static: "static", fixed: "fixed", absolute: "absolute", relative: "relative", sticky: "sticky",
  },
  "flex-direction": {
    row: "flex-row", "row-reverse": "flex-row-reverse", column: "flex-col", "column-reverse": "flex-col-reverse",
  },
  "flex-wrap": {
    wrap: "flex-wrap", "wrap-reverse": "flex-wrap-reverse", nowrap: "flex-nowrap",
  },
  "justify-content": {
    "flex-start": "justify-start", start: "justify-start",
    "flex-end": "justify-end", end: "justify-end",
    center: "justify-center",
    "space-between": "justify-between", "space-around": "justify-around", "space-evenly": "justify-evenly",
  },
  "align-items": {
    "flex-start": "items-start", start: "items-start",
    "flex-end": "items-end", end: "items-end",
    center: "items-center", baseline: "items-baseline", stretch: "items-stretch",
  },
  "align-self": {
    auto: "self-auto", "flex-start": "self-start", "flex-end": "self-end",
    center: "self-center", stretch: "self-stretch", baseline: "self-baseline",
  },
  "text-align": {
    left: "text-left", center: "text-center", right: "text-right", justify: "text-justify", start: "text-start", end: "text-end",
  },
  "text-transform": {
    uppercase: "uppercase", lowercase: "lowercase", capitalize: "capitalize", none: "normal-case",
  },
  "font-style": {
    italic: "italic", normal: "not-italic",
  },
  "text-decoration": {
    underline: "underline", overline: "overline", "line-through": "line-through", none: "no-underline",
  },
  "text-decoration-line": {
    underline: "underline", overline: "overline", "line-through": "line-through", none: "no-underline",
  },
  "white-space": {
    normal: "whitespace-normal", nowrap: "whitespace-nowrap", pre: "whitespace-pre",
    "pre-line": "whitespace-pre-line", "pre-wrap": "whitespace-pre-wrap", "break-spaces": "whitespace-break-spaces",
  },
  overflow: {
    auto: "overflow-auto", hidden: "overflow-hidden", clip: "overflow-clip", visible: "overflow-visible", scroll: "overflow-scroll",
  },
  "overflow-x": {
    auto: "overflow-x-auto", hidden: "overflow-x-hidden", clip: "overflow-x-clip", visible: "overflow-x-visible", scroll: "overflow-x-scroll",
  },
  "overflow-y": {
    auto: "overflow-y-auto", hidden: "overflow-y-hidden", clip: "overflow-y-clip", visible: "overflow-y-visible", scroll: "overflow-y-scroll",
  },
  visibility: {
    visible: "visible", hidden: "invisible", collapse: "collapse",
  },
  "box-sizing": {
    "border-box": "box-border", "content-box": "box-content",
  },
  "pointer-events": {
    none: "pointer-events-none", auto: "pointer-events-auto",
  },
  "user-select": {
    none: "select-none", text: "select-text", all: "select-all", auto: "select-auto",
  },
  cursor: {
    auto: "cursor-auto", default: "cursor-default", pointer: "cursor-pointer",
    wait: "cursor-wait", text: "cursor-text", move: "cursor-move",
    help: "cursor-help", "not-allowed": "cursor-not-allowed", grab: "cursor-grab", grabbing: "cursor-grabbing",
  },
  "object-fit": {
    contain: "object-contain", cover: "object-cover", fill: "object-fill", none: "object-none", "scale-down": "object-scale-down",
  },
  resize: {
    none: "resize-none", both: "resize", vertical: "resize-y", horizontal: "resize-x",
  },
  float: {
    left: "float-left", right: "float-right", none: "float-none",
  },
  "list-style-type": {
    none: "list-none", disc: "list-disc", decimal: "list-decimal",
  },
  "border-style": {
    solid: "border-solid", dashed: "border-dashed", dotted: "border-dotted", double: "border-double", none: "border-none",
  },
};

function arb(val: string): string {
  return `[${val.trim().replace(/\s+/g, "_")}]`;
}

function toPx(val: string, remBase: number): number | null {
  const v = val.trim().toLowerCase();
  if (v === "0") return 0;
  const px = v.match(/^(-?\d+(?:\.\d+)?)px$/);
  if (px) return Number(px[1]);
  const rem = v.match(/^(-?\d+(?:\.\d+)?)rem$/);
  if (rem) return Number(rem[1]) * remBase;
  return null;
}

function spacingToken(val: string, remBase: number): string {
  const v = val.trim().toLowerCase();
  if (v === "auto") return "auto";
  const px = toPx(v, remBase);
  if (px !== null) {
    const abs = Math.abs(px);
    if (abs in SPACING_SCALE) return SPACING_SCALE[abs];
  }
  return arb(v);
}

function colorToken(val: string): string {
  const lower = val.trim().toLowerCase();
  if (lower in COLOR_HEX_MAP) return COLOR_HEX_MAP[lower];
  return arb(val.trim());
}

function sizeToken(val: string, remBase: number, axis: "w" | "h"): string {
  const v = val.trim().toLowerCase();
  if (v === "auto") return `${axis}-auto`;
  if (v === "100%") return `${axis}-full`;
  if (v === "100vw" && axis === "w") return "w-screen";
  if (v === "100vh" && axis === "h") return "h-screen";
  if (v === "100dvh" && axis === "h") return "h-dvh";
  if (v === "fit-content") return `${axis}-fit`;
  if (v === "max-content") return `${axis}-max`;
  if (v === "min-content") return `${axis}-min`;
  const pct: Record<string, string> = { "50%": "1/2", "33.3333%": "1/3", "66.6667%": "2/3", "25%": "1/4", "75%": "3/4" };
  if (v in pct) return `${axis}-${pct[v]}`;
  const px = toPx(v, remBase);
  if (px !== null && px >= 0 && px in SPACING_SCALE) {
    return `${axis}-${SPACING_SCALE[px]}`;
  }
  return `${axis}-${arb(val)}`;
}

function splitBoxValues(val: string): string[] {
  return val.trim().split(/\s+/).filter(Boolean);
}

function mapBoxSpacing(prefix: string, rawVal: string, remBase: number): string[] {
  const parts = splitBoxValues(rawVal);
  const fmt = (side: string, v: string) => {
    const neg = v.trim().startsWith("-") && prefix === "m";
    const clean = neg ? v.trim().slice(1) : v.trim();
    return `${neg ? "-" : ""}${side}-${spacingToken(clean, remBase)}`;
  };
  if (parts.length === 1) return [fmt(prefix, parts[0])];
  if (parts.length === 2) return [fmt(`${prefix}y`, parts[0]), fmt(`${prefix}x`, parts[1])];
  if (parts.length === 3) return [fmt(`${prefix}t`, parts[0]), fmt(`${prefix}x`, parts[1]), fmt(`${prefix}b`, parts[2])];
  if (parts.length === 4) {
    return [fmt(`${prefix}t`, parts[0]), fmt(`${prefix}r`, parts[1]), fmt(`${prefix}b`, parts[2]), fmt(`${prefix}l`, parts[3])];
  }
  return [`${prefix}-${arb(rawVal)}`];
}

function mapDeclaration(prop: string, value: string, remBase: number): string[] | null {
  const p = prop.trim().toLowerCase();
  let v = value.trim();
  const important = /!important$/i.test(v);
  if (important) v = v.replace(/\s*!important$/i, "").trim();
  const vl = v.toLowerCase();

  const applyImp = (cls: string[]) => (important ? cls.map((c) => `${c}!`) : cls);

  if (p in SIMPLE_EXACT && vl in SIMPLE_EXACT[p]) {
    return applyImp([SIMPLE_EXACT[p][vl]]);
  }

  switch (p) {
    case "padding": return applyImp(mapBoxSpacing("p", v, remBase));
    case "padding-top": return applyImp([`pt-${spacingToken(v, remBase)}`]);
    case "padding-right": return applyImp([`pr-${spacingToken(v, remBase)}`]);
    case "padding-bottom": return applyImp([`pb-${spacingToken(v, remBase)}`]);
    case "padding-left": return applyImp([`pl-${spacingToken(v, remBase)}`]);
    case "margin": return applyImp(mapBoxSpacing("m", v, remBase));
    case "margin-top": return applyImp([`${v.startsWith("-") ? "-" : ""}mt-${spacingToken(v.replace(/^-/, ""), remBase)}`]);
    case "margin-right": return applyImp([`${v.startsWith("-") ? "-" : ""}mr-${spacingToken(v.replace(/^-/, ""), remBase)}`]);
    case "margin-bottom": return applyImp([`${v.startsWith("-") ? "-" : ""}mb-${spacingToken(v.replace(/^-/, ""), remBase)}`]);
    case "margin-left": return applyImp([`${v.startsWith("-") ? "-" : ""}ml-${spacingToken(v.replace(/^-/, ""), remBase)}`]);
    case "gap": return applyImp([`gap-${spacingToken(v, remBase)}`]);
    case "row-gap": return applyImp([`gap-y-${spacingToken(v, remBase)}`]);
    case "column-gap": return applyImp([`gap-x-${spacingToken(v, remBase)}`]);
    case "width": return applyImp([sizeToken(v, remBase, "w")]);
    case "height": return applyImp([sizeToken(v, remBase, "h")]);
    case "min-width": return applyImp([vl === "0" || vl === "0px" ? "min-w-0" : vl === "100%" ? "min-w-full" : `min-w-${spacingToken(v, remBase)}`]);
    case "max-width": return applyImp([vl === "100%" ? "max-w-full" : vl === "none" ? "max-w-none" : `max-w-${arb(v)}`]);
    case "min-height": return applyImp([vl === "100vh" ? "min-h-screen" : vl === "100%" ? "min-h-full" : `min-h-${spacingToken(v, remBase)}`]);
    case "max-height": return applyImp([vl === "100%" ? "max-h-full" : vl === "none" ? "max-h-none" : `max-h-${spacingToken(v, remBase)}`]);
    case "top": return applyImp([`top-${spacingToken(v, remBase)}`]);
    case "right": return applyImp([`right-${spacingToken(v, remBase)}`]);
    case "bottom": return applyImp([`bottom-${spacingToken(v, remBase)}`]);
    case "left": return applyImp([`left-${spacingToken(v, remBase)}`]);
    case "inset": return applyImp([`inset-${spacingToken(v, remBase)}`]);
    case "z-index": return applyImp([["0", "10", "20", "30", "40", "50", "auto"].includes(vl) ? `z-${vl}` : `z-${arb(v)}`]);
    case "flex": {
      if (vl === "1" || vl === "1 1 0%") return applyImp(["flex-1"]);
      if (vl === "auto" || vl === "1 1 auto") return applyImp(["flex-auto"]);
      if (vl === "initial" || vl === "0 1 auto") return applyImp(["flex-initial"]);
      if (vl === "none" || vl === "0 0 auto") return applyImp(["flex-none"]);
      return applyImp([`flex-${arb(v)}`]);
    }
    case "flex-grow": return applyImp([vl === "1" ? "grow" : vl === "0" ? "grow-0" : `grow-${arb(v)}`]);
    case "flex-shrink": return applyImp([vl === "1" ? "shrink" : vl === "0" ? "shrink-0" : `shrink-${arb(v)}`]);
    case "grid-template-columns": {
      const m = vl.match(/^repeat\((\d+),\s*minmax\(0,\s*1fr\)\)$/);
      return applyImp([m ? `grid-cols-${m[1]}` : `grid-cols-${arb(v)}`]);
    }
    case "color": return applyImp([`text-${colorToken(v)}`]);
    case "background-color": return applyImp([`bg-${colorToken(v)}`]);
    case "background": {
      if (/^(#|rgb|hsl|oklch)/i.test(v) || vl in COLOR_HEX_MAP) return applyImp([`bg-${colorToken(v)}`]);
      return applyImp([`bg-${arb(v)}`]);
    }
    case "font-size": return applyImp([FONT_SIZE_MAP[vl] ?? `text-${arb(v)}`]);
    case "font-weight": return applyImp([FONT_WEIGHT_MAP[vl] ?? `font-${arb(v)}`]);
    case "line-height": return applyImp([LINE_HEIGHT_MAP[vl] ?? `leading-${arb(v)}`]);
    case "letter-spacing": return applyImp([LETTER_SPACING_MAP[vl] ?? `tracking-${arb(v)}`]);
    case "border-radius": return applyImp([RADIUS_MAP[vl] ?? `rounded-${arb(v)}`]);
    case "border": {
      if (vl === "none" || vl === "0") return applyImp(["border-0"]);
      const parts = v.split(/\s+/);
      const out: string[] = [];
      for (const part of parts) {
        const pl = part.toLowerCase();
        if (pl === "1px") out.push("border");
        else if (/^\d+px$/.test(pl)) out.push(`border-${pl.slice(0, -2)}`);
        else if (pl in SIMPLE_EXACT["border-style"]) out.push(SIMPLE_EXACT["border-style"][pl]);
        else out.push(`border-${colorToken(part)}`);
      }
      return applyImp(out);
    }
    case "border-width": return applyImp([vl === "1px" ? "border" : vl === "0" || vl === "0px" ? "border-0" : `border-${arb(v)}`]);
    case "border-color": return applyImp([`border-${colorToken(v)}`]);
    case "opacity": {
      const n = Number(v);
      if (Number.isFinite(n) && n >= 0 && n <= 1) {
        const pct = Math.round(n * 100);
        return applyImp([`opacity-${pct}`]);
      }
      return applyImp([`opacity-${arb(v)}`]);
    }
    case "box-shadow": return applyImp([vl === "none" ? "shadow-none" : `shadow-${arb(v)}`]);
    case "transition": return applyImp([vl === "none" ? "transition-none" : "transition"]);
    case "aspect-ratio": return applyImp([vl === "1 / 1" || vl === "1/1" ? "aspect-square" : vl === "16 / 9" || vl === "16/9" ? "aspect-video" : `aspect-${arb(v)}`]);
    case "font-family": return applyImp([/mono/i.test(v) ? "font-mono" : /serif/i.test(v) && !/sans-serif/i.test(v) ? "font-serif" : /sans/i.test(v) ? "font-sans" : `font-${arb(v)}`]);
    case "fill": return applyImp([`fill-${colorToken(v)}`]);
    case "stroke": return applyImp([`stroke-${colorToken(v)}`]);
    case "outline": return applyImp([vl === "none" || vl === "0" ? "outline-none" : `outline-${arb(v)}`]);
    default:
      if (p.startsWith("--")) return null;
      return applyImp([`[${p}:${v.replace(/\s+/g, "_")}]`]);
  }
}

function mediaPrefix(query: string): string | null {
  const q = query.toLowerCase();
  if (/prefers-color-scheme:\s*dark/.test(q)) return "dark:";
  if (/min-width:\s*1536px/.test(q)) return "2xl:";
  if (/min-width:\s*1280px/.test(q)) return "xl:";
  if (/min-width:\s*1024px/.test(q)) return "lg:";
  if (/min-width:\s*768px/.test(q)) return "md:";
  if (/min-width:\s*640px/.test(q)) return "sm:";
  const minPx = q.match(/min-width:\s*([0-9.]+(?:px|rem|em))/);
  if (minPx) return `min-[${minPx[1]}]:`;
  const maxPx = q.match(/max-width:\s*([0-9.]+(?:px|rem|em))/);
  if (maxPx) return `max-[${maxPx[1]}]:`;
  return null;
}

function extractPseudoPrefix(selector: string): { base: string; prefix: string } {
  const map: Array<[RegExp, string]> = [
    [/:focus-visible\b/, "focus-visible:"],
    [/:focus-within\b/, "focus-within:"],
    [/:hover\b/, "hover:"],
    [/:focus\b/, "focus:"],
    [/:active\b/, "active:"],
    [/:disabled\b/, "disabled:"],
    [/:checked\b/, "checked:"],
    [/:first-child\b/, "first:"],
    [/:last-child\b/, "last:"],
    [/::placeholder\b/, "placeholder:"],
    [/::before\b/, "before:"],
    [/::after\b/, "after:"],
  ];
  let prefix = "";
  let base = selector;
  for (const [re, pf] of map) {
    if (re.test(base)) {
      prefix += pf;
      base = base.replace(re, "");
    }
  }
  return { base: base.trim() || selector.trim(), prefix };
}

function parseRuleList(
  css: string,
  activePrefix: string,
  remBase: number,
  groups: Map<string, string[]>,
  unmapped: string[],
) {
  const cleaned = css.replace(/\/\*[\s\S]*?\*\//g, "");
  let i = 0;
  while (i < cleaned.length) {
    const open = cleaned.indexOf("{", i);
    if (open === -1) {
      const rest = cleaned.slice(i).trim();
      if (rest) {
        const list = groups.get("(inline)") ?? [];
        for (const decl of rest.split(";")) {
          const colon = decl.indexOf(":");
          if (colon === -1) continue;
          const prop = decl.slice(0, colon).trim();
          const val = decl.slice(colon + 1).trim();
          const mapped = mapDeclaration(prop, val, remBase);
          if (mapped) list.push(...mapped.map((c) => `${activePrefix}${c}`));
          else unmapped.push(`${prop}: ${val}`);
        }
        groups.set("(inline)", list);
      }
      break;
    }

    const header = cleaned.slice(i, open).trim();
    let depth = 1;
    let j = open + 1;
    let quote: string | null = null;
    while (j < cleaned.length && depth > 0) {
      const ch = cleaned[j];
      if (quote) {
        if (ch === quote && cleaned[j - 1] !== "\\") quote = null;
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === "{") depth++;
      else if (ch === "}") depth--;
      j++;
    }
    const body = cleaned.slice(open + 1, j - 1).trim();

    if (header.startsWith("@media")) {
      const mp = mediaPrefix(header);
      if (mp) {
        parseRuleList(body, `${activePrefix}${mp}`, remBase, groups, unmapped);
      } else {
        unmapped.push(header);
      }
    } else if (header) {
      const { base, prefix } = extractPseudoPrefix(header);
      const list = groups.get(base) ?? [];
      for (const decl of body.split(";")) {
        const colon = decl.indexOf(":");
        if (colon === -1) continue;
        const prop = decl.slice(0, colon).trim();
        const val = decl.slice(colon + 1).trim();
        if (!prop || !val) continue;
        const mapped = mapDeclaration(prop, val, remBase);
        if (mapped) {
          for (const cls of mapped) list.push(`${activePrefix}${prefix}${cls}`);
        } else {
          unmapped.push(`${prop}: ${val}`);
        }
      }
      groups.set(base, list);
    }
    i = j;
  }
}

export function convertCssToTailwind(
  css: string,
  options: CssToTailwindOptions = {},
): CssToTailwindResult {
  const trimmed = css.trim();
  if (!trimmed) return { output: "", classes: [], unmapped: [] };

  const remBase = options.remBase ?? 16;
  const format = options.outputFormat ?? "rules";
  const groups = new Map<string, string[]>();
  const unmapped: string[] = [];

  parseRuleList(trimmed, "", remBase, groups, unmapped);

  const unique = (arr: string[]) => [...new Set(arr)];
  const allClasses = unique([...groups.values()].flat());

  let output = "";
  if (format === "classes") {
    output = allClasses.join(" ");
  } else if (format === "jsx") {
    output = `className="${allClasses.join(" ")}"`;
  } else {
    const blocks: string[] = [];
    for (const [sel, cls] of groups.entries()) {
      const deduped = unique(cls);
      blocks.push(sel === "(inline)" ? deduped.join(" ") : `${sel} {\n  @apply ${deduped.join(" ")};\n}`);
    }
    output = blocks.join("\n\n") + (unmapped.length ? `\n\n/* Unmapped:\n${unmapped.map((u) => ` * ${u}`).join("\n")}\n */` : "") + "\n";
  }

  return { output, classes: allClasses, unmapped };
}
