import { base64ToBytes, bytesToBase64 } from "../utilities/base64";
import { base32Decode, base32Encode } from "../utilities/totp";

export type CodecId =
  | "base64"
  | "base64url"
  | "url"
  | "html"
  | "hex"
  | "binary"
  | "octal"
  | "ascii-dec"
  | "unicode-escape"
  | "base32"
  | "rot13"
  | "morse";

export const CODECS: { id: CodecId; label: string }[] = [
  { id: "base64", label: "Base64" },
  { id: "base64url", label: "Base64URL" },
  { id: "url", label: "URL (%)" },
  { id: "html", label: "HTML Entities" },
  { id: "hex", label: "Hex (UTF-8)" },
  { id: "binary", label: "Binary (8-bit)" },
  { id: "octal", label: "Octal" },
  { id: "ascii-dec", label: "ASCII Decimal" },
  { id: "unicode-escape", label: "Unicode \\u" },
  { id: "base32", label: "Base32" },
  { id: "rot13", label: "ROT13" },
  { id: "morse", label: "Morse Code" },
];

export const CODEC_PRESET_MAP: Record<string, { codec: CodecId; direction: "encode" | "decode" }> = {
  "encoding-converter": { codec: "base64", direction: "encode" },
  base64: { codec: "base64", direction: "encode" },
  "base64-encode": { codec: "base64", direction: "encode" },
  "base64-decode": { codec: "base64", direction: "decode" },
  "url-encoder": { codec: "url", direction: "encode" },
  "url-decoder": { codec: "url", direction: "decode" },
  "html-entities": { codec: "html", direction: "encode" },
  "html-decode": { codec: "html", direction: "decode" },
  "hex-encoder": { codec: "hex", direction: "encode" },
  "hex-decoder": { codec: "hex", direction: "decode" },
  "binary-converter": { codec: "binary", direction: "encode" },
  "ascii-converter": { codec: "ascii-dec", direction: "encode" },
  "octal-converter": { codec: "octal", direction: "encode" },
  "unicode-converter": { codec: "unicode-escape", direction: "encode" },
  "code-point-converter": { codec: "unicode-escape", direction: "encode" },
  "base32-encoder": { codec: "base32", direction: "encode" },
  rot13: { codec: "rot13", direction: "encode" },
  "morse-code": { codec: "morse", direction: "encode" },
  "unicode-inspector": { codec: "unicode-escape", direction: "encode" },
};

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const MORSE: Record<string, string> = {
  A: ".-", B: "-...", C: "-.-.", D: "-..", E: ".", F: "..-.", G: "--.", H: "....", I: "..", J: ".---", K: "-.-", L: ".-..", M: "--",
  N: "-.", O: "---", P: ".--.", Q: "--.-", R: ".-.", S: "...", T: "-", U: "..-", V: "...-", W: ".--", X: "-..-", Y: "-.--", Z: "--..",
  "0": "-----", "1": ".----", "2": "..---", "3": "...--", "4": "....-", "5": ".....", "6": "-....", "7": "--...", "8": "---..", "9": "----.",
  ".": ".-.-.-", ",": "--..--", "?": "..--..", "!": "-.-.--", "/": "-..-.", "@": ".--.-.", "-": "-....-",
};
const MORSE_REV = Object.fromEntries(Object.entries(MORSE).map(([k, v]) => [v, k]));

const HTML_ENT: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
const HTML_DEC: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&#x27;": "'",
  "&apos;": "'",
  "&nbsp;": "\u00a0",
};

export function encodeCodec(input: string, codec: CodecId): string {
  switch (codec) {
    case "base64":
      return bytesToBase64(encoder.encode(input));
    case "base64url":
      return bytesToBase64(encoder.encode(input)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    case "url":
      return encodeURIComponent(input);
    case "html":
      return input.replace(/[&<>"']/g, (c) => HTML_ENT[c] ?? c);
    case "hex":
      return [...encoder.encode(input)].map((b) => b.toString(16).padStart(2, "0")).join(" ");
    case "binary":
      return [...encoder.encode(input)].map((b) => b.toString(2).padStart(8, "0")).join(" ");
    case "octal":
      return [...encoder.encode(input)].map((b) => b.toString(8).padStart(3, "0")).join(" ");
    case "ascii-dec":
      return [...encoder.encode(input)].map((b) => String(b)).join(" ");
    case "unicode-escape":
      return [...input]
        .map((ch) => {
          const cp = ch.codePointAt(0)!;
          return cp > 0xffff ? `\\u{${cp.toString(16).toUpperCase()}}` : `\\u${cp.toString(16).toUpperCase().padStart(4, "0")}`;
        })
        .join("");
    case "base32":
      return base32Encode(encoder.encode(input));
    case "rot13":
      return input.replace(/[A-Za-z]/g, (c) => {
        const base = c <= "Z" ? 65 : 97;
        return String.fromCharCode(((c.charCodeAt(0) - base + 13) % 26) + base);
      });
    case "morse":
      return input
        .toUpperCase()
        .split(/\r?\n/)
        .map((line) =>
          [...line]
            .map((ch) => (ch === " " ? "/" : MORSE[ch] ?? ""))
            .filter(Boolean)
            .join(" "),
        )
        .join("\n");
  }
}

export function decodeCodec(input: string, codec: CodecId): string {
  switch (codec) {
    case "base64":
      return decoder.decode(base64ToBytes(input));
    case "base64url": {
      const std = input.trim().replace(/-/g, "+").replace(/_/g, "/");
      const pad = std.length % 4 ? "=".repeat(4 - (std.length % 4)) : "";
      return decoder.decode(base64ToBytes(std + pad));
    }
    case "url":
      return decodeURIComponent(input.trim());
    case "html":
      return input
        .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
        .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
        .replace(/&(amp|lt|gt|quot|#39|#x27|apos|nbsp);/gi, (m) => HTML_DEC[m.toLowerCase()] ?? m);
    case "hex": {
      const clean = input.replace(/[^0-9a-f]/gi, "");
      if (clean.length % 2 !== 0) throw new Error("Hex length must be even");
      const bytes = new Uint8Array(clean.length / 2);
      for (let i = 0; i < clean.length; i += 2) bytes[i / 2] = parseInt(clean.slice(i, i + 2), 16);
      return decoder.decode(bytes);
    }
    case "binary": {
      const parts = input.trim().split(/[\s,]+/).filter(Boolean);
      const bytes = new Uint8Array(
        parts.map((p) => {
          if (!/^[01]{1,8}$/.test(p)) throw new Error(`Invalid binary byte: ${p}`);
          return parseInt(p, 2);
        }),
      );
      return decoder.decode(bytes);
    }
    case "octal": {
      const parts = input.trim().split(/[\s,]+/).filter(Boolean);
      const bytes = new Uint8Array(
        parts.map((p) => {
          if (!/^[0-7]{1,3}$/.test(p)) throw new Error(`Invalid octal byte: ${p}`);
          return parseInt(p, 8);
        }),
      );
      return decoder.decode(bytes);
    }
    case "ascii-dec": {
      const parts = input.trim().split(/[\s,]+/).filter(Boolean);
      const bytes = new Uint8Array(
        parts.map((p) => {
          const n = Number(p);
          if (!Number.isInteger(n) || n < 0 || n > 255) throw new Error(`Invalid byte: ${p}`);
          return n;
        }),
      );
      return decoder.decode(bytes);
    }
    case "unicode-escape":
      return input
        .replace(/\\u\{([0-9a-fA-F]+)\}/g, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
        .replace(/\\u([0-9a-fA-F]{4})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
    case "base32":
      return decoder.decode(base32Decode(input));
    case "rot13":
      return encodeCodec(input, "rot13");
    case "morse":
      return input
        .split(/\r?\n/)
        .map((line) =>
          line
            .trim()
            .split(/\s+/)
            .map((tok) => (tok === "/" ? " " : MORSE_REV[tok] ?? ""))
            .join(""),
        )
        .join("\n");
  }
}

export type InspectedChar = {
  char: string;
  codePoint: string;
  decimal: number;
  utf8Hex: string;
  utf16: string;
  category: string;
};

export function inspectUnicodeChars(text: string): InspectedChar[] {
  return [...text].slice(0, 200).map((char) => {
    const cp = char.codePointAt(0)!;
    const utf8 = [...encoder.encode(char)].map((b) => b.toString(16).toUpperCase().padStart(2, "0")).join(" ");
    const utf16 = Array.from({ length: char.length }, (_, i) => char.charCodeAt(i).toString(16).toUpperCase().padStart(4, "0")).join(" ");
    const category =
      cp === 10
        ? "Newline"
        : cp === 9
          ? "Tab"
          : cp === 32
            ? "Space"
            : cp < 32 || (cp >= 0x200b && cp <= 0x200f) || cp === 0xfeff
              ? "Invisible / Control"
              : cp >= 128
                ? "Non-ASCII"
                : "ASCII";
    return {
      char: cp < 32 ? "·" : char,
      codePoint: `U+${cp.toString(16).toUpperCase().padStart(4, "0")}`,
      decimal: cp,
      utf8Hex: utf8,
      utf16,
      category,
    };
  });
}
