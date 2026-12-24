export type MarkupJsxMode = "svg-to-jsx" | "svg-to-react-native" | "html-to-jsx";

export interface MarkupToJsxOptions {
  componentName?: string;
  wrapComponent?: boolean;
  typescript?: boolean;
  memo?: boolean;
  expandProps?: boolean;
}

// ---------------------------------------------------------------------------
// Attribute & tag mapping tables
// ---------------------------------------------------------------------------

const ATTR_MAP: Record<string, string> = {
  class: "className",
  for: "htmlFor",
  tabindex: "tabIndex",
  readonly: "readOnly",
  maxlength: "maxLength",
  minlength: "minLength",
  cellpadding: "cellPadding",
  cellspacing: "cellSpacing",
  colspan: "colSpan",
  rowspan: "rowSpan",
  usemap: "useMap",
  frameborder: "frameBorder",
  allowfullscreen: "allowFullScreen",
  autocomplete: "autoComplete",
  autofocus: "autoFocus",
  autoplay: "autoPlay",
  crossorigin: "crossOrigin",
  enctype: "encType",
  formaction: "formAction",
  formenctype: "formEncType",
  formmethod: "formMethod",
  formnovalidate: "formNoValidate",
  formtarget: "formTarget",
  hreflang: "hrefLang",
  httpequiv: "httpEquiv",
  "http-equiv": "httpEquiv",
  inputmode: "inputMode",
  novalidate: "noValidate",
  playsinline: "playsInline",
  referrerpolicy: "referrerPolicy",
  srcdoc: "srcDoc",
  srclang: "srcLang",
  srcset: "srcSet",
  contenteditable: "contentEditable",
  spellcheck: "spellCheck",
  accesskey: "accessKey",
  datetime: "dateTime",
  // SVG camelCase attributes
  "accept-charset": "acceptCharset",
  "alignment-baseline": "alignmentBaseline",
  "baseline-shift": "baselineShift",
  "clip-path": "clipPath",
  "clip-rule": "clipRule",
  "color-interpolation": "colorInterpolation",
  "color-interpolation-filters": "colorInterpolationFilters",
  "color-profile": "colorProfile",
  "color-rendering": "colorRendering",
  "dominant-baseline": "dominantBaseline",
  "enable-background": "enableBackground",
  "fill-opacity": "fillOpacity",
  "fill-rule": "fillRule",
  "flood-color": "floodColor",
  "flood-opacity": "floodOpacity",
  "font-family": "fontFamily",
  "font-size": "fontSize",
  "font-size-adjust": "fontSizeAdjust",
  "font-stretch": "fontStretch",
  "font-style": "fontStyle",
  "font-variant": "fontVariant",
  "font-weight": "fontWeight",
  "glyph-orientation-horizontal": "glyphOrientationHorizontal",
  "glyph-orientation-vertical": "glyphOrientationVertical",
  "image-rendering": "imageRendering",
  "letter-spacing": "letterSpacing",
  "lighting-color": "lightingColor",
  "marker-end": "markerEnd",
  "marker-mid": "markerMid",
  "marker-start": "markerStart",
  "overline-position": "overlinePosition",
  "overline-thickness": "overlineThickness",
  "paint-order": "paintOrder",
  "pointer-events": "pointerEvents",
  "shape-rendering": "shapeRendering",
  "stop-color": "stopColor",
  "stop-opacity": "stopOpacity",
  "strikethrough-position": "strikethroughPosition",
  "strikethrough-thickness": "strikethroughThickness",
  "stroke-dasharray": "strokeDasharray",
  "stroke-dashoffset": "strokeDashoffset",
  "stroke-linecap": "strokeLinecap",
  "stroke-linejoin": "strokeLinejoin",
  "stroke-miterlimit": "strokeMiterlimit",
  "stroke-opacity": "strokeOpacity",
  "stroke-width": "strokeWidth",
  "text-anchor": "textAnchor",
  "text-decoration": "textDecoration",
  "text-rendering": "textRendering",
  "underline-position": "underlinePosition",
  "underline-thickness": "underlineThickness",
  "unicode-bidi": "unicodeBidi",
  "vector-effect": "vectorEffect",
  "word-spacing": "wordSpacing",
  "writing-mode": "writingMode",
  "xlink:href": "xlinkHref",
  "xlink:actuate": "xlinkActuate",
  "xlink:arcrole": "xlinkArcrole",
  "xlink:role": "xlinkRole",
  "xlink:show": "xlinkShow",
  "xlink:title": "xlinkTitle",
  "xlink:type": "xlinkType",
  "xml:base": "xmlBase",
  "xml:lang": "xmlLang",
  "xml:space": "xmlSpace",
  "xmlns:xlink": "xmlnsXlink",
  viewbox: "viewBox",
  preserveaspectratio: "preserveAspectRatio",
  gradientunits: "gradientUnits",
  gradienttransform: "gradientTransform",
  patternunits: "patternUnits",
  patterntransform: "patternTransform",
  patterncontentunits: "patternContentUnits",
  spreadmethod: "spreadMethod",
  stddeviation: "stdDeviation",
  filterunits: "filterUnits",
  primitiveunits: "primitiveUnits",
  clippathunits: "clipPathUnits",
  maskunits: "maskUnits",
  maskcontentunits: "maskContentUnits",
  markerwidth: "markerWidth",
  markerheight: "markerHeight",
  markerunits: "markerUnits",
  refx: "refX",
  refy: "refY",
  startoffset: "startOffset",
  tablevalues: "tableValues",
};

const VOID_HTML_TAGS = new Set([
  "area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr",
]);

const BOOLEAN_ATTRS = new Set([
  "disabled", "checked", "selected", "readOnly", "required", "multiple", "autoFocus", "autoPlay", "controls", "loop",
  "muted", "playsInline", "noValidate", "formNoValidate", "allowFullScreen", "hidden", "open", "defer", "async",
]);

const RN_SVG_TAG_MAP: Record<string, string> = {
  svg: "Svg",
  circle: "Circle",
  ellipse: "Ellipse",
  g: "G",
  text: "Text",
  tspan: "TSpan",
  textpath: "TextPath",
  path: "Path",
  polygon: "Polygon",
  polyline: "Polyline",
  line: "Line",
  rect: "Rect",
  use: "Use",
  image: "Image",
  symbol: "Symbol",
  defs: "Defs",
  lineargradient: "LinearGradient",
  radialgradient: "RadialGradient",
  stop: "Stop",
  clippath: "ClipPath",
  pattern: "Pattern",
  mask: "Mask",
  marker: "Marker",
  foreignobject: "ForeignObject",
  filter: "Filter",
  fegaussianblur: "FeGaussianBlur",
  feoffset: "FeOffset",
  feblend: "FeBlend",
  fecolormatrix: "FeColorMatrix",
  feflood: "FeFlood",
  fecomposite: "FeComposite",
  femerge: "FeMerge",
  femergenode: "FeMergeNode",
};

// ---------------------------------------------------------------------------
// Minimal dependency-free XML/HTML tokenizer & tree builder
// ---------------------------------------------------------------------------

type Node =
  | { kind: "element"; tag: string; attrs: Array<{ name: string; value: string | null }>; children: Node[]; selfClosing: boolean }
  | { kind: "text"; value: string }
  | { kind: "comment"; value: string };

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function parseAttributes(raw: string): Array<{ name: string; value: string | null }> {
  const attrs: Array<{ name: string; value: string | null }> = [];
  const re = /([:@A-Za-z_][:@A-Za-z0-9_.\-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    const name = m[1];
    const value = m[2] ?? m[3] ?? m[4] ?? null;
    attrs.push({ name, value: value !== null ? decodeHtmlEntities(value) : null });
  }
  return attrs;
}

function parseMarkup(source: string, isHtml: boolean): Node[] {
  const root: Node[] = [];
  const stack: Array<{ tag: string; children: Node[] }> = [];
  const currentList = () => (stack.length ? stack[stack.length - 1].children : root);

  let i = 0;
  const len = source.length;
  while (i < len) {
    const lt = source.indexOf("<", i);
    if (lt === -1) {
      const text = source.slice(i);
      if (text) currentList().push({ kind: "text", value: text });
      break;
    }
    if (lt > i) {
      currentList().push({ kind: "text", value: source.slice(i, lt) });
    }

    // Comment
    if (source.startsWith("<!--", lt)) {
      const end = source.indexOf("-->", lt + 4);
      const closeIdx = end === -1 ? len : end;
      currentList().push({ kind: "comment", value: source.slice(lt + 4, closeIdx) });
      i = end === -1 ? len : end + 3;
      continue;
    }

    // Processing instruction / doctype / xml declaration
    if (source.startsWith("<?", lt)) {
      const end = source.indexOf("?>", lt + 2);
      i = end === -1 ? len : end + 2;
      continue;
    }
    if (/^<!doctype/i.test(source.slice(lt, lt + 10))) {
      const end = source.indexOf(">", lt + 2);
      i = end === -1 ? len : end + 1;
      continue;
    }

    // Closing tag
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

    // Opening tag (handle quoted `>` inside attributes)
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
    const tag = spaceIdx === -1 ? inner : inner.slice(0, spaceIdx);
    const attrStr = spaceIdx === -1 ? "" : inner.slice(spaceIdx + 1);
    const attrs = parseAttributes(attrStr);
    const isVoid = isHtml && VOID_HTML_TAGS.has(tag.toLowerCase());

    const el: Node = {
      kind: "element",
      tag,
      attrs,
      children: [],
      selfClosing: selfClosing || isVoid,
    };
    currentList().push(el);
    if (!selfClosing && !isVoid) {
      stack.push({ tag, children: el.children });
    }
    i = j + 1;
  }

  return root;
}

// ---------------------------------------------------------------------------
// Style string -> JSX style object literal
// ---------------------------------------------------------------------------

function cssPropToJs(prop: string): string {
  const trimmed = prop.trim();
  if (trimmed.startsWith("--")) return JSON.stringify(trimmed);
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

function convertStyleString(raw: string): string {
  const decls: string[] = [];
  let cur = "";
  let quote: string | null = null;
  let depth = 0;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (quote) {
      cur += ch;
      if (ch === quote && raw[i - 1] !== "\\") quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      cur += ch;
    } else if (ch === "(") {
      depth++;
      cur += ch;
    } else if (ch === ")") {
      depth = Math.max(0, depth - 1);
      cur += ch;
    } else if (ch === ";" && depth === 0) {
      if (cur.trim()) decls.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) decls.push(cur.trim());

  const pairs: string[] = [];
  for (const decl of decls) {
    const colon = decl.indexOf(":");
    if (colon === -1) continue;
    const key = cssPropToJs(decl.slice(0, colon));
    const val = decl.slice(colon + 1).trim();
    const isPureNum = /^-?\d+(\.\d+)?$/.test(val);
    pairs.push(`${key}: ${isPureNum ? val : JSON.stringify(val)}`);
  }
  return `{{ ${pairs.join(", ")} }}`;
}

function mapAttrName(raw: string, isSvg: boolean): string {
  if (raw.startsWith("data-") || raw.startsWith("aria-")) return raw;
  if (isSvg && raw === "class") return "className";
  const mapped = ATTR_MAP[raw] ?? ATTR_MAP[raw.toLowerCase()];
  if (mapped) return mapped;
  if (isSvg && raw.includes("-") && !raw.includes(":")) {
    return raw.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
  }
  return raw;
}

function formatAttr(
  name: string,
  value: string | null,
  mode: MarkupJsxMode,
): string | null {
  const isSvg = mode !== "html-to-jsx";
  if (mode === "svg-to-react-native" && (name === "xmlns" || name.startsWith("xmlns:"))) {
    return null;
  }
  const jsxName = mapAttrName(name, isSvg);
  if (jsxName === "style" && value !== null) {
    return `style=${convertStyleString(value)}`;
  }
  if (value === null) {
    return jsxName;
  }
  if (BOOLEAN_ATTRS.has(jsxName) && (value === "" || value.toLowerCase() === jsxName.toLowerCase() || value === "true")) {
    return jsxName;
  }
  if (mode === "html-to-jsx" && jsxName === "tabIndex" && /^-?\d+$/.test(value)) {
    return `tabIndex={${value}}`;
  }
  return `${jsxName}=${JSON.stringify(value)}`;
}

// ---------------------------------------------------------------------------
// AST -> JSX printer
// ---------------------------------------------------------------------------

function renderNodes(
  nodes: Node[],
  mode: MarkupJsxMode,
  indent: number,
  rnImports: Set<string>,
  expandPropsOnRoot: boolean,
  isRootLevel = false,
): string {
  const out: string[] = [];
  const pad = "  ".repeat(indent);

  for (const node of nodes) {
    if (node.kind === "comment") {
      if (mode === "svg-to-react-native") continue;
      const cleaned = node.value.replace(/\*\//g, "*\\/").trim();
      if (cleaned) out.push(`${pad}{/* ${cleaned} */}`);
      continue;
    }
    if (node.kind === "text") {
      const trimmed = node.value.trim();
      if (!trimmed) continue;
      const escaped = trimmed.replace(/[{}]/g, (c) => `{"${c}"}`);
      out.push(`${pad}${escaped}`);
      continue;
    }

    let tag = node.tag;
    if (mode === "svg-to-react-native") {
      const mapped = RN_SVG_TAG_MAP[tag.toLowerCase()];
      if (!mapped) continue;
      tag = mapped;
      rnImports.add(mapped);
    }

    const attrParts: string[] = [];
    for (const a of node.attrs) {
      const rendered = formatAttr(a.name, a.value, mode);
      if (rendered) attrParts.push(rendered);
    }
    if (isRootLevel && expandPropsOnRoot && mode !== "html-to-jsx") {
      attrParts.push("{...props}");
    }

    const singleLineAttrs = attrParts.length ? " " + attrParts.join(" ") : "";
    const useMultiLineAttrs = attrParts.length > 3 || singleLineAttrs.length > 72;
    const openAttrs = useMultiLineAttrs
      ? "\n" + attrParts.map((a) => `${pad}  ${a}`).join("\n") + `\n${pad}`
      : singleLineAttrs;

    const childStr = renderNodes(node.children, mode, indent + 1, rnImports, false, false);
    if (!childStr) {
      out.push(`${pad}<${tag}${openAttrs} />`);
    } else {
      const compactChild = childStr.trim();
      if (!compactChild.includes("\n") && !useMultiLineAttrs && compactChild.length < 50 && node.children.length === 1 && node.children[0].kind === "text") {
        out.push(`${pad}<${tag}${openAttrs}>${compactChild}</${tag}>`);
      } else {
        out.push(`${pad}<${tag}${openAttrs}>\n${childStr}\n${pad}</${tag}>`);
      }
    }
  }

  return out.join("\n");
}

function sanitizeComponentName(raw: string | undefined, fallback: string): string {
  const cleaned = (raw ?? "")
    .replace(/[^A-Za-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join("");
  if (!cleaned) return fallback;
  return /^[A-Za-z_]/.test(cleaned) ? cleaned : `Icon${cleaned}`;
}

export function convertMarkupToJsx(
  input: string,
  mode: MarkupJsxMode,
  options: MarkupToJsxOptions = {},
): string {
  const trimmed = input.trim();
  if (!trimmed) return "";

  const isHtml = mode === "html-to-jsx";
  const nodes = parseMarkup(trimmed, isHtml);
  const meaningfulNodes = nodes.filter(
    (n) => n.kind === "element" || (n.kind === "text" && n.value.trim().length > 0) || (n.kind === "comment" && mode !== "svg-to-react-native"),
  );

  if (meaningfulNodes.length === 0) {
    throw new Error(isHtml ? "No HTML elements found." : "No SVG elements found.");
  }

  const wrap = options.wrapComponent ?? mode !== "html-to-jsx";
  const ts = options.typescript ?? false;
  const memo = options.memo ?? false;
  const expandProps = options.expandProps ?? mode !== "html-to-jsx";
  const rnImports = new Set<string>();

  const bodyIndent = wrap ? 2 : 0;
  const body = renderNodes(meaningfulNodes, mode, bodyIndent, rnImports, wrap && expandProps, true);

  if (!wrap) {
    const elementCount = meaningfulNodes.filter((n) => n.kind === "element").length;
    if (elementCount > 1) {
      return `<>\n${body
        .split("\n")
        .map((l) => (l ? `  ${l}` : l))
        .join("\n")}\n</>\n`;
    }
    return `${body}\n`;
  }

  const compName = sanitizeComponentName(options.componentName, mode === "html-to-jsx" ? "Component" : "SvgIcon");
  const imports: string[] = [];
  if (mode === "svg-to-react-native") {
    const ordered = [...rnImports].sort((a, b) => (a === "Svg" ? -1 : b === "Svg" ? 1 : a.localeCompare(b)));
    const defaultPart = ordered.includes("Svg") ? "Svg" : "";
    const namedPart = ordered.filter((x) => x !== "Svg");
    const typeImport = ts ? ", type SvgProps" : "";
    if (defaultPart && namedPart.length) {
      imports.push(`import ${defaultPart}, { ${namedPart.join(", ")}${typeImport} } from "react-native-svg";`);
    } else if (defaultPart) {
      imports.push(`import ${defaultPart}${ts ? ", { type SvgProps }" : ""} from "react-native-svg";`);
    } else if (namedPart.length) {
      imports.push(`import { ${namedPart.join(", ")}${typeImport} } from "react-native-svg";`);
    }
  } else if (ts) {
    imports.push(`import type { SVGProps } from "react";`);
  }

  const propsSig = expandProps && mode !== "html-to-jsx"
    ? ts
      ? mode === "svg-to-react-native"
        ? "props: SvgProps"
        : "props: SVGProps<SVGSVGElement>"
      : "props"
    : "";

  const needsFragment = meaningfulNodes.filter((n) => n.kind === "element").length > 1;
  const wrappedBody = needsFragment
    ? `    <>\n${body
        .split("\n")
        .map((l) => (l ? `  ${l}` : l))
        .join("\n")}\n    </>`
    : body;

  const decl = `const ${compName} = (${propsSig}) => (\n${wrappedBody}\n);`;
  const exportLine = memo
    ? `\nexport default React.memo(${compName});`
    : `\nexport default ${compName};`;

  const reactImport = memo ? `import React from "react";\n` : "";
  return `${reactImport}${imports.length ? imports.join("\n") + "\n" : ""}${reactImport || imports.length ? "\n" : ""}${decl}\n${exportLine}\n`;
}
