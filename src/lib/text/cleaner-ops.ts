export type TextCleanOp =
  | "trim-lines"
  | "collapse-spaces"
  | "remove-empty"
  | "collapse-blank"
  | "dedupe-lines"
  | "dedupe-lines-ci"
  | "sort-asc"
  | "sort-desc"
  | "sort-numeric"
  | "sort-length"
  | "reverse-lines"
  | "shuffle-lines"
  | "strip-html"
  | "strip-punctuation"
  | "strip-numbers"
  | "strip-accents"
  | "normalize-quotes"
  | "unwrap-lines";

export type TextExtractOp =
  | "extract-emails"
  | "extract-urls"
  | "extract-numbers"
  | "extract-phones"
  | "extract-hashtags"
  | "extract-mentions"
  | "extract-ips"
  | "extract-dates";

export const CLEAN_OPS: { id: TextCleanOp; label: string }[] = [
  { id: "trim-lines", label: "Trim lines" },
  { id: "collapse-spaces", label: "Collapse spaces" },
  { id: "remove-empty", label: "Remove blank lines" },
  { id: "collapse-blank", label: "Collapse blank lines" },
  { id: "dedupe-lines", label: "Dedupe lines" },
  { id: "dedupe-lines-ci", label: "Dedupe (ignore case)" },
  { id: "sort-asc", label: "Sort A → Z" },
  { id: "sort-desc", label: "Sort Z → A" },
  { id: "sort-numeric", label: "Sort numeric" },
  { id: "sort-length", label: "Sort by length" },
  { id: "reverse-lines", label: "Reverse lines" },
  { id: "shuffle-lines", label: "Shuffle lines" },
  { id: "strip-html", label: "Strip HTML tags" },
  { id: "strip-accents", label: "Remove accents" },
  { id: "strip-numbers", label: "Remove numbers" },
  { id: "strip-punctuation", label: "Remove punctuation" },
  { id: "normalize-quotes", label: "Straighten quotes" },
  { id: "unwrap-lines", label: "Join lines → spaces" },
];

export const EXTRACTORS: { id: TextExtractOp; label: string }[] = [
  { id: "extract-emails", label: "Emails" },
  { id: "extract-urls", label: "URLs" },
  { id: "extract-numbers", label: "Numbers" },
  { id: "extract-phones", label: "Phones" },
  { id: "extract-hashtags", label: "Hashtags" },
  { id: "extract-mentions", label: "Mentions" },
  { id: "extract-ips", label: "IPv4 addresses" },
  { id: "extract-dates", label: "Dates" },
];

export const CLEAN_PRESET_MAP: Record<string, { kind: "clean"; op: TextCleanOp } | { kind: "extract"; op: TextExtractOp }> = {
  "text-cleaner": { kind: "clean", op: "collapse-spaces" },
  "remove-duplicate-lines": { kind: "clean", op: "dedupe-lines" },
  "remove-extra-spaces": { kind: "clean", op: "collapse-spaces" },
  "trim-whitespace": { kind: "clean", op: "trim-lines" },
  "remove-line-breaks": { kind: "clean", op: "unwrap-lines" },
  "remove-empty-lines": { kind: "clean", op: "remove-empty" },
  "sort-lines": { kind: "clean", op: "sort-asc" },
  "reverse-lines": { kind: "clean", op: "reverse-lines" },
  "shuffle-lines": { kind: "clean", op: "shuffle-lines" },
  "strip-html": { kind: "clean", op: "strip-html" },
  "strip-html-tags": { kind: "clean", op: "strip-html" },
  "smart-quotes": { kind: "clean", op: "normalize-quotes" },
  "remove-accents": { kind: "clean", op: "strip-accents" },
  "email-extractor": { kind: "extract", op: "extract-emails" },
  "url-extractor": { kind: "extract", op: "extract-urls" },
  "extract-numbers": { kind: "extract", op: "extract-numbers" },
  "extract-phone-numbers": { kind: "extract", op: "extract-phones" },
  "extract-hashtags": { kind: "extract", op: "extract-hashtags" },
  "extract-mentions": { kind: "extract", op: "extract-mentions" },
  "ip-extractor": { kind: "extract", op: "extract-ips" },
  "duplicate-line-remover": { kind: "clean", op: "dedupe-lines" },
};

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

export function applyCleanOp(text: string, op: TextCleanOp): string {
  const norm = text.replace(/\r\n?/g, "\n");
  const lines = norm.split("\n");
  switch (op) {
    case "trim-lines":
      return lines.map((l) => l.trim()).join("\n");
    case "collapse-spaces":
      return lines.map((l) => l.replace(/[ \t]+/g, " ").trim()).join("\n");
    case "remove-empty":
      return lines.filter((l) => l.trim() !== "").join("\n");
    case "collapse-blank":
      return norm.replace(/\n{3,}/g, "\n\n");
    case "dedupe-lines": {
      const seen = new Set<string>();
      return lines.filter((l) => (seen.has(l) ? false : (seen.add(l), true))).join("\n");
    }
    case "dedupe-lines-ci": {
      const seen = new Set<string>();
      return lines
        .filter((l) => {
          const k = l.toLowerCase();
          return seen.has(k) ? false : (seen.add(k), true);
        })
        .join("\n");
    }
    case "sort-asc":
      return [...lines].sort((a, b) => collator.compare(a, b)).join("\n");
    case "sort-desc":
      return [...lines].sort((a, b) => collator.compare(b, a)).join("\n");
    case "sort-numeric":
      return [...lines]
        .sort((a, b) => {
          const na = parseFloat(a.trim());
          const nb = parseFloat(b.trim());
          if (Number.isNaN(na) && Number.isNaN(nb)) return collator.compare(a, b);
          if (Number.isNaN(na)) return 1;
          if (Number.isNaN(nb)) return -1;
          return na - nb;
        })
        .join("\n");
    case "sort-length":
      return [...lines].sort((a, b) => a.length - b.length || collator.compare(a, b)).join("\n");
    case "reverse-lines":
      return [...lines].reverse().join("\n");
    case "shuffle-lines": {
      const out = [...lines];
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out.join("\n");
    }
    case "strip-html":
      return norm
        .replace(/<script[\s\S]*?<\/script>/gi, "")
        .replace(/<style[\s\S]*?<\/style>/gi, "")
        .replace(/<\/(p|div|li|br|h\d|tr)\b[^>]*>/gi, "\n")
        .replace(/<[^>]+>/g, "")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
    case "strip-accents":
      return norm.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
    case "strip-numbers":
      return norm.replace(/\d+/g, "");
    case "strip-punctuation":
      return norm.replace(/[^\p{L}\p{N}\s]/gu, "");
    case "normalize-quotes":
      return norm
        .replace(/[“”„‟]/g, '"')
        .replace(/[‘’‚‛]/g, "'")
        .replace(/[—–]/g, "-")
        .replace(/…/g, "...");
    case "unwrap-lines":
      return norm.replace(/\s*\n+\s*/g, " ").trim();
  }
}

export function extractTextMatches(text: string, op: TextExtractOp, unique = true): string[] {
  let matches: string[] = [];
  switch (op) {
    case "extract-emails":
      matches = text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) ?? [];
      break;
    case "extract-urls":
      matches = text.match(/https?:\/\/[^\s<>"')\]}]+/gi) ?? [];
      break;
    case "extract-numbers":
      matches = text.match(/[-+]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?/g) ?? [];
      break;
    case "extract-phones":
      matches = text.match(/(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}/g) ?? [];
      break;
    case "extract-hashtags":
      matches = text.match(/#[\p{L}\p{N}_]+/gu) ?? [];
      break;
    case "extract-mentions":
      matches = text.match(/@[A-Za-z0-9_.-]+/g) ?? [];
      break;
    case "extract-ips":
      matches =
        (text.match(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g) ?? []).filter((ip) =>
          ip.split(".").every((o) => Number(o) >= 0 && Number(o) <= 255),
        );
      break;
    case "extract-dates":
      matches = text.match(/\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})\b/g) ?? [];
      break;
  }
  return unique ? [...new Set(matches)] : matches;
}

const NATO: Record<string, string> = {
  A: "Alfa", B: "Bravo", C: "Charlie", D: "Delta", E: "Echo", F: "Foxtrot", G: "Golf", H: "Hotel", I: "India",
  J: "Juliett", K: "Kilo", L: "Lima", M: "Mike", N: "November", O: "Oscar", P: "Papa", Q: "Quebec", R: "Romeo",
  S: "Sierra", T: "Tango", U: "Uniform", V: "Victor", W: "Whiskey", X: "X-ray", Y: "Yankee", Z: "Zulu",
  "0": "Zero", "1": "One", "2": "Two", "3": "Three", "4": "Four", "5": "Five", "6": "Six", "7": "Seven", "8": "Eight", "9": "Nine",
};

const REVERSE_NATO = Object.fromEntries(Object.entries(NATO).map(([k, v]) => [v.toLowerCase(), k]));

export function textToNato(text: string): string {
  return [...text.toUpperCase()]
    .map((ch) => (ch === " " ? "/" : ch === "\n" ? "\n" : NATO[ch] ?? ch))
    .join(" ")
    .replace(/ \n /g, "\n");
}

export function natoToText(input: string): string {
  return input
    .trim()
    .split(/\s+/)
    .map((tok) => (tok === "/" ? " " : REVERSE_NATO[tok.toLowerCase()] ?? tok))
    .join("");
}

export type ObfuscateMode = "rot13" | "rot47" | "reverse" | "zero-width" | "leet";

export function obfuscateText(text: string, mode: ObfuscateMode): string {
  switch (mode) {
    case "rot13":
      return text.replace(/[A-Za-z]/g, (c) => {
        const base = c <= "Z" ? 65 : 97;
        return String.fromCharCode(((c.charCodeAt(0) - base + 13) % 26) + base);
      });
    case "rot47":
      return text.replace(/[!-~]/g, (c) => String.fromCharCode(((c.charCodeAt(0) - 33 + 47) % 94) + 33));
    case "reverse":
      return [...text].reverse().join("");
    case "zero-width":
      return [...text].join("\u200B");
    case "leet": {
      const m: Record<string, string> = { a: "4", e: "3", i: "1", o: "0", s: "5", t: "7", A: "4", E: "3", I: "1", O: "0", S: "5", T: "7" };
      return [...text].map((c) => m[c] ?? c).join("");
    }
  }
}

export function makeNumeronym(input: string): string {
  return input
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (w.length <= 3 ? w : `${w[0]}${w.length - 2}${w[w.length - 1]}`))
    .join("\n");
}

export function convertListFormat(
  input: string,
  inDelim: "newline" | "comma" | "space" | "semicolon",
  outDelim: "newline" | "comma" | "comma-space" | "semicolon" | "pipe" | "bullets" | "numbered",
  prefix = "",
  suffix = "",
): string {
  const splitRe =
    inDelim === "comma" ? /,+|\r?\n+/ : inDelim === "space" ? /\s+/ : inDelim === "semicolon" ? /;+|\r?\n+/ : /\r?\n+/;
  const items = input
    .split(splitRe)
    .map((x) => x.trim())
    .filter(Boolean);
  const wrapped = items.map((item, idx) => {
    const core = `${prefix}${item}${suffix}`;
    if (outDelim === "bullets") return `• ${core}`;
    if (outDelim === "numbered") return `${idx + 1}. ${core}`;
    return core;
  });
  const joiner =
    outDelim === "comma"
      ? ","
      : outDelim === "comma-space"
        ? ", "
        : outDelim === "semicolon"
          ? "; "
          : outDelim === "pipe"
            ? " | "
            : "\n";
  return wrapped.join(joiner);
}

export function redactText(
  input: string,
  opts: { emails?: boolean; urls?: boolean; ips?: boolean; phones?: boolean; cards?: boolean; custom?: string; mask?: string },
): { output: string; count: number } {
  const mask = opts.mask || "[REDACTED]";
  let out = input;
  let count = 0;
  const sub = (re: RegExp) => {
    out = out.replace(re, () => {
      count++;
      return mask;
    });
  };
  if (opts.emails) sub(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g);
  if (opts.urls) sub(/https?:\/\/[^\s<>"')\]}]+/gi);
  if (opts.ips) sub(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g);
  if (opts.phones) sub(/(?:\+\d{1,3}[\s-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}/g);
  if (opts.cards) sub(/\b(?:\d[ -]*?){13,19}\b/g);
  if (opts.custom?.trim()) {
    try {
      sub(new RegExp(opts.custom.trim(), "gi"));
    } catch {
      /* ignore invalid custom regex */
    }
  }
  return { output: out, count };
}

export function findRepeatedWords(input: string): { consecutive: { word: string; line: number }[]; frequent: { word: string; count: number }[] } {
  const consecutive: { word: string; line: number }[] = [];
  const counts = new Map<string, number>();
  const lines = input.split("\n");
  lines.forEach((line, idx) => {
    const words = line.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      counts.set(w, (counts.get(w) ?? 0) + 1);
      if (i > 0 && w === words[i - 1] && w.length > 1) {
        consecutive.push({ word: w, line: idx + 1 });
      }
    }
  });
  const frequent = [...counts.entries()]
    .filter(([, count]) => count > 1)
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word));
  return { consecutive, frequent };
}

export function generateLoremIpsum(count: number, unit: "paragraphs" | "sentences" | "words"): string {
  const bank = [
    "Lorem ipsum dolor sit amet, consectetur adipiscing elit.",
    "Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.",
    "Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris.",
    "Duis aute irure dolor in reprehenderit in voluptate velit esse cillum.",
    "Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia.",
    "Curabitur pretium tincidunt lacus, nulla gravida orci a odio.",
    "Integer in mauris eu nibh euismod gravida, duis ac tellus.",
    "Pellentesque habitant morbi tristique senectus et netus et malesuada.",
    "Vivamus vestibulum ntulla nec ante, praesent placerat risus quis eros.",
    "Fusce pellentesque suscipit nibh, integer vitae libero ac risus.",
  ];
  const n = Math.max(1, Math.min(200, Math.round(count) || 1));
  if (unit === "words") {
    const words = bank.join(" ").toLowerCase().replace(/[.,]/g, "").split(/\s+/);
    return Array.from({ length: n }, (_, i) => words[i % words.length]).join(" ");
  }
  if (unit === "sentences") {
    return Array.from({ length: n }, (_, i) => bank[i % bank.length]).join(" ");
  }
  return Array.from({ length: n }, (_, p) =>
    Array.from({ length: 4 }, (__, s) => bank[(p * 3 + s) % bank.length]).join(" "),
  ).join("\n\n");
}
