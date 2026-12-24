export type CssConvertMode = "js-objects" | "template-literal";

export interface CssToJsOptions {
  quotes?: "double" | "single";
  indent?: number;
  wrapExport?: boolean;
}

function stripCssComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

function toCamelCssProp(prop: string): string {
  const trimmed = prop.trim();
  if (trimmed.startsWith("--")) return trimmed;
  const lower = trimmed.toLowerCase();
  if (lower.startsWith("-ms-")) {
    return "ms" + lower.slice(4).replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
  }
  if (lower.startsWith("-")) {
    return lower
      .slice(1)
      .replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())
      .replace(/^([a-z])/, (_, c: string) => c.toUpperCase());
  }
  return lower.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
}

function splitTopLevelDeclarations(block: string): string[] {
  const parts: string[] = [];
  let cur = "";
  let quote: string | null = null;
  let parenDepth = 0;

  for (let i = 0; i < block.length; i++) {
    const ch = block[i];
    if (quote) {
      cur += ch;
      if (ch === quote && block[i - 1] !== "\\") quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      cur += ch;
    } else if (ch === "(") {
      parenDepth++;
      cur += ch;
    } else if (ch === ")") {
      parenDepth = Math.max(0, parenDepth - 1);
      cur += ch;
    } else if (ch === ";" && parenDepth === 0) {
      if (cur.trim()) parts.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

function parseDeclarations(block: string): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const decl of splitTopLevelDeclarations(block)) {
    const colon = decl.indexOf(":");
    if (colon === -1) continue;
    const rawProp = decl.slice(0, colon).trim();
    const rawVal = decl.slice(colon + 1).trim();
    if (!rawProp || !rawVal) continue;
    const key = toCamelCssProp(rawProp);
    // Keep pure numbers (like line-height: 1.5, z-index: 10, opacity: 0.8) as numbers
    out[key] = /^-?\d+(\.\d+)?$/.test(rawVal) ? Number(rawVal) : rawVal;
  }
  return out;
}

type CssAst = { [key: string]: string | number | CssAst };

function parseCssBlocks(css: string): CssAst {
  const cleaned = stripCssComments(css);
  const result: CssAst = {};
  let i = 0;
  const len = cleaned.length;

  while (i < len) {
    const open = cleaned.indexOf("{", i);
    if (open === -1) {
      const rest = cleaned.slice(i).trim();
      if (rest) Object.assign(result, parseDeclarations(rest));
      break;
    }

    const selectorPart = cleaned.slice(i, open).trim();
    // Match balanced braces
    let depth = 1;
    let j = open + 1;
    let quote: string | null = null;
    while (j < len && depth > 0) {
      const ch = cleaned[j];
      if (quote) {
        if (ch === quote && cleaned[j - 1] !== "\\") quote = null;
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === "{") {
        depth++;
      } else if (ch === "}") {
        depth--;
      }
      j++;
    }
    const body = cleaned.slice(open + 1, j - 1).trim();

    if (selectorPart) {
      // Handle declarations that may have appeared before the selector
      const lastSemi = selectorPart.lastIndexOf(";");
      const before = lastSemi >= 0 ? selectorPart.slice(0, lastSemi + 1).trim() : "";
      const selector = (lastSemi >= 0 ? selectorPart.slice(lastSemi + 1) : selectorPart).trim();
      if (before) Object.assign(result, parseDeclarations(before));

      const parsedBody = body.includes("{") ? parseCssBlocks(body) : parseDeclarations(body);
      if (selector in result && typeof result[selector] === "object" && result[selector] !== null) {
        result[selector] = { ...(result[selector] as CssAst), ...parsedBody };
      } else {
        result[selector] = parsedBody;
      }
    }
    i = j;
  }

  return result;
}

function formatJsKey(key: string, q: string): string {
  return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key) ? key : `${q}${key.replace(/\\/g, "\\\\").replace(new RegExp(q, "g"), `\\${q}`)}${q}`;
}

function formatJsValue(val: string | number | CssAst, level: number, indentSize: number, q: string): string {
  if (typeof val === "number") return String(val);
  if (typeof val === "string") {
    const escaped = val
      .replace(/\\/g, "\\\\")
      .replace(/\r?\n/g, "\\n")
      .replace(new RegExp(q, "g"), `\\${q}`);
    return `${q}${escaped}${q}`;
  }
  const entries = Object.entries(val);
  if (entries.length === 0) return "{}";
  const pad = " ".repeat((level + 1) * indentSize);
  const closePad = " ".repeat(level * indentSize);
  const lines = entries.map(
    ([k, v]) => `${pad}${formatJsKey(k, q)}: ${formatJsValue(v, level + 1, indentSize, q)},`,
  );
  return `{\n${lines.join("\n")}\n${closePad}}`;
}

export function cssToJsObjects(css: string, options: CssToJsOptions = {}): string {
  if (!css.trim()) return "";
  const ast = parseCssBlocks(css);
  const indent = options.indent ?? 2;
  const q = options.quotes === "single" ? "'" : '"';
  const body = formatJsValue(ast, 0, indent, q);
  return options.wrapExport ? `export const styles = ${body};\n` : `${body}\n`;
}

export function cssToTemplateLiteral(css: string): string {
  const trimmed = css.trim();
  if (!trimmed) return "";
  const escaped = trimmed.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$\{/g, "\\${");
  return `const styles = css\`\n${escaped
    .split("\n")
    .map((line) => (line.length ? `  ${line}` : ""))
    .join("\n")}\n\`;\n`;
}

export function convertCss(css: string, mode: CssConvertMode, options: CssToJsOptions = {}): string {
  return mode === "js-objects" ? cssToJsObjects(css, options) : cssToTemplateLiteral(css);
}
