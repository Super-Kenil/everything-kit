export type ClassValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | ClassValue[]
  | Record<string, boolean | null | undefined>;

function appendClass(input: ClassValue, out: string[]): void {
  if (!input && input !== 0) return;
  if (typeof input === "string" || typeof input === "number") {
    const str = String(input).trim();
    if (str) out.push(str);
    return;
  }
  if (Array.isArray(input)) {
    for (const item of input) appendClass(item, out);
    return;
  }
  if (typeof input === "object") {
    for (const [key, value] of Object.entries(input)) {
      if (value) out.push(key);
    }
  }
}

const FONT_SIZES = new Set([
  "xs", "sm", "base", "md", "lg", "xl", "2xl", "3xl", "4xl", "5xl", "6xl", "7xl", "8xl", "9xl", "2xs",
]);
const TEXT_ALIGNS = new Set(["left", "center", "right", "justify", "start", "end"]);
const FONT_WEIGHTS = new Set([
  "thin", "extralight", "light", "normal", "medium", "semibold", "bold", "extrabold", "black",
]);
const FONT_FAMILIES = new Set(["sans", "serif", "mono"]);
const BORDER_STYLES = new Set(["solid", "dashed", "dotted", "double", "hidden", "none"]);
const SHADOW_SIZES = new Set(["2xs", "xs", "sm", "md", "lg", "xl", "2xl", "inner", "none", "card", "lift"]);
const OVERFLOW_VALS = new Set(["auto", "hidden", "clip", "visible", "scroll"]);
const DISPLAY_CLASSES = new Set([
  "block", "inline-block", "inline", "flex", "inline-flex", "table", "inline-table",
  "grid", "inline-grid", "contents", "list-item", "hidden",
]);
const POSITION_CLASSES = new Set(["static", "fixed", "absolute", "relative", "sticky"]);
const ROUNDED_SIDES = ["t", "r", "b", "l", "tl", "tr", "br", "bl", "s", "e", "ss", "se", "es", "ee"];

function splitVariant(token: string): { prefix: string; base: string } {
  let depth = 0;
  let lastColon = -1;
  for (let i = 0; i < token.length; i++) {
    const ch = token[i];
    if (ch === "[" || ch === "(") depth++;
    else if (ch === "]" || ch === ")") depth = Math.max(0, depth - 1);
    else if (ch === ":" && depth === 0) lastColon = i;
  }
  if (lastColon === -1) return { prefix: "", base: token };
  return { prefix: token.slice(0, lastColon + 1), base: token.slice(lastColon + 1) };
}

function isLengthToken(val: string): boolean {
  return /^\d+(\.\d+)?$/.test(val) || /^\[.+\]$/.test(val) || /^\(.+\)$/.test(val);
}

function getConflictGroups(token: string): string[] {
  const { prefix, base } = splitVariant(token);
  if (!base) return [];
  const raw = base.startsWith("!") ? base.slice(1) : base;
  const neg = raw.startsWith("-");
  const core = neg ? raw.slice(1) : raw;

  if (DISPLAY_CLASSES.has(core)) return [`${prefix}display`];
  if (POSITION_CLASSES.has(core)) return [`${prefix}position`];

  const dash = core.indexOf("-");
  const head = dash === -1 ? core : core.slice(0, dash);
  const rest = dash === -1 ? "" : core.slice(dash + 1);

  if (core === "p" || (head === "p" && rest)) return [`${prefix}p`, `${prefix}px`, `${prefix}py`, `${prefix}pt`, `${prefix}pr`, `${prefix}pb`, `${prefix}pl`];
  if (head === "px" && rest) return [`${prefix}px`, `${prefix}pr`, `${prefix}pl`];
  if (head === "py" && rest) return [`${prefix}py`, `${prefix}pt`, `${prefix}pb`];
  if ((head === "pt" || head === "pr" || head === "pb" || head === "pl") && rest) return [`${prefix}${head}`];

  if (head === "m" && rest) return [`${prefix}m`, `${prefix}mx`, `${prefix}my`, `${prefix}mt`, `${prefix}mr`, `${prefix}mb`, `${prefix}ml`];
  if (head === "mx" && rest) return [`${prefix}mx`, `${prefix}mr`, `${prefix}ml`];
  if (head === "my" && rest) return [`${prefix}my`, `${prefix}mt`, `${prefix}mb`];
  if ((head === "mt" || head === "mr" || head === "mb" || head === "ml") && rest) return [`${prefix}${head}`];

  if (head === "size" && rest) return [`${prefix}w`, `${prefix}h`];
  if (head === "w" && rest) return [`${prefix}w`];
  if (head === "h" && rest) return [`${prefix}h`];
  if (core.startsWith("min-w-")) return [`${prefix}min-w`];
  if (core.startsWith("max-w-")) return [`${prefix}max-w`];
  if (core.startsWith("min-h-")) return [`${prefix}min-h`];
  if (core.startsWith("max-h-")) return [`${prefix}max-h`];

  if (head === "gap" && rest) return [`${prefix}gap`, `${prefix}gap-x`, `${prefix}gap-y`];
  if (core.startsWith("gap-x-")) return [`${prefix}gap-x`];
  if (core.startsWith("gap-y-")) return [`${prefix}gap-y`];

  if (head === "inset" && rest) {
    if (rest.startsWith("x-")) return [`${prefix}left`, `${prefix}right`];
    if (rest.startsWith("y-")) return [`${prefix}top`, `${prefix}bottom`];
    return [`${prefix}top`, `${prefix}right`, `${prefix}bottom`, `${prefix}left`];
  }
  if ((head === "top" || head === "right" || head === "bottom" || head === "left") && rest) return [`${prefix}${head}`];
  if (core.startsWith("translate-x-")) return [`${prefix}translate-x`];
  if (core.startsWith("translate-y-")) return [`${prefix}translate-y`];

  if (core === "rounded" || head === "rounded") {
    const subDash = rest.indexOf("-");
    const side = subDash === -1 ? rest : rest.slice(0, subDash);
    if (ROUNDED_SIDES.includes(side)) return [`${prefix}rounded-${side}`];
    return [`${prefix}rounded`, ...ROUNDED_SIDES.map((s) => `${prefix}rounded-${s}`)];
  }

  if (core === "border" || head === "border") {
    if (!rest) return [`${prefix}border-w`];
    if (BORDER_STYLES.has(rest)) return [`${prefix}border-style`];
    if (isLengthToken(rest)) return [`${prefix}border-w`];
    if (/^(x|y|t|r|b|l|s|e)(-|$)/.test(rest)) {
      const side = rest.split("-")[0];
      const tail = rest.slice(side.length + 1);
      if (!tail || isLengthToken(tail)) return [`${prefix}border-w-${side}`];
      return [`${prefix}border-c-${side}`];
    }
    return [`${prefix}border-c`];
  }

  if (head === "bg" && rest) {
    if (rest.startsWith("linear-") || rest.startsWith("radial-") || rest.startsWith("conic-") || rest === "none") {
      return [`${prefix}bg-image`];
    }
    return [`${prefix}bg-color`];
  }

  if (head === "text" && rest) {
    if (FONT_SIZES.has(rest) || /^\[(\d|\.|clamp|min|max|calc)/.test(rest)) return [`${prefix}text-size`];
    if (TEXT_ALIGNS.has(rest)) return [`${prefix}text-align`];
    return [`${prefix}text-color`];
  }

  if (head === "font" && rest) {
    if (FONT_WEIGHTS.has(rest)) return [`${prefix}font-weight`];
    if (FONT_FAMILIES.has(rest)) return [`${prefix}font-family`];
  }

  if (core === "shadow" || head === "shadow") {
    if (!rest || SHADOW_SIZES.has(rest) || /^\[/.test(rest)) return [`${prefix}shadow`];
    return [`${prefix}shadow-color`];
  }

  if (head === "z" && rest) return [`${prefix}z`];
  if (head === "leading" && rest) return [`${prefix}leading`];
  if (head === "tracking" && rest) return [`${prefix}tracking`];
  if (head === "opacity" && rest) return [`${prefix}opacity`];
  if (head === "cursor" && rest) return [`${prefix}cursor`];
  if (head === "justify" && rest) return [`${prefix}justify`];
  if (head === "items" && rest) return [`${prefix}items`];
  if (head === "self" && rest) return [`${prefix}self`];
  if (core === "shrink" || head === "shrink") return [`${prefix}shrink`];
  if (core === "grow" || head === "grow") return [`${prefix}grow`];
  if (core === "flex-1" || core === "flex-auto" || core === "flex-initial" || core === "flex-none") return [`${prefix}flex-sizing`];
  if (core === "flex-row" || core === "flex-col" || core === "flex-row-reverse" || core === "flex-col-reverse") return [`${prefix}flex-dir`];
  if (head === "overflow" && rest) {
    if (OVERFLOW_VALS.has(rest)) return [`${prefix}overflow-x`, `${prefix}overflow-y`];
    if (rest.startsWith("x-")) return [`${prefix}overflow-x`];
    if (rest.startsWith("y-")) return [`${prefix}overflow-y`];
  }
  if (core === "outline" || head === "outline") {
    if (!rest || rest === "none" || isLengthToken(rest)) return [`${prefix}outline-style`];
  }
  if (core === "ring" || head === "ring") {
    if (!rest || isLengthToken(rest) || rest === "0") return [`${prefix}ring-w`];
  }
  if (core === "resize" || head === "resize") return [`${prefix}resize`];
  if (core === "truncate" || core === "whitespace-nowrap" || core === "whitespace-normal" || core === "whitespace-pre" || core === "whitespace-pre-wrap") {
    if (core !== "truncate") return [`${prefix}whitespace`];
  }

  return [];
}

function mergeTailwind(raw: string): string {
  const tokens = raw.trim().split(/\s+/).filter(Boolean);
  if (tokens.length <= 1) return tokens[0] ?? "";

  const latestByGroup = new Map<string, number>();
  const tokenGroups = tokens.map((tok, idx) => {
    const groups = getConflictGroups(tok);
    for (const g of groups) latestByGroup.set(g, idx);
    return groups;
  });

  const result: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const groups = tokenGroups[i];
    if (groups.length === 0) {
      result.push(tokens[i]);
      continue;
    }
    const superseded = groups.every((g) => latestByGroup.get(g) !== i);
    if (!superseded) {
      result.push(tokens[i]);
    }
  }
  return result.join(" ");
}

export function cn(...inputs: ClassValue[]): string {
  const out: string[] = [];
  for (const input of inputs) appendClass(input, out);
  return mergeTailwind(out.join(" "));
}

export function mergeClassName<S>(
  base: string,
  extra?: string | ((state: S) => string | undefined),
): string | ((state: S) => string) {
  if (typeof extra === "function") {
    return (state: S) => cn(base, extra(state));
  }
  return cn(base, extra);
}
