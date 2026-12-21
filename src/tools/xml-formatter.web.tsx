"use client";

import { useMemo, useState } from "react";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { useTextHandoff } from "@/components/tool/kit/files";
import { Field } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { TransformLayout } from "@/components/tool/kit/transform";
import { presetString } from "@/lib/design/helpers";

function lineColAt(text: string, offset: number) {
  let line = 1;
  let lastNl = -1;
  for (let i = 0; i < offset && i < text.length; i++) {
    if (text.charCodeAt(i) === 10) {
      line++;
      lastNl = i;
    }
  }
  return { line, column: offset - lastNl };
}

type XmlToken =
  | { t: "text"; raw: string; pos: number }
  | { t: "other"; raw: string; pos: number }
  | { t: "close"; name: string; raw: string; pos: number }
  | { t: "open"; name: string; raw: string; selfClose: boolean; pos: number };

interface XmlErr {
  message: string;
  line: number;
  column: number;
}

function tokenizeXml(src: string): XmlToken[] | XmlErr {
  const tokens: XmlToken[] = [];
  let pos = 0;
  const errAt = (message: string, idx: number): XmlErr => ({ message, ...lineColAt(src, idx) });

  while (pos < src.length) {
    if (src[pos] !== "<") {
      const next = src.indexOf("<", pos);
      const end = next < 0 ? src.length : next;
      tokens.push({ t: "text", raw: src.slice(pos, end), pos });
      pos = end;
      continue;
    }

    if (src.startsWith("<!--", pos)) {
      const end = src.indexOf("-->", pos + 4);
      if (end < 0) return errAt("Comment is never closed (missing -->)", pos);
      tokens.push({ t: "other", raw: src.slice(pos, end + 3), pos });
      pos = end + 3;
    } else if (src.startsWith("<![CDATA[", pos)) {
      const end = src.indexOf("]]>", pos);
      if (end < 0) return errAt("CDATA section is never closed (missing ]]>)", pos);
      tokens.push({ t: "other", raw: src.slice(pos, end + 3), pos });
      pos = end + 3;
    } else if (src.startsWith("<?", pos)) {
      const end = src.indexOf("?>", pos);
      if (end < 0) return errAt("Processing instruction is never closed (missing ?>)", pos);
      tokens.push({ t: "other", raw: src.slice(pos, end + 2), pos });
      pos = end + 2;
    } else if (src.startsWith("<!", pos)) {
      let depth = 0;
      let i = pos + 2;
      for (; i < src.length; i++) {
        if (src[i] === "[") depth++;
        else if (src[i] === "]") depth--;
        else if (src[i] === ">" && depth <= 0) break;
      }
      if (i >= src.length) return errAt("Declaration is never closed", pos);
      tokens.push({ t: "other", raw: src.slice(pos, i + 1), pos });
      pos = i + 1;
    } else {
      let quote: string | null = null;
      let i = pos + 1;
      for (; i < src.length; i++) {
        const ch = src[i];
        if (quote) {
          if (ch === quote) quote = null;
        } else if (ch === '"' || ch === "'") {
          quote = ch;
        } else if (ch === ">") {
          break;
        } else if (ch === "<") {
          return errAt("Unexpected “<” inside a tag", i);
        }
      }
      if (i >= src.length) return errAt("Tag is never closed (missing >)", pos);
      const raw = src.slice(pos, i + 1);
      pos = i + 1;
      if (raw[1] === "/") {
        const name = raw.slice(2, -1).trim();
        if (!/^[A-Za-z_][\w.:-]*$/.test(name)) return errAt(`Invalid closing tag “${raw}”`, pos - raw.length);
        tokens.push({ t: "close", name, raw, pos: pos - raw.length });
      } else {
        const nameMatch = raw.match(/^<([A-Za-z_][\w.:-]*)/);
        if (!nameMatch) return errAt(`Invalid tag “${raw.slice(0, 30)}”`, pos - raw.length);
        const attrSlice = raw.slice(1 + nameMatch[1].length, raw.endsWith("/>") ? -2 : -1);
        const attrRe = /\s+([A-Za-z_][\w.:-]*)\s*=\s*("[^"]*"|'[^']*')|\s*$/y;
        let aPos = 0;
        const seen = new Set<string>();
        while (aPos < attrSlice.length) {
          attrRe.lastIndex = aPos;
          const m = attrRe.exec(attrSlice);
          if (!m || m[0].length === 0) {
            if (/^\s*$/.test(attrSlice.slice(aPos))) break;
            return errAt(
              `Malformed attribute in <${nameMatch[1]}>`,
              pos - raw.length + 1 + nameMatch[1].length + aPos,
            );
          }
          if (m[1]) {
            if (seen.has(m[1])) return errAt(`Duplicate attribute “${m[1]}” in <${nameMatch[1]}>`, pos - raw.length);
            seen.add(m[1]);
          }
          aPos = attrRe.lastIndex;
        }
        tokens.push({ t: "open", name: nameMatch[1], raw, selfClose: raw.endsWith("/>"), pos: pos - raw.length });
      }
    }
  }
  return tokens;
}

function validateXml(src: string): XmlErr | null {
  const tokens = tokenizeXml(src);
  if (!Array.isArray(tokens)) return tokens;
  const stack: Array<{ name: string; pos: number }> = [];
  let roots = 0;
  for (const tok of tokens) {
    if (tok.t === "open" && !tok.selfClose) {
      if (!stack.length) roots++;
      stack.push({ name: tok.name, pos: tok.pos });
    } else if (tok.t === "open") {
      if (!stack.length) roots++;
    } else if (tok.t === "close") {
      const top = stack.pop();
      if (!top) return { message: `Closing tag </${tok.name}> has no matching opening tag`, ...lineColAt(src, tok.pos) };
      if (top.name !== tok.name) {
        return { message: `Expected </${top.name}> but found </${tok.name}>`, ...lineColAt(src, tok.pos) };
      }
    } else if (tok.t === "text" && !stack.length && tok.raw.trim()) {
      return { message: "Text outside the root element", ...lineColAt(src, tok.pos) };
    }
  }
  if (stack.length) {
    const unclosed = stack[stack.length - 1];
    return { message: `<${unclosed.name}> is never closed`, ...lineColAt(src, unclosed.pos) };
  }
  if (roots === 0) return { message: "No root element found", line: 1, column: 1 };
  if (roots > 1) return { message: "XML documents must have exactly one root element", line: 1, column: 1 };
  return null;
}

function minifyXml(src: string): string {
  const err = validateXml(src);
  if (err) throw Object.assign(new Error(err.message), err);
  const tokens = tokenizeXml(src) as XmlToken[];
  return tokens
    .filter((tok) => !(tok.t === "other" && tok.raw.startsWith("<!--")))
    .map((tok) =>
      tok.t === "text" ? (tok.raw.trim() ? tok.raw.replace(/\s+/g, " ").trim() : "") : tok.raw.replace(/\s+/g, " "),
    )
    .join("");
}

function formatXml(src: string, unit = "  "): string {
  const err = validateXml(src);
  if (err) throw Object.assign(new Error(err.message), err);
  const tokens = tokenizeXml(src) as XmlToken[];
  const lines: string[] = [];
  let level = 0;
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const pad = unit.repeat(level);
    if (tok.t === "text") {
      const trimmed = tok.raw.trim();
      if (trimmed) lines.push(pad + trimmed.replace(/\s+/g, " "));
    } else if (tok.t === "other") {
      lines.push(pad + tok.raw.trim());
    } else if (tok.t === "open") {
      const next1 = tokens[i + 1];
      const next2 = tokens[i + 2];
      if (!tok.selfClose && next1?.t === "text" && next2?.t === "close" && next2.name === tok.name && !next1.raw.includes("\n")) {
        lines.push(`${pad}${tok.raw}${next1.raw.trim()}${next2.raw}`);
        i += 2;
      } else if (!tok.selfClose && next1?.t === "close" && next1.name === tok.name) {
        lines.push(`${pad}${tok.raw}${next1.raw}`);
        i += 1;
      } else {
        lines.push(pad + tok.raw.replace(/\s+/g, " ").replace(/\s+(\/?>)$/, "$1"));
        if (!tok.selfClose) level++;
      }
    } else {
      level = Math.max(0, level - 1);
      lines.push(unit.repeat(level) + tok.raw);
    }
  }
  return lines.join("\n");
}

function statsOfXml(src: string) {
  const tokens = tokenizeXml(src);
  if (!Array.isArray(tokens)) return { elements: 0, attributes: 0, depth: 0 };
  let elements = 0;
  let attributes = 0;
  let currDepth = 0;
  let maxDepth = 0;
  for (const tok of tokens) {
    if (tok.t === "open") {
      elements++;
      attributes += (tok.raw.match(/\s[\w.:-]+\s*=/g) ?? []).length;
      if (!tok.selfClose) maxDepth = Math.max(maxDepth, ++currDepth);
    } else if (tok.t === "close") {
      currDepth--;
    }
  }
  return { elements, attributes, depth: maxDepth };
}

export default function XmlFormatterTool({
  initial,
  preset,
}: {
  initial?: { files?: File[]; text?: string };
  preset?: Record<string, unknown>;
}) {
  const [mode, setMode] = useState<"format" | "minify" | "validate">(
    presetString(preset, "mode", ["format", "minify", "validate"] as const) ?? "format",
  );
  const [indent, setIndent] = useState<"2" | "4" | "tab">("2");
  const [input, setInput] = useState(
    '<?xml version="1.0" encoding="UTF-8"?><catalog><book id="bk101" lang="en"><author>Gambardella, Matthew</author><title>XML Developer\'s Guide</title><price currency="USD">44.95</price></book><book id="bk102"><author>Ralls, Kim</author><title>Midnight Rain</title><price currency="USD">5.95</price><!-- on sale --></book></catalog>',
  );

  useTextHandoff(initial, setInput);

  const result = useMemo(() => {
    if (!input.trim()) return { out: "", error: null as string | null, stats: null as ReturnType<typeof statsOfXml> | null };
    const err = validateXml(input);
    if (err) {
      return { out: "", error: `Line ${err.line}, column ${err.column}: ${err.message}`, stats: null };
    }
    const unit = indent === "tab" ? "\t" : " ".repeat(Number(indent));
    return {
      out: mode === "minify" ? minifyXml(input) : mode === "format" ? formatXml(input, unit) : "✓ Well-formed XML",
      error: null,
      stats: statsOfXml(input),
    };
  }, [input, mode, indent]);

  useToolStatus(
    result.error
      ? { text: "Not well-formed", tone: "error" }
      : result.stats
        ? `Well-formed · ${result.stats.elements} elements · depth ${result.stats.depth}`
        : "Paste XML",
  );

  return (
    <TransformLayout
      input={input}
      setInput={setInput}
      output={result.error ?? result.out}
      inputLabel="XML"
      outputLabel={mode === "validate" ? "Result" : mode === "minify" ? "Minified" : "Formatted"}
      outputMeta={
        result.error ? (
          <span className="text-danger">Error</span>
        ) : result.stats ? (
          <span className="text-success">✓ Well-formed</span>
        ) : undefined
      }
      downloadName={mode === "validate" ? undefined : "formatted.xml"}
      options={
        <>
          <SegmentedControl
            label="Mode"
            value={mode}
            onChange={setMode}
            options={[
              { value: "format", label: "Format" },
              { value: "minify", label: "Minify" },
              { value: "validate", label: "Validate" },
            ]}
          />
          {mode === "format" && (
            <Field label="Indent">
              <SegmentedControl
                label="Indent"
                size="xs"
                value={indent}
                onChange={setIndent}
                options={[
                  { value: "2", label: "2" },
                  { value: "4", label: "4" },
                  { value: "tab", label: "Tab" },
                ]}
              />
            </Field>
          )}
          <p className="pb-1.5 text-xs text-secondary">
            Checks well-formedness (matching tags, quoted attributes, one root). DTD/XSD schema validation isn’t performed.
          </p>
        </>
      }
    />
  );
}
