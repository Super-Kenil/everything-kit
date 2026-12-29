import { strFromU8, unzipSync } from "fflate";
import { plainSignals } from "../ats/types";
import { ExtractError, type Extraction } from "./types";

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  bull: "•",
  copy: "©",
  reg: "®",
  trade: "™",
};

/** Decodes the XML/HTML entities that commonly occur in resume documents. */
export function decodeEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);/gi, (whole, body: string) => {
    if (body[0] === "#") {
      const code = body[1].toLowerCase() === "x" ? Number.parseInt(body.slice(2), 16) : Number.parseInt(body.slice(1), 10);
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return whole;
      try {
        return String.fromCodePoint(code);
      } catch {
        return whole;
      }
    }
    return ENTITIES[body.toLowerCase()] ?? whole;
  });
}

const TOKEN =
  /<!--[\s\S]*?-->|<![^>]*>|<\?[^>]*?>|<\/([A-Za-z][\w:.-]*)\s*>|<([A-Za-z][\w:.-]*)((?:"[^"]*"|'[^']*'|[^"'>])*)>|([^<]+)/g;

const BLOCK_TAGS = new Set([
  "p", "div", "h1", "h2", "h3", "h4", "h5", "h6",
  "ul", "ol", "li", "tr", "table", "section", "article", "header", "footer", "blockquote", "pre",
  "text:p", "text:h", "text:list", "text:list-item", "text:list-header", "table:table", "table:table-row", "table:table-header-rows",
]);
const PARAGRAPH_TAGS = new Set(["p", "div", "text:p", "text:h"]);
const LIST_ITEM_TAGS = new Set(["li", "text:list-item", "text:list-header"]);
const CELL_TAGS = new Set(["td", "th", "table:table-cell", "table:covered-table-cell"]);
const SKIP_TAGS = new Set(["script", "style", "head", "title", "svg", "noscript"]);
const BREAK_TAGS = new Set(["br", "text:line-break"]);

function isSelfClosing(attrs: string): boolean {
  return /\/\s*$/.test(attrs);
}

/**
 * Walks HTML/XML markup and returns one line per block, adding bullets to list
 * items. Works on a string so DOCX/ODT/HTML extraction runs without a DOM.
 */
export function markupToText(markup: string): string {
  const lines: string[] = [];
  let current = "";
  let inListItem = 0;
  let skipTag: string | null = null;
  let skipDepth = 0;

  const flush = () => {
    if (current.trim()) lines.push(current.replace(/[ \t]+/g, " ").trim());
    current = "";
  };

  TOKEN.lastIndex = 0;
  for (const match of markup.matchAll(TOKEN)) {
    if (match[4] !== undefined) {
      if (!skipTag) current += decodeEntities(match[4]);
      continue;
    }
    if (match[1]) {
      const tag = match[1].toLowerCase();
      if (skipTag) {
        if (tag === skipTag) {
          skipDepth--;
          if (skipDepth === 0) skipTag = null;
        }
        continue;
      }
      if (LIST_ITEM_TAGS.has(tag)) {
        inListItem = Math.max(0, inListItem - 1);
        flush();
      } else if (PARAGRAPH_TAGS.has(tag) && inListItem > 0) {
        // A paragraph inside a list item stays on that item's line.
      } else if (BLOCK_TAGS.has(tag)) {
        flush();
      } else if (CELL_TAGS.has(tag)) {
        current += "   ";
      }
      continue;
    }

    const tag = match[2].toLowerCase();
    const attrs = match[3] ?? "";
    const self = isSelfClosing(attrs);

    if (skipTag) {
      if (tag === skipTag && !self) skipDepth++;
      continue;
    }
    if (SKIP_TAGS.has(tag)) {
      if (!self) {
        skipTag = tag;
        skipDepth = 1;
      }
      continue;
    }
    if (tag === "text:tab") {
      current += " ";
      continue;
    }
    if (tag === "text:s") {
      const count = Number(/text:c\s*=\s*["']?(\d+)/i.exec(attrs)?.[1] ?? 1);
      current += " ".repeat(Math.min(Math.max(count, 1), 20));
      continue;
    }
    if (BREAK_TAGS.has(tag)) {
      flush();
      continue;
    }
    if (LIST_ITEM_TAGS.has(tag)) {
      flush();
      if (!self) {
        inListItem++;
        current = "• ";
      }
      continue;
    }
    if (PARAGRAPH_TAGS.has(tag) && inListItem > 0) continue;
    if (BLOCK_TAGS.has(tag)) {
      flush();
      continue;
    }
    if (CELL_TAGS.has(tag)) {
      if (self) current += "   ";
      continue;
    }
  }
  flush();
  return lines.join("\n");
}

/** Extracts readable text from WordprocessingML, preserving list bullets. */
export function wordXmlToText(xml: string): string {
  const lines: string[] = [];
  let current = "";
  let textDepth = 0;
  const paragraphs: boolean[] = [];

  const flush = () => {
    if (current.trim()) lines.push(current.replace(/[ \t]+/g, " ").trim());
    current = "";
  };

  TOKEN.lastIndex = 0;
  for (const match of xml.matchAll(TOKEN)) {
    if (match[4] !== undefined) {
      if (textDepth > 0) current += decodeEntities(match[4]);
      continue;
    }
    if (match[1]) {
      const tag = match[1].toLowerCase();
      if (tag === "w:t" || tag === "w:deltext") textDepth = Math.max(0, textDepth - 1);
      else if (tag === "w:p") {
        paragraphs.pop();
        flush();
      } else if (tag === "w:tc") {
        current += "   ";
      } else if (tag === "w:tr") {
        flush();
      }
      continue;
    }

    const tag = match[2].toLowerCase();
    const attrs = match[3] ?? "";
    const self = isSelfClosing(attrs);

    if (tag === "w:t" || tag === "w:deltext") {
      if (!self) textDepth++;
      continue;
    }
    if (tag === "w:p") {
      flush();
      if (!self) {
        const rest = xml.slice((match.index ?? 0) + match[0].length);
        const end = rest.indexOf("</w:p>");
        const inner = end === -1 ? rest : rest.slice(0, end);
        const isList =
          /<w:numPr\b/i.test(inner) ||
          /<w:pStyle\b[^>]*w:val\s*=\s*["'][^"']*list[^"']*["']/i.test(inner);
        paragraphs.push(isList);
        if (isList) current = "• ";
      }
      continue;
    }
    if (tag === "w:tab") {
      current += " ";
      continue;
    }
    if (tag === "w:br" || tag === "w:cr") {
      flush();
      continue;
    }
    if (tag === "w:sym") {
      const char = /w:char\s*=\s*["']([^"']+)["']/i.exec(attrs)?.[1];
      if (char && /f0b7|f0a7/i.test(char)) current += "•";
      else if (char) {
        const code = Number.parseInt(char, 16);
        if (Number.isFinite(code)) {
          try {
            current += String.fromCodePoint(code);
          } catch {}
        }
      }
      continue;
    }
    if (tag === "w:tr") {
      flush();
      continue;
    }
  }
  flush();
  return lines.join("\n");
}

function unzipText(data: ArrayBuffer, wanted: RegExp): Record<string, string> {
  try {
    const files = unzipSync(new Uint8Array(data), {
      filter: (file) => wanted.test(file.name) && file.originalSize < 8_000_000,
    });
    return Object.fromEntries(Object.entries(files).map(([name, bytes]) => [name, strFromU8(bytes)]));
  } catch {
    throw new ExtractError("This file looks damaged. Save a fresh copy from your editor and try again.");
  }
}

export async function extractDocx(data: ArrayBuffer): Promise<Extraction> {
  const parts = unzipText(data, /^word\/(document|header\d*|footer\d*)\.xml$/);
  const body = parts["word/document.xml"];
  if (!body) throw new ExtractError("This is not a Word document. Upload a .docx, .pdf or .txt file.");

  const outsideBody = Object.entries(parts)
    .filter(([name]) => /header|footer/.test(name))
    .map(([, xml]) => wordXmlToText(xml).trim())
    .filter((text) => text.replace(/\bpage\b|\bof\b|\d|\W/gi, "").length > 3);

  const hiddenRegions = [
    ...(outsideBody.length ? ["page header or footer"] : []),
    ...(body.includes("<w:txbxContent") ? ["text box"] : []),
  ];

  const bodyText = wordXmlToText(body);
  return {
    // Header text is read first so contact details still reach the checks.
    text: [...new Set(outsideBody), bodyText].filter(Boolean).join("\n").trim(),
    signals: {
      ...plainSignals("docx"),
      tableCount: (body.match(/<w:tbl\b/g) ?? []).length,
      imageCount: (body.match(/<a:blip\b|<v:imagedata\b/g) ?? []).length,
      multiColumn: /<w:cols\b[^>]*\bw:num\s*=\s*["'](?:[2-9]|\d{2,})["']/.test(body),
      hiddenRegions,
    },
  };
}

export function extractOdt(data: ArrayBuffer): Extraction {
  const content = unzipText(data, /^content\.xml$/)["content.xml"];
  if (!content) throw new ExtractError("This OpenDocument file has no text. Export it as PDF or DOCX and try again.");
  return {
    text: markupToText(content),
    signals: {
      ...plainSignals("odt"),
      tableCount: (content.match(/<table:table(?=[\s>])/g) ?? []).length,
      imageCount: (content.match(/<draw:image\b/g) ?? []).length,
    },
  };
}
