"use client";

import { useMemo, useState } from "react";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { MiniTable } from "@/components/tool/kit/display";
import { useTextHandoff } from "@/components/tool/kit/files";
import { Field } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Select } from "@/components/tool/kit/select";
import { TransformLayout } from "@/components/tool/kit/transform";
import { presetString } from "@/lib/design/helpers";

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });

class CodecError extends Error {}

function decodeUtf8(bytes: Uint8Array): string {
  try {
    return decoder.decode(bytes);
  } catch {
    throw new CodecError("The bytes aren't valid UTF-8 text.");
  }
}

const splitTokens = (raw: string, pattern: RegExp) =>
  raw
    .replace(/0x|\\x|%/gi, " ")
    .split(pattern)
    .filter(Boolean);

const MORSE: Record<string, string> = {
  A: ".-", B: "-...", C: "-.-.", D: "-..", E: ".", F: "..-.", G: "--.", H: "....", I: "..", J: ".---",
  K: "-.-", L: ".-..", M: "--", N: "-.", O: "---", P: ".--.", Q: "--.-", R: ".-.", S: "...", T: "-",
  U: "..-", V: "...-", W: ".--", X: "-..-", Y: "-.--", Z: "--..",
  0: "-----", 1: ".----", 2: "..---", 3: "...--", 4: "....-", 5: ".....", 6: "-....", 7: "--...", 8: "---..", 9: "----.",
  ".": ".-.-.-", ",": "--..--", "?": "..--..", "'": ".----.", "!": "-.-.--", "/": "-..-.", "(": "-.--.", ")": "-.--.-",
  "&": ".-...", ":": "---...", ";": "-.-.-.", "=": "-...-", "+": ".-.-.", "-": "-....-", _: "..--.-", '"': ".-..-.",
  $: "...-..-", "@": ".--.-.",
};
const MORSE_REV = Object.fromEntries(Object.entries(MORSE).map(([k, v]) => [v, k]));

interface EncodeOpts {
  separator: string;
  uppercase: boolean;
}

const CODECS: Record<
  string,
  { id: string; label: string; encode: (s: string, opts: EncodeOpts) => string; decode: (s: string) => string }
> = {
  hex: {
    id: "hex",
    label: "Hex",
    encode: (s, opts) => {
      const hex = Array.from(encoder.encode(s), (b) => b.toString(16).padStart(2, "0"));
      return (opts.uppercase ? hex.map((h) => h.toUpperCase()) : hex).join(opts.separator);
    },
    decode: (s) => {
      const clean = s.replace(/0x|\\x|%/gi, "").replace(/[\s,:-]/g, "");
      if (!/^[0-9a-f]*$/i.test(clean) || clean.length % 2) throw new CodecError("Hex must be pairs of 0–9 / A–F digits.");
      return decodeUtf8(Uint8Array.from(clean.match(/../g) ?? [], (pair) => parseInt(pair, 16)));
    },
  },
  binary: {
    id: "binary",
    label: "Binary",
    encode: (s, opts) => Array.from(encoder.encode(s), (b) => b.toString(2).padStart(8, "0")).join(opts.separator || " "),
    decode: (s) => {
      const tokens = s.trim().includes(" ") || s.includes(",") ? splitTokens(s, /[\s,]+/) : (s.replace(/\s/g, "").match(/.{1,8}/g) ?? []);
      if (!tokens.every((t) => /^[01]{1,8}$/.test(t))) throw new CodecError("Binary must be groups of up to eight 0s and 1s.");
      return decodeUtf8(Uint8Array.from(tokens, (t) => parseInt(t, 2)));
    },
  },
  octal: {
    id: "octal",
    label: "Octal",
    encode: (s, opts) => Array.from(encoder.encode(s), (b) => b.toString(8).padStart(3, "0")).join(opts.separator || " "),
    decode: (s) => {
      const tokens = splitTokens(s, /[\s,]+/);
      if (!tokens.every((t) => /^[0-7]{1,3}$/.test(t) && parseInt(t, 8) < 256)) {
        throw new CodecError("Octal must be groups of 0–7 digits (000–377).");
      }
      return decodeUtf8(Uint8Array.from(tokens, (t) => parseInt(t, 8)));
    },
  },
  decimal: {
    id: "decimal",
    label: "Decimal bytes",
    encode: (s, opts) => Array.from(encoder.encode(s)).join(opts.separator || " "),
    decode: (s) => {
      const tokens = splitTokens(s, /[\s,]+/);
      if (!tokens.every((t) => /^\d{1,3}$/.test(t) && Number(t) < 256)) {
        throw new CodecError("Decimal bytes must be numbers from 0 to 255.");
      }
      return decodeUtf8(Uint8Array.from(tokens.map(Number)));
    },
  },
  codepoints: {
    id: "codepoints",
    label: "Unicode code points",
    encode: (s, opts) =>
      Array.from(s, (ch) => `U+${(ch.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, "0")}`).join(opts.separator || " "),
    decode: (s) => {
      const pts = (s.match(/(?:U\+|0x)?[0-9a-f]{1,6}/gi) ?? []).map((t) => parseInt(t.replace(/^(U\+|0x)/i, ""), 16));
      if (!pts.length || pts.some((n) => n > 0x10ffff)) throw new CodecError("Code points look like U+1F600.");
      return String.fromCodePoint(...pts);
    },
  },
  "unicode-escape": {
    id: "unicode-escape",
    label: "Escaped (\\u)",
    encode: (s) =>
      Array.from(s, (ch) => {
        const cp = ch.codePointAt(0) ?? 0;
        if (cp >= 32 && cp < 127) return ch === "\\" ? "\\\\" : ch;
        return cp > 0xffff ? `\\u{${cp.toString(16).toUpperCase()}}` : `\\u${cp.toString(16).toUpperCase().padStart(4, "0")}`;
      }).join(""),
    decode: (s) =>
      s.replace(/\\u\{([0-9a-f]{1,6})\}|\\u([0-9a-f]{4})|\\x([0-9a-f]{2})|\\([nrt\\'"])/gi, (_, uBrace, u4, x2, esc: string) =>
        esc ? ({ n: "\n", r: "\r", t: "\t" }[esc] ?? esc) : String.fromCodePoint(parseInt(uBrace ?? u4 ?? x2, 16)),
      ),
  },
  rot13: {
    id: "rot13",
    label: "ROT13",
    encode: (s) =>
      s.replace(/[a-z]/gi, (ch) => {
        const base = ch <= "Z" ? 65 : 97;
        return String.fromCharCode(((ch.charCodeAt(0) - base + 13) % 26) + base);
      }),
    decode: (s) => CODECS.rot13.encode(s, { separator: "", uppercase: false }),
  },
  base32: {
    id: "base32",
    label: "Base32",
    encode: (s) => {
      const alpha = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
      const bytes = encoder.encode(s);
      let bits = 0;
      let val = 0;
      let out = "";
      for (const b of bytes) {
        val = (val << 8) | b;
        bits += 8;
        while (bits >= 5) {
          out += alpha[(val >>> (bits - 5)) & 31];
          bits -= 5;
        }
      }
      if (bits > 0) out += alpha[(val << (5 - bits)) & 31];
      while (out.length % 8) out += "=";
      return out;
    },
    decode: (s) => {
      const clean = s.toUpperCase().replace(/[\s=]/g, "");
      if (!/^[A-Z2-7]*$/.test(clean)) throw new CodecError("Base32 uses A–Z and 2–7.");
      let bits = 0;
      let val = 0;
      const out: number[] = [];
      for (const ch of clean) {
        val = (val << 5) | "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(ch);
        bits += 5;
        if (bits >= 8) {
          out.push((val >>> (bits - 8)) & 255);
          bits -= 8;
        }
      }
      return decodeUtf8(Uint8Array.from(out));
    },
  },
  morse: {
    id: "morse",
    label: "Morse code",
    encode: (s) =>
      s
        .toUpperCase()
        .split(/\s+/)
        .map((word) => [...word].map((ch) => MORSE[ch] ?? "").filter(Boolean).join(" "))
        .filter(Boolean)
        .join(" / "),
    decode: (s) =>
      s
        .trim()
        .split(/\s*\/\s*|\s{3,}/)
        .map((word) =>
          word
            .split(/\s+/)
            .map((code) => MORSE_REV[code.replace(/[·•]/g, ".").replace(/[–—]/g, "-")] ?? "?")
            .join(""),
        )
        .join(" "),
  },
};

const CODEC_ORDER = ["hex", "binary", "octal", "decimal", "codepoints", "unicode-escape", "base32", "rot13", "morse"] as const;

export default function EncodingConverterTool({
  initial,
  preset,
}: {
  initial?: { files?: File[]; text?: string };
  preset?: Record<string, unknown>;
}) {
  const inspect = presetString(preset, "mode") === "inspect";
  const [codecId, setCodecId] = useState<string>(presetString(preset, "codec", CODEC_ORDER) ?? "hex");
  const [dir, setDir] = useState<"encode" | "decode">(presetString(preset, "dir", ["encode", "decode"] as const) ?? "encode");
  const [separator, setSeparator] = useState(" ");
  const [uppercase, setUppercase] = useState(false);
  const [input, setInput] = useState(() =>
    dir === "decode" ? (codecId === "hex" ? "48 65 6c 6c 6f 20 e2 9c 93" : "") : "Hello ✓ Everything Kit",
  );

  useTextHandoff(initial, setInput);

  const codec = CODECS[codecId];
  const converted = useMemo(() => {
    if (inspect) return { out: "", error: null as string | null };
    try {
      return {
        out: dir === "encode" ? codec.encode(input, { separator, uppercase }) : codec.decode(input),
        error: null,
      };
    } catch (err) {
      return {
        out: "",
        error: err instanceof CodecError ? err.message : "This input can't be decoded.",
      };
    }
  }, [codec, input, dir, separator, uppercase, inspect]);

  const chars = useMemo(
    () =>
      inspect
        ? Array.from(input)
            .slice(0, 500)
            .map((ch) => {
              const cp = ch.codePointAt(0) ?? 0;
              const bytes = encoder.encode(ch);
              return {
                char: ch,
                codePoint: `U+${cp.toString(16).toUpperCase().padStart(4, "0")}`,
                decimal: cp,
                utf8: Array.from(bytes, (b) => b.toString(16).toUpperCase().padStart(2, "0")).join(" "),
                utf16: Array.from({ length: ch.length }, (_, i) => ch.charCodeAt(i).toString(16).toUpperCase().padStart(4, "0")).join(" "),
                html: `&#${cp};`,
                category: /\p{L}/u.test(ch)
                  ? "Letter"
                  : /\p{N}/u.test(ch)
                    ? "Number"
                    : /\p{P}/u.test(ch)
                      ? "Punctuation"
                      : /\p{S}/u.test(ch)
                        ? "Symbol"
                        : /\s/.test(ch)
                          ? "Whitespace"
                          : /\p{M}/u.test(ch)
                            ? "Mark"
                            : "Other",
              };
            })
        : [],
    [input, inspect],
  );

  useToolStatus(
    converted.error
      ? { text: converted.error, tone: "error" }
      : inspect
        ? `${Array.from(input).length} characters · ${encoder.encode(input).length} UTF-8 bytes`
        : `${dir === "encode" ? "Encoded to" : "Decoded from"} ${codec.label}`,
  );

  if (inspect) {
    return (
      <TransformLayout
        input={input}
        setInput={setInput}
        output={chars.map((c) => `${c.char}\t${c.codePoint}\t${c.utf8}`).join("\n")}
        outputLabel="Characters"
        mono={false}
        outputNode={
          <div className="min-h-0 flex-1 overflow-auto p-2">
            <MiniTable
              caption="Characters"
              className="shadow-none"
              maxHeight={9999}
              columns={["Char", "Code point", "Decimal", "UTF-8", "UTF-16", "HTML", "Type"]}
              numeric={[2]}
              rows={chars.map((c) => [
                <span key="c" className="font-mono text-[18px]">
                  {c.char === " " ? "␠" : c.char}
                </span>,
                <code key="p" className="font-mono font-bold">
                  {c.codePoint}
                </code>,
                String(c.decimal),
                <code key="u" className="font-mono text-xs">
                  {c.utf8}
                </code>,
                <code key="w" className="font-mono text-xs">
                  {c.utf16}
                </code>,
                <code key="h" className="font-mono text-xs">
                  {c.html}
                </code>,
                c.category,
              ])}
            />
          </div>
        }
      />
    );
  }

  return (
    <TransformLayout
      input={input}
      setInput={setInput}
      output={converted.out}
      inputLabel={dir === "encode" ? "Text" : codec.label}
      outputLabel={dir === "encode" ? codec.label : "Text"}
      outputMeta={converted.error ? <span className="text-danger">{converted.error}</span> : undefined}
      options={
        <>
          <Field label="Format">
            {(id) => (
              <Select id={id} value={codecId} onChange={(e) => setCodecId(e.target.value)}>
                {CODEC_ORDER.map((idKey) => (
                  <option key={idKey} value={idKey}>
                    {CODECS[idKey].label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <SegmentedControl
            label="Direction"
            value={dir}
            onChange={setDir}
            options={[
              { value: "encode", label: `Text → ${codec.label}` },
              { value: "decode", label: `${codec.label} → Text` },
            ]}
          />
          {dir === "encode" && ["hex", "binary", "octal", "decimal", "codepoints"].includes(codecId) && (
            <Field label="Separator">
              <SegmentedControl
                label="Separator"
                size="xs"
                value={separator}
                onChange={setSeparator}
                options={[
                  { value: " ", label: "Space" },
                  { value: "", label: "None" },
                  { value: ",", label: "Comma" },
                  { value: "\n", label: "Line" },
                ]}
              />
            </Field>
          )}
          {dir === "encode" && codecId === "hex" && <Checkbox label="Uppercase" checked={uppercase} onChange={setUppercase} />}
        </>
      }
    />
  );
}
