const SKIPPED_GROUPS = /^\\(?:\*|fonttbl|colortbl|stylesheet|info|pict|header|footer|listtable|listoverridetable|themedata|datastore)/;

/** Converts RTF to text by dropping control words and non-text groups. */
export function rtfToText(rtf: string): string {
  let out = "";
  let depth = 0;
  let skipFrom = Infinity;
  const token = /\\u(-?\d+)\??|\\'([0-9a-fA-F]{2})|\\([a-zA-Z]+)(-?\d+)? ?|\\([^a-zA-Z])|([{}])|[\r\n]+|([^\\{}\r\n]+)/g;

  for (const match of rtf.matchAll(token)) {
    const [whole, unicode, hex, word, , symbol, brace, text] = match;
    if (brace === "{") {
      depth++;
      if (SKIPPED_GROUPS.test(rtf.slice(match.index + 1, match.index + 24))) skipFrom = Math.min(skipFrom, depth);
      continue;
    }
    if (brace === "}") {
      if (depth === skipFrom) skipFrom = Infinity;
      depth--;
      continue;
    }
    if (depth >= skipFrom || /^[\r\n]+$/.test(whole)) continue;
    if (unicode) out += String.fromCharCode((Number(unicode) + 65536) % 65536);
    else if (hex) out += new TextDecoder("windows-1252").decode(new Uint8Array([parseInt(hex, 16)]));
    else if (word) {
      if (word === "par" || word === "line" || word === "row") out += "\n";
      else if (word === "tab" || word === "cell") out += "  ";
      else if (word === "bullet") out += "•";
      else if (word === "emdash" || word === "endash") out += "-";
    } else if (symbol) {
      if (/[\\{}]/.test(symbol)) out += symbol;
      else if (symbol === "~") out += " ";
    } else if (text) out += text;
  }
  return out.replace(/\n{3,}/g, "\n\n").trim();
}

export function markdownToText(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 $2")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^\s*[-*+]\s+/gm, "• ")
    .replace(/(\*\*|__)(.*?)\1/g, "$2")
    .replace(/(?<![\w*])\*(?!\s)([^*\n]+)\*(?!\w)/g, "$1")
    .replace(/^\s*(?:---+|\*\*\*+)\s*$/gm, "")
    .trim();
}
