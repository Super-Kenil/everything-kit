export type TextCaseId =
  | "lower"
  | "upper"
  | "title"
  | "sentence"
  | "camel"
  | "pascal"
  | "snake"
  | "kebab"
  | "constant"
  | "dot"
  | "path"
  | "header"
  | "alternating"
  | "inverse";

export const TEXT_CASES: { id: TextCaseId; label: string }[] = [
  { id: "camel", label: "camelCase" },
  { id: "pascal", label: "PascalCase" },
  { id: "snake", label: "snake_case" },
  { id: "kebab", label: "kebab-case" },
  { id: "constant", label: "CONSTANT_CASE" },
  { id: "title", label: "Title Case" },
  { id: "sentence", label: "Sentence case" },
  { id: "lower", label: "lowercase" },
  { id: "upper", label: "UPPERCASE" },
  { id: "dot", label: "dot.case" },
  { id: "path", label: "path/case" },
  { id: "header", label: "Train-Case" },
  { id: "alternating", label: "aLtErNaTiNg" },
  { id: "inverse", label: "iNVERSE cASE" },
];

export const CASE_PRESET_MAP: Record<string, TextCaseId> = {
  "case-converter": "camel",
  "camel-case": "camel",
  "pascal-case": "pascal",
  "snake-case": "snake",
  "kebab-case": "kebab",
  "constant-case": "constant",
  "dot-case": "dot",
  "path-case": "path",
  lowercase: "lower",
  uppercase: "upper",
  "title-case": "title",
  "sentence-case": "sentence",
  "uppercase-converter": "upper",
  "lowercase-converter": "lower",
  "title-case-converter": "title",
  "sentence-case-converter": "sentence",
  "camel-case-converter": "camel",
  "pascal-case-converter": "pascal",
  "snake-case-converter": "snake",
  "kebab-case-converter": "kebab",
  "constant-case-converter": "constant",
  "alternating-case-converter": "alternating",
  "inverse-case-converter": "inverse",
};

const SMALL_WORDS = new Set(["a", "an", "and", "as", "at", "but", "by", "for", "if", "in", "nor", "of", "on", "or", "per", "so", "the", "to", "up", "via", "yet"]);

function splitIdentifierWords(input: string): string[] {
  return input
    .replace(/([\p{Ll}\p{N}])([\p{Lu}])/gu, "$1 $2")
    .replace(/([\p{Lu}]+)([\p{Lu}][\p{Ll}])/gu, "$1 $2")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

const capWord = (w: string): string => (w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : "");

export function convertCaseLine(line: string, kind: TextCaseId): string {
  if (!line) return "";
  switch (kind) {
    case "lower":
      return line.toLowerCase();
    case "upper":
      return line.toUpperCase();
    case "sentence": {
      const lowered = line.toLowerCase();
      return lowered.replace(/(^\s*|[.!?]\s+)(\p{L})/gu, (_, lead: string, ch: string) => lead + ch.toUpperCase());
    }
    case "title": {
      const tokens = line.split(/(\s+)/);
      const wordIndices = tokens.map((t, i) => (!/^\s+$/.test(t) && t ? i : -1)).filter((i) => i >= 0);
      const lastWord = wordIndices[wordIndices.length - 1] ?? -1;
      return tokens
        .map((tok, i) => {
          if (!tok || /^\s+$/.test(tok)) return tok;
          const lower = tok.toLowerCase();
          if (i !== wordIndices[0] && i !== lastWord && SMALL_WORDS.has(lower)) return lower;
          return lower.replace(/\p{L}/u, (c) => c.toUpperCase());
        })
        .join("");
    }
    case "alternating": {
      let i = 0;
      return [...line].map((ch) => (/\p{L}/u.test(ch) ? (i++ % 2 === 0 ? ch.toLowerCase() : ch.toUpperCase()) : ch)).join("");
    }
    case "inverse":
      return [...line]
        .map((ch) => {
          const lo = ch.toLowerCase();
          const up = ch.toUpperCase();
          return ch === lo ? up : lo;
        })
        .join("");
    default: {
      const words = splitIdentifierWords(line);
      if (!words.length) return "";
      switch (kind) {
        case "camel":
          return words.map((w, i) => (i === 0 ? w.toLowerCase() : capWord(w))).join("");
        case "pascal":
          return words.map(capWord).join("");
        case "snake":
          return words.map((w) => w.toLowerCase()).join("_");
        case "kebab":
          return words.map((w) => w.toLowerCase()).join("-");
        case "constant":
          return words.map((w) => w.toUpperCase()).join("_");
        case "dot":
          return words.map((w) => w.toLowerCase()).join(".");
        case "path":
          return words.map((w) => w.toLowerCase()).join("/");
        case "header":
          return words.map(capWord).join("-");
      }
    }
  }
}

export function convertCaseText(text: string, kind: TextCaseId): string {
  return text
    .split("\n")
    .map((line) => convertCaseLine(line, kind))
    .join("\n");
}

export type FancyStyleId =
  | "bold"
  | "italic"
  | "bold-italic"
  | "script"
  | "bold-script"
  | "fraktur"
  | "bold-fraktur"
  | "double"
  | "sans"
  | "sans-bold"
  | "sans-italic"
  | "mono"
  | "fullwidth"
  | "circled"
  | "squared"
  | "smallcaps"
  | "upside-down"
  | "strikethrough"
  | "underline";

type MathRange = { upper: number; lower: number; digit?: number; exceptions?: Record<string, string> };

const MATH_RANGES: Record<string, MathRange> = {
  bold: { upper: 0x1d400, lower: 0x1d41a, digit: 0x1d7ce },
  italic: { upper: 0x1d434, lower: 0x1d44e, exceptions: { h: "\u210e" } },
  "bold-italic": { upper: 0x1d468, lower: 0x1d482 },
  script: {
    upper: 0x1d49c,
    lower: 0x1d4b6,
    exceptions: { B: "\u212c", E: "\u2130", F: "\u2131", H: "\u210b", I: "\u2110", L: "\u2112", M: "\u2133", R: "\u211b", e: "\u212f", g: "\u210a", o: "\u2134" },
  },
  "bold-script": { upper: 0x1d4d0, lower: 0x1d4ea },
  fraktur: {
    upper: 0x1d504,
    lower: 0x1d51e,
    exceptions: { C: "\u212d", H: "\u210c", I: "\u2111", R: "\u211c", Z: "\u2128" },
  },
  "bold-fraktur": { upper: 0x1d56c, lower: 0x1d586 },
  double: {
    upper: 0x1d538,
    lower: 0x1d552,
    digit: 0x1d7d8,
    exceptions: { C: "\u2102", H: "\u210d", N: "\u2115", P: "\u2119", Q: "\u211a", R: "\u211d", Z: "\u2124" },
  },
  sans: { upper: 0x1d5a0, lower: 0x1d5ba, digit: 0x1d7e2 },
  "sans-bold": { upper: 0x1d5d4, lower: 0x1d5ee, digit: 0x1d7ec },
  "sans-italic": { upper: 0x1d608, lower: 0x1d622 },
  mono: { upper: 0x1d670, lower: 0x1d68a, digit: 0x1d7f6 },
};

const SMALL_CAPS: Record<string, string> = {
  a: "ᴀ", b: "ʙ", c: "ᴄ", d: "ᴅ", e: "ᴇ", f: "ꜰ", g: "ɢ", h: "ʜ", i: "ɪ", j: "ᴊ", k: "ᴋ", l: "ʟ", m: "ᴍ",
  n: "ɴ", o: "ᴏ", p: "ᴘ", q: "ǫ", r: "ʀ", s: "ꜱ", t: "ᴛ", u: "ᴜ", v: "ᴠ", w: "ᴡ", x: "x", y: "ʏ", z: "ᴢ",
};

const UPSIDE_DOWN: Record<string, string> = {
  a: "ɐ", b: "q", c: "ɔ", d: "p", e: "ǝ", f: "ɟ", g: "ƃ", h: "ɥ", i: "ᴉ", j: "ɾ", k: "ʞ", l: "l", m: "ɯ",
  n: "u", o: "o", p: "d", q: "b", r: "ɹ", s: "s", t: "ʇ", u: "n", v: "ʌ", w: "ʍ", x: "x", y: "ʎ", z: "z",
  A: "∀", B: "𐐒", C: "Ɔ", D: "ᗡ", E: "Ǝ", F: "Ⅎ", G: "פ", H: "H", I: "I", J: "ſ", K: "ʞ", L: "˥", M: "W",
  N: "N", O: "O", P: "Ԁ", Q: "Q", R: "ᴚ", S: "S", T: "┴", U: "∩", V: "Λ", W: "M", X: "X", Y: "⅄", Z: "Z",
  "1": "Ɩ", "2": "ᄅ", "3": "Ɛ", "4": "ㄣ", "5": "ϛ", "6": "9", "7": "ㄥ", "8": "8", "9": "6", "0": "0",
  ".": "˙", ",": "'", "?": "¿", "!": "¡", "(": ")", ")": "(", "[": "]", "]": "[", "{": "}", "}": "{", "'": ",", "\"": "„",
};

export const FANCY_STYLES: { id: FancyStyleId; label: string }[] = [
  { id: "bold", label: "𝐁𝐨𝐥𝐝" },
  { id: "italic", label: "𝐼𝑡𝑎𝑙𝑖𝑐" },
  { id: "bold-italic", label: "𝑩𝒐𝒍𝒅 𝑰𝒕𝒂𝒍𝒊𝒄" },
  { id: "script", label: "𝒮𝒸𝓇𝒾𝓅𝓉" },
  { id: "bold-script", label: "𝓑𝓸𝓵𝓭 𝓢𝓬𝓻𝓲𝓹𝓽" },
  { id: "fraktur", label: "𝔉𝔯𝔞𝔨𝔱𝔲𝔯" },
  { id: "bold-fraktur", label: "𝕭𝖔𝖑𝖉 𝕱𝖗𝖆𝖐𝖙𝖚𝖗" },
  { id: "double", label: "𝔻𝕠𝕦𝕓𝕝𝕖" },
  { id: "sans", label: "𝖲𝖺𝗇𝗌" },
  { id: "sans-bold", label: "𝗦𝗮𝗻𝘀 𝗕𝗼𝗹𝗱" },
  { id: "sans-italic", label: "𝘚𝘢𝘯𝘴 𝘐𝘵𝘢𝘭𝘪𝘤" },
  { id: "mono", label: "𝙼𝚘𝚗𝚘" },
  { id: "smallcaps", label: "Sᴍᴀʟʟ Cᴀᴘs" },
  { id: "fullwidth", label: "Ｆｕｌｌｗｉｄｔｈ" },
  { id: "circled", label: "Ⓒⓘⓡⓒⓛⓔⓓ" },
  { id: "squared", label: "🅂🅀🅄🄰🅁🄴🄳" },
  { id: "upside-down", label: "uʍop ǝpᴉsdn" },
  { id: "strikethrough", label: "S̶t̶r̶i̶k̶e̶" },
  { id: "underline", label: "U̲n̲d̲e̲r̲l̲i̲n̲e̲" },
];

export const FANCY_PRESET_MAP: Record<string, FancyStyleId> = {
  "fancy-text-generator": "bold",
  "bold-text-generator": "bold",
  "italic-text-generator": "italic",
  "cursive-text-generator": "bold-script",
  "strikethrough-text": "strikethrough",
  "underline-text-generator": "underline",
  "upside-down-text": "upside-down",
  "small-caps-text": "smallcaps",
  "small-caps-generator": "smallcaps",
  "bubble-text": "circled",
  "glitch-text-generator": "fraktur",
};

export function fancyToPlainText(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function toFancyText(text: string, styleId: FancyStyleId): string {
  if (!text) return "";
  if (styleId === "upside-down") {
    return text
      .split("\n")
      .map((line) => [...line].reverse().map((c) => UPSIDE_DOWN[c] ?? c).join(""))
      .join("\n");
  }
  if (styleId === "strikethrough" || styleId === "underline") {
    const comb = styleId === "strikethrough" ? "\u0336" : "\u0332";
    return [...text].map((ch) => (ch === "\n" ? ch : ch + comb)).join("");
  }
  if (styleId === "smallcaps") {
    return [...text].map((ch) => SMALL_CAPS[ch] ?? ch).join("");
  }
  if (styleId === "fullwidth") {
    return [...text]
      .map((ch) => {
        const c = ch.charCodeAt(0);
        if (ch === " ") return "\u3000";
        return c >= 0x21 && c <= 0x7e ? String.fromCodePoint(c - 0x21 + 0xff01) : ch;
      })
      .join("");
  }
  if (styleId === "circled") {
    return [...text]
      .map((ch) => {
        const c = ch.charCodeAt(0);
        if (c >= 65 && c <= 90) return String.fromCodePoint(0x24b6 + c - 65);
        if (c >= 97 && c <= 122) return String.fromCodePoint(0x24d0 + c - 97);
        if (c >= 49 && c <= 57) return String.fromCodePoint(0x2460 + c - 49);
        if (ch === "0") return "\u24ea";
        return ch;
      })
      .join("");
  }
  if (styleId === "squared") {
    return [...text]
      .map((ch) => {
        const up = ch.toUpperCase().charCodeAt(0);
        return up >= 65 && up <= 90 ? String.fromCodePoint(0x1f130 + up - 65) : ch;
      })
      .join("");
  }

  const range = MATH_RANGES[styleId];
  if (!range) return text;
  return [...text]
    .map((ch) => {
      if (range.exceptions?.[ch]) return range.exceptions[ch];
      const c = ch.charCodeAt(0);
      if (c >= 65 && c <= 90) return String.fromCodePoint(range.upper + (c - 65));
      if (c >= 97 && c <= 122) return String.fromCodePoint(range.lower + (c - 97));
      if (range.digit !== undefined && c >= 48 && c <= 57) return String.fromCodePoint(range.digit + (c - 48));
      return ch;
    })
    .join("");
}
