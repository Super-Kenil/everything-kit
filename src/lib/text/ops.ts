const STOP_WORDS = new Set(["a", "an", "and", "the", "of", "in", "on", "at", "to", "for", "or", "by", "with", "is", "are"]);

const TRANSLIT: Record<string, string> = {
  ß: "ss",
  æ: "ae",
  Æ: "AE",
  ø: "o",
  Ø: "O",
  œ: "oe",
  Œ: "OE",
  đ: "d",
  Đ: "D",
  ł: "l",
  Ł: "L",
  þ: "th",
  "&": " and ",
};

export type InvisibleCharInfo = {
  code: number;
  name: string;
  symbol: string;
  suspicious: boolean;
};

const INVISIBLE_MAP: Record<number, { name: string; symbol: string; suspicious: boolean }> = {
  9: { name: "Tab", symbol: "→", suspicious: false },
  13: { name: "Carriage return", symbol: "␍", suspicious: false },
  32: { name: "Space", symbol: "·", suspicious: false },
  160: { name: "No-break space", symbol: "⍽", suspicious: true },
  173: { name: "Soft hyphen", symbol: "⟦SHY⟧", suspicious: true },
  8194: { name: "En space", symbol: "⎵", suspicious: true },
  8195: { name: "Em space", symbol: "⎵", suspicious: true },
  8201: { name: "Thin space", symbol: "⎵", suspicious: true },
  8202: { name: "Hair space", symbol: "⎵", suspicious: true },
  8203: { name: "Zero-width space", symbol: "⟦ZW⟧", suspicious: true },
  8204: { name: "Zero-width non-joiner", symbol: "⟦ZWNJ⟧", suspicious: true },
  8205: { name: "Zero-width joiner", symbol: "⟦ZWJ⟧", suspicious: true },
  8206: { name: "Left-to-right mark", symbol: "⟦LRM⟧", suspicious: true },
  8207: { name: "Right-to-left mark", symbol: "⟦RLM⟧", suspicious: true },
  8234: { name: "LTR embedding", symbol: "⟦LRE⟧", suspicious: true },
  8235: { name: "RTL embedding", symbol: "⟦RLE⟧", suspicious: true },
  8236: { name: "Pop directional formatting", symbol: "⟦PDF⟧", suspicious: true },
  8237: { name: "LTR override", symbol: "⟦LRO⟧", suspicious: true },
  8238: { name: "RTL override", symbol: "⟦RLO⟧", suspicious: true },
  8288: { name: "Word joiner", symbol: "⟦WJ⟧", suspicious: true },
  8294: { name: "LTR isolate", symbol: "⟦LRI⟧", suspicious: true },
  8295: { name: "RTL isolate", symbol: "⟦RLI⟧", suspicious: true },
  8297: { name: "Pop directional isolate", symbol: "⟦PDI⟧", suspicious: true },
  12288: { name: "Ideographic space", symbol: "⎵", suspicious: true },
  65279: { name: "Byte order mark / ZWNBSP", symbol: "⟦BOM⟧", suspicious: true },
};

export function invisibleInfo(code: number | undefined): InvisibleCharInfo | null {
  if (code === undefined) return null;
  const entry = INVISIBLE_MAP[code];
  return entry ? { code, ...entry } : null;
}

export function countInvisibles(text: string): { char: InvisibleCharInfo; count: number }[] {
  const counts = new Map<number, number>();
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (INVISIBLE_MAP[cp]) counts.set(cp, (counts.get(cp) ?? 0) + 1);
  }
  return [...counts]
    .map(([code, count]) => ({ char: invisibleInfo(code)!, count }))
    .sort((a, b) => Number(b.char.suspicious) - Number(a.char.suspicious) || b.count - a.count);
}

export function cleanInvisibles(text: string): string {
  let out = "";
  for (const ch of text) {
    const info = INVISIBLE_MAP[ch.codePointAt(0)!];
    if (info?.suspicious) {
      if (/space/i.test(info.name) && !/zero/i.test(info.name)) out += " ";
    } else {
      out += ch;
    }
  }
  return out;
}

export function trailingWhitespaceLines(text: string): number {
  return text.split("\n").filter((l) => /[ \t]+\r?$/.test(l)).length;
}

export function addLineNumbers(
  text: string,
  opts: { start: number; separator: string; pad: boolean; skipEmpty: boolean },
): string {
  const lines = text.split("\n");
  const count = opts.skipEmpty ? lines.filter((l) => l.trim()).length : lines.length;
  const width = String(opts.start + count - 1).length;
  let num = opts.start;
  return lines
    .map((line) => {
      if (opts.skipEmpty && !line.trim()) return line;
      const prefix = opts.pad ? String(num).padStart(width, " ") : String(num);
      num++;
      return `${prefix}${opts.separator}${line}`;
    })
    .join("\n");
}

export function removeLineNumbers(text: string): string {
  return text
    .split("\n")
    .map((l) => l.replace(/^\s*\d+(?:[.):\]|]|\s-)?\s?/, ""))
    .join("\n");
}

export function findReplace(
  text: string,
  query: string,
  replacement: string,
  opts: { regex: boolean; caseSensitive: boolean; wholeWord: boolean },
): { text: string; count: number } {
  if (!query) return { text, count: 0 };
  let pattern = opts.regex ? query : query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (opts.wholeWord) pattern = `\\b(?:${pattern})\\b`;
  const re = new RegExp(pattern, opts.caseSensitive ? "gu" : "giu");
  let count = 0;
  const out = text.replace(re, (...args) => {
    count++;
    if (!opts.regex) return replacement;
    const groups = typeof args[args.length - 1] === "object" ? (args[args.length - 1] as Record<string, string>) : undefined;
    return replacement.replace(/\$(\$|&|\d{1,2}|<([^>]+)>)/g, (tok, kind: string, groupName?: string) => {
      if (kind === "$") return "$";
      if (kind === "&") return args[0] as string;
      if (groupName) return groups?.[groupName] ?? "";
      const val = args[Number(kind)];
      return typeof val === "string" ? val : tok;
    });
  });
  return { text: out, count };
}

export function slugify(
  text: string,
  opts: { separator: string; lowercase: boolean; maxLength: number; stopWords: boolean },
): string {
  let s = text.replace(/[ßæÆøØœŒđĐłŁþ&]/g, (c) => TRANSLIT[c] ?? c);
  s = s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  if (opts.lowercase) s = s.toLowerCase();
  let words = s.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (opts.stopWords && words.length > 2) {
    const filtered = words.filter((w) => !STOP_WORDS.has(w.toLowerCase()));
    if (filtered.length) words = filtered;
  }
  let out = words.join(opts.separator);
  if (opts.maxLength > 0 && out.length > opts.maxLength) {
    out = out.slice(0, opts.maxLength);
    const idx = out.lastIndexOf(opts.separator);
    if (idx > 0.6 * opts.maxLength) out = out.slice(0, idx);
  }
  return out;
}
