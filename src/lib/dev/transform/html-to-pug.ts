// Minimal pure client-side HTML -> Pug converter (zero external deps)

const VOID_TAGS = new Set([
  "area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr",
]);

const RAW_TEXT_TAGS = new Set(["script", "style", "pre", "textarea"]);

type PugNode =
  | { kind: "element"; tag: string; attrs: Array<{ name: string; value: string | null }>; children: PugNode[] }
  | { kind: "text"; value: string }
  | { kind: "comment"; value: string }
  | { kind: "doctype"; value: string };

export interface HtmlToPugOptions {
  indent?: number;
  fragment?: boolean;
  doubleQuotes?: boolean;
  commas?: boolean;
}

function decodeEntities(str: string): string {
  return str
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, "\u00a0")
    .replace(/&amp;/g, "&");
}

function parseAttrs(raw: string): Array<{ name: string; value: string | null }> {
  const attrs: Array<{ name: string; value: string | null }> = [];
  const re = /([:@A-Za-z_][:@A-Za-z0-9_.\-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    const val = m[2] ?? m[3] ?? m[4] ?? null;
    attrs.push({ name: m[1], value: val !== null ? decodeEntities(val) : null });
  }
  return attrs;
}

function parseHtml(source: string): PugNode[] {
  const root: PugNode[] = [];
  const stack: Array<{ tag: string; children: PugNode[] }> = [];
  const current = () => (stack.length ? stack[stack.length - 1].children : root);

  let i = 0;
  const len = source.length;
  while (i < len) {
    const lt = source.indexOf("<", i);
    if (lt === -1) {
      const rest = source.slice(i);
      if (rest) current().push({ kind: "text", value: rest });
      break;
    }
    if (lt > i) {
      current().push({ kind: "text", value: source.slice(i, lt) });
    }

    if (source.startsWith("<!--", lt)) {
      const end = source.indexOf("-->", lt + 4);
      const closeIdx = end === -1 ? len : end;
      current().push({ kind: "comment", value: source.slice(lt + 4, closeIdx) });
      i = end === -1 ? len : end + 3;
      continue;
    }

    if (/^<!doctype/i.test(source.slice(lt, lt + 10))) {
      const end = source.indexOf(">", lt + 2);
      const raw = end === -1 ? source.slice(lt + 2) : source.slice(lt + 2, end);
      current().push({ kind: "doctype", value: raw.replace(/^doctype\s*/i, "").trim() });
      i = end === -1 ? len : end + 1;
      continue;
    }

    if (source.startsWith("<?", lt)) {
      const end = source.indexOf("?>", lt + 2);
      i = end === -1 ? len : end + 2;
      continue;
    }

    if (source[lt + 1] === "/") {
      const end = source.indexOf(">", lt + 2);
      if (end === -1) break;
      const closeTag = source.slice(lt + 2, end).trim().toLowerCase();
      for (let s = stack.length - 1; s >= 0; s--) {
        if (stack[s].tag.toLowerCase() === closeTag) {
          stack.length = s;
          break;
        }
      }
      i = end + 1;
      continue;
    }

    let j = lt + 1;
    let quote: string | null = null;
    while (j < len) {
      const ch = source[j];
      if (quote) {
        if (ch === quote) quote = null;
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === ">") {
        break;
      }
      j++;
    }
    if (j >= len) break;

    const rawTag = source.slice(lt + 1, j).trim();
    const selfClosing = rawTag.endsWith("/");
    const inner = selfClosing ? rawTag.slice(0, -1).trim() : rawTag;
    const spaceIdx = inner.search(/\s/);
    const tag = (spaceIdx === -1 ? inner : inner.slice(0, spaceIdx)).toLowerCase();
    const attrStr = spaceIdx === -1 ? "" : inner.slice(spaceIdx + 1);
    const attrs = parseAttrs(attrStr);
    const isVoid = VOID_TAGS.has(tag);

    const el: Extract<PugNode, { kind: "element" }> = {
      kind: "element",
      tag,
      attrs,
      children: [],
    };
    current().push(el);
    i = j + 1;

    if (!selfClosing && !isVoid) {
      if (RAW_TEXT_TAGS.has(tag)) {
        const closeRe = new RegExp(`</${tag}\\s*>`, "ig");
        closeRe.lastIndex = i;
        const match = closeRe.exec(source);
        const endPos = match ? match.index : len;
        const rawBody = source.slice(i, endPos);
        if (rawBody.trim()) {
          el.children.push({ kind: "text", value: rawBody });
        }
        i = match ? closeRe.lastIndex : len;
      } else {
        stack.push({ tag, children: el.children });
      }
    }
  }
  return root;
}

function quoteVal(val: string, doubleQuotes: boolean): string {
  const q = doubleQuotes ? '"' : "'";
  const escaped = val
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(new RegExp(q, "g"), `\\${q}`);
  return `${q}${escaped}${q}`;
}

function formatPugIdent(name: string): string {
  return /^[A-Za-z_][A-Za-z0-9_-]*$/.test(name) ? name : `'${name}'`;
}

function isSimpleCssIdent(val: string): boolean {
  return /^-?[_a-zA-Z][_a-zA-Z0-9-]*$/.test(val);
}

function formatElementHead(
  node: Extract<PugNode, { kind: "element" }>,
  opts: Required<HtmlToPugOptions>,
): string {
  let idPart = "";
  const classParts: string[] = [];
  const otherAttrs: Array<{ name: string; value: string | null }> = [];

  for (const attr of node.attrs) {
    if (attr.name === "id" && attr.value && isSimpleCssIdent(attr.value)) {
      idPart = `#${attr.value}`;
    } else if (attr.name === "class" && attr.value !== null) {
      const tokens = attr.value.trim().split(/\s+/).filter(Boolean);
      if (tokens.length && tokens.every(isSimpleCssIdent)) {
        classParts.push(...tokens.map((t) => `.${t}`));
      } else {
        otherAttrs.push(attr);
      }
    } else {
      otherAttrs.push(attr);
    }
  }

  const shorthand = `${idPart}${classParts.join("")}`;
  const tagPrefix = node.tag === "div" && shorthand ? shorthand : `${node.tag}${shorthand}`;

  if (otherAttrs.length === 0) return tagPrefix;

  const sep = opts.commas ? ", " : " ";
  const formatted = otherAttrs.map((a) => {
    const key = formatPugIdent(a.name);
    if (a.value === null || a.value === "") return key;
    return `${key}=${quoteVal(a.value, opts.doubleQuotes)}`;
  });
  return `${tagPrefix}(${formatted.join(sep)})`;
}

function renderNodes(
  nodes: PugNode[],
  level: number,
  opts: Required<HtmlToPugOptions>,
): string[] {
  const pad = " ".repeat(level * opts.indent);
  const childPad = " ".repeat((level + 1) * opts.indent);
  const lines: string[] = [];

  for (const node of nodes) {
    if (node.kind === "doctype") {
      if (opts.fragment) continue;
      lines.push(`${pad}doctype${node.value ? ` ${node.value}` : ""}`);
      continue;
    }
    if (node.kind === "comment") {
      const text = node.value.trim();
      if (!text) continue;
      const parts = text.split(/\r?\n/);
      if (parts.length === 1) {
        lines.push(`${pad}// ${parts[0]}`);
      } else {
        lines.push(`${pad}//`);
        for (const p of parts) lines.push(`${childPad}${p.trim()}`);
      }
      continue;
    }
    if (node.kind === "text") {
      const cleaned = decodeEntities(node.value);
      if (!cleaned.trim()) continue;
      for (const line of cleaned.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (trimmed) lines.push(`${pad}| ${trimmed}`);
      }
      continue;
    }

    const head = formatElementHead(node, opts);
    const meaningful = node.children.filter(
      (c) => c.kind !== "text" || c.value.trim().length > 0,
    );

    if (meaningful.length === 0) {
      lines.push(`${pad}${head}`);
      continue;
    }

    if (RAW_TEXT_TAGS.has(node.tag) && meaningful.length === 1 && meaningful[0].kind === "text") {
      const rawLines = meaningful[0].value.replace(/^\r?\n/, "").replace(/\s+$/, "").split(/\r?\n/);
      if (rawLines.length === 1 && rawLines[0].trim().length < 80 && node.tag !== "script" && node.tag !== "style") {
        lines.push(`${pad}${head} ${rawLines[0].trim()}`);
      } else {
        lines.push(`${pad}${head}.`);
        const baseIndent = rawLines
          .filter((l) => l.trim().length > 0)
          .reduce((min, l) => Math.min(min, l.match(/^\s*/)?.[0].length ?? 0), Infinity);
        const strip = Number.isFinite(baseIndent) ? baseIndent : 0;
        for (const rl of rawLines) {
          lines.push(rl.trim().length ? `${childPad}${rl.slice(strip)}` : "");
        }
      }
      continue;
    }

    if (meaningful.length === 1 && meaningful[0].kind === "text") {
      const text = decodeEntities(meaningful[0].value).trim().replace(/\s+/g, " ");
      if (text.length <= 80 && !text.includes("\n")) {
        lines.push(`${pad}${head} ${text}`);
        continue;
      }
    }

    lines.push(`${pad}${head}`);
    lines.push(...renderNodes(meaningful, level + 1, opts));
  }

  return lines;
}

export function convertHtmlToPug(input: string, options: HtmlToPugOptions = {}): string {
  const trimmed = input.trim();
  if (!trimmed) return "";

  const opts: Required<HtmlToPugOptions> = {
    indent: options.indent ?? 2,
    fragment: options.fragment ?? false,
    doubleQuotes: options.doubleQuotes ?? true,
    commas: options.commas ?? true,
  };

  let nodes = parseHtml(trimmed);
  if (opts.fragment) {
    // Drop doctype if fragment mode is enabled
    nodes = nodes.filter((n) => n.kind !== "doctype");
  }
  if (nodes.length === 0) {
    throw new Error("No HTML content found.");
  }

  return renderNodes(nodes, 0, opts).join("\n") + "\n";
}
