export interface SvgOptimizeOptions {
  removeComments: boolean;
  removeMetadata: boolean;
  removeTitleDesc: boolean;
  removeEditorData: boolean;
  removeEmptyGroups: boolean;
  collapseWhitespace: boolean;
  precision: number | null;
  removeDimensions: boolean;
}

export const DEFAULT_OPTIMIZE: SvgOptimizeOptions = {
  removeComments: true,
  removeMetadata: true,
  removeTitleDesc: false,
  removeEditorData: true,
  removeEmptyGroups: true,
  collapseWhitespace: true,
  precision: 3,
  removeDimensions: false,
};

export class SvgParseError extends Error {}

function parseSvgDoc(raw: string): Document {
  const doc = new DOMParser().parseFromString(raw, "image/svg+xml");
  const err = doc.querySelector("parsererror");
  if (err || doc.documentElement.nodeName.toLowerCase() !== "svg") {
    throw new SvgParseError(
      err ? (err.textContent ?? "").split("\n")[0].slice(0, 200) || "The file is not well-formed XML." : "The root element is not <svg>."
    );
  }
  return doc;
}

function parsePx(val: string | null): number | null {
  if (!val) return null;
  const m = val.match(/^\s*([\d.]+)\s*(px)?\s*$/);
  return m ? parseFloat(m[1]) : null;
}

const EDITOR_RE = /inkscape|sodipodi|sketch|figma|adobe|illustrator|serif|bx|krita|vectornator/i;

const NUMERIC_ATTRS = new Set([
  "d",
  "points",
  "x",
  "y",
  "x1",
  "y1",
  "x2",
  "y2",
  "cx",
  "cy",
  "r",
  "rx",
  "ry",
  "width",
  "height",
  "transform",
  "viewBox",
  "stroke-width",
  "offset",
  "fx",
  "fy",
]);

const ALLOWED_SVG_TAGS = new Set([
  "svg", "a", "altglyph", "altglyphdef", "altglyphitem", "animatecolor",
  "animatemotion", "animatetransform", "circle", "clippath", "defs", "desc",
  "ellipse", "enterkeyhint", "exportparts", "filter", "font", "g", "glyph",
  "glyphref", "hkern", "image", "inputmode", "line", "lineargradient", "marker",
  "mask", "metadata", "mpath", "part", "path", "pattern", "polygon", "polyline",
  "radialgradient", "rect", "stop", "style", "switch", "symbol", "text",
  "textpath", "title", "tref", "tspan", "use", "view", "vkern",
  "feblend", "fecolormatrix", "fecomponenttransfer", "fecomposite", "feconvolvematrix",
  "fediffuselighting", "fedisplacementmap", "fedistantlight", "fedropshadow",
  "feflood", "fefunca", "fefuncb", "fefuncg", "fefuncr", "fegaussianblur",
  "feimage", "femerge", "femergenode", "femorphology", "feoffset",
  "fepointlight", "fespecularlighting", "fespotlight", "fetile", "feturbulence",
]);

const FORBIDDEN_TAGS = new Set(["script", "foreignobject", "iframe", "embed", "object"]);

const UNSAFE_URI_RE = /^\s*(https?:|\/\/|ftp:|javascript:|vbscript:|data:text\/html)/i;

export function sanitizeSvgKeepUse(raw: string): string {
  const doc = parseSvgDoc(raw);
  const root = doc.documentElement;

  const sanitizeNode = (el: Element) => {
    for (const child of Array.from(el.children)) {
      const local = child.localName.toLowerCase();
      if (FORBIDDEN_TAGS.has(local) || !ALLOWED_SVG_TAGS.has(local)) {
        child.remove();
        continue;
      }

      for (const attr of Array.from(child.attributes)) {
        const lower = attr.name.toLowerCase();
        if (lower.startsWith("on")) {
          child.removeAttribute(attr.name);
          continue;
        }
        if (["href", "xlink:href", "src", "srcset", "action", "formaction", "poster", "background"].includes(lower)) {
          if (UNSAFE_URI_RE.test(attr.value)) {
            child.removeAttribute(attr.name);
            continue;
          }
        }
        if (lower === "style") {
          if (/url\s*\(\s*['"]?\s*(https?:|\/\/|javascript:|vbscript:)/i.test(attr.value)) {
            child.removeAttribute(attr.name);
            continue;
          }
        }
      }

      if (local === "use") {
        const href = child.getAttribute("href") ?? child.getAttribute("xlink:href");
        if (href && !href.startsWith("#")) {
          child.remove();
          continue;
        }
      }

      if (local === "style" && child.textContent) {
        child.textContent = child.textContent.replace(/url\s*\(\s*['"]?\s*(https?:|\/\/|javascript:)[^)]*\)/gi, "");
      }

      sanitizeNode(child);
    }
  };

  for (const attr of Array.from(root.attributes)) {
    const lower = attr.name.toLowerCase();
    if (lower.startsWith("on")) root.removeAttribute(attr.name);
    if (lower === "style" && /url\s*\(\s*['"]?\s*(https?:|\/\/|javascript:|vbscript:)/i.test(attr.value)) {
      root.removeAttribute(attr.name);
    }
  }

  sanitizeNode(root);
  return new XMLSerializer().serializeToString(doc);
}

export interface SvgInfo {
  width: string | null;
  height: string | null;
  viewBox: number[] | null;
  intrinsic: { w: number; h: number };
  elements: number;
  tagCounts: [string, number][];
  risks: {
    scripts: number;
    handlers: number;
    foreignObjects: number;
    externalRefs: number;
  };
}

export function inspectSvg(raw: string): SvgInfo {
  const root = parseSvgDoc(raw).documentElement;
  const vbParts = root.getAttribute("viewBox")?.trim().split(/[\s,]+/).map(Number);
  const viewBox = vbParts && vbParts.length === 4 && vbParts.every(Number.isFinite) ? vbParts : null;
  const width = root.getAttribute("width");
  const height = root.getAttribute("height");
  let w = parsePx(width);
  let h = parsePx(height);

  if ((!w || !h) && viewBox) {
    const aspect = viewBox[2] / viewBox[3] || 1;
    if (w && !h) h = w / aspect;
    else if (h && !w) w = h * aspect;
    else {
      w = viewBox[2];
      h = viewBox[3];
    }
  }

  const descendants = Array.from(root.querySelectorAll("*"));
  const counts = new Map<string, number>();
  let handlers = 0;
  let externalRefs = 0;

  for (const el of [root, ...descendants]) {
    counts.set(el.localName, (counts.get(el.localName) ?? 0) + 1);
    for (const attr of Array.from(el.attributes)) {
      if (/^on/i.test(attr.name)) handlers++;
      if ((attr.localName === "href" || attr.localName === "src") && /^\s*(https?:|\/\/)/i.test(attr.value)) {
        externalRefs++;
      }
      if (attr.name === "style" && /url\(\s*['"]?(https?:|\/\/)/i.test(attr.value)) {
        externalRefs++;
      }
    }
  }

  return {
    width,
    height,
    viewBox,
    intrinsic: { w: Math.max(1, Math.round(w ?? 300)), h: Math.max(1, Math.round(h ?? 150)) },
    elements: descendants.length + 1,
    tagCounts: [...counts.entries()].sort((a, b) => b[1] - a[1]),
    risks: {
      scripts: counts.get("script") ?? 0,
      handlers,
      foreignObjects: counts.get("foreignObject") ?? 0,
      externalRefs,
    },
  };
}

function roundNumbers(value: string, precision: number): string {
  return value.replace(/-?\d*\.\d+(?:e[-+]?\d+)?|-?\d+e[-+]?\d+/gi, (tok) => {
    const n = Number(tok);
    if (!Number.isFinite(n)) return tok;
    return String(Number(n.toFixed(precision))).replace(/^(-?)0\./, "$1.");
  });
}

export function optimizeSvg(raw: string, opts: SvgOptimizeOptions): string {
  const doc = parseSvgDoc(raw);
  const root = doc.documentElement;

  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_COMMENT);
  const comments: Node[] = [];
  while (walker.nextNode()) comments.push(walker.currentNode);
  if (opts.removeComments) {
    comments.forEach((n) => n.parentNode?.removeChild(n));
  }

  const removeSel = (sel: string) => root.querySelectorAll(sel).forEach((el) => el.remove());
  if (opts.removeMetadata) removeSel("metadata");
  if (opts.removeTitleDesc) removeSel("title, desc");

  for (const el of [root, ...Array.from(root.querySelectorAll("*"))]) {
    if (opts.removeEditorData) {
      if (el.namespaceURI && el !== root && EDITOR_RE.test(el.namespaceURI)) {
        el.remove();
        continue;
      }
      for (const attr of Array.from(el.attributes)) {
        if (
          (attr.prefix && EDITOR_RE.test(attr.prefix)) ||
          (attr.name.startsWith("xmlns:") && EDITOR_RE.test(attr.name + attr.value)) ||
          attr.name.startsWith("data-figma")
        ) {
          el.removeAttribute(attr.name);
        }
      }
      el.removeAttribute("xml:space");
      if (el === root) el.removeAttribute("version");
    }

    if (opts.precision !== null) {
      for (const attr of Array.from(el.attributes)) {
        if (NUMERIC_ATTRS.has(attr.name)) {
          el.setAttribute(attr.name, roundNumbers(attr.value, opts.precision));
        }
      }
    }
  }

  if (opts.removeEmptyGroups) {
    let changed = true;
    while (changed) {
      changed = false;
      root.querySelectorAll("g, defs").forEach((el) => {
        if (!el.children.length && !el.textContent?.trim() && !el.getAttribute("id")) {
          el.remove();
          changed = true;
        }
      });
    }
  }

  if (opts.removeDimensions && root.getAttribute("viewBox")) {
    root.removeAttribute("width");
    root.removeAttribute("height");
  }

  let out = new XMLSerializer().serializeToString(doc);
  if (opts.collapseWhitespace) {
    out = out.replace(/>\s+</g, "><").replace(/\s{2,}/g, " ").trim();
  }
  return out;
}

export async function rasterizeSvg(
  raw: string,
  width: number,
  height: number,
  type = "image/png",
  bg?: string
): Promise<Blob> {
  const prepared = (() => {
    const doc = parseSvgDoc(raw);
    const root = doc.documentElement;
    if (!root.getAttribute("viewBox")) {
      const w = parsePx(root.getAttribute("width"));
      const h = parsePx(root.getAttribute("height"));
      if (w && h) root.setAttribute("viewBox", `0 0 ${w} ${h}`);
    }
    root.setAttribute("width", String(width));
    root.setAttribute("height", String(height));
    if (!root.getAttribute("xmlns")) root.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    return new XMLSerializer().serializeToString(doc);
  })();

  const url = URL.createObjectURL(new Blob([prepared], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d")!;
    if (bg) {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.drawImage(img, 0, 0, width, height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode"))), type, 0.92)
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
