"use client";

import { useMemo, useState } from "react";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { readTextFile } from "@/components/tool/kit/files";
import { Field } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { TransformLayout } from "@/components/tool/kit/transform";
import { presetString, type ToolPreset } from "@/lib/design/helpers";
import { useIncomingFiles } from "@/lib/use-files";

type Lang = "css" | "html";
type Op = "format" | "minify";
type IndentStyle = "2" | "4" | "tab";

const SAMPLE_CSS = `.card{background:#fff;border:2px solid #111;border-radius:10px;padding:16px 20px;box-shadow:4px 4px 0 #111}
.card:hover,.card:focus-within{transform:translate(-1px,-1px);box-shadow:6px 6px 0 #111}
@media (max-width:640px){.card{padding:12px}}`;

const SAMPLE_HTML = `<!doctype html><html><head><meta charset="utf-8"><title>Example</title></head><body><main class="wrap"><h1>Hello</h1><p>Compact <strong>markup</strong> example.</p></main></body></html>`;

const VOID_TAGS = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);

const RAW_TEXT_TAGS = new Set(["script", "style", "pre", "textarea"]);

function formatCss(src: string, indentStr: string): string {
  const out: string[] = [];
  let depth = 0;
  let token = "";
  let inQuote: string | null = null;
  let parenDepth = 0;
  let i = 0;

  const pushIndent = () => indentStr.repeat(depth);

  const flushDecl = () => {
    const trimmed = token.replace(/\s+/g, " ").trim();
    token = "";
    if (!trimmed) return;
    const colonIdx = trimmed.indexOf(":");
    if (colonIdx > 0 && !trimmed.startsWith("@")) {
      const prop = trimmed.slice(0, colonIdx).trim();
      const val = trimmed.slice(colonIdx + 1).trim();
      out.push(`${pushIndent()}${prop}: ${val};`);
    } else {
      out.push(`${pushIndent()}${trimmed};`);
    }
  };

  while (i < src.length) {
    const ch = src[i];
    const next = src[i + 1];

    if (inQuote) {
      token += ch;
      if (ch === "\\" && i + 1 < src.length) {
        token += next;
        i += 2;
        continue;
      }
      if (ch === inQuote) inQuote = null;
      i++;
      continue;
    }

    if (ch === "/" && next === "*") {
      const end = src.indexOf("*/", i + 2);
      const comment = end === -1 ? src.slice(i) : src.slice(i, end + 2);
      if (token.trim()) {
        out.push(`${pushIndent()}${token.replace(/\s+/g, " ").trim()}`);
        token = "";
      }
      out.push(`${pushIndent()}${comment.trim()}`);
      i = end === -1 ? src.length : end + 2;
      continue;
    }

    if (ch === '"' || ch === "'") {
      inQuote = ch;
      token += ch;
      i++;
      continue;
    }

    if (ch === "(") parenDepth++;
    if (ch === ")" && parenDepth > 0) parenDepth--;

    if (ch === "{" && parenDepth === 0) {
      const sel = token
        .replace(/\s+/g, " ")
        .trim()
        .replace(/\s*,\s*/g, ", ");
      token = "";
      if (out.length && depth === 0 && out[out.length - 1] !== "") {
        out.push("");
      }
      out.push(`${pushIndent()}${sel} {`);
      depth++;
      i++;
      continue;
    }

    if (ch === "}" && parenDepth === 0) {
      if (token.trim()) flushDecl();
      depth = Math.max(0, depth - 1);
      out.push(`${pushIndent()}}`);
      i++;
      continue;
    }

    if (ch === ";" && parenDepth === 0) {
      flushDecl();
      i++;
      continue;
    }

    token += ch;
    i++;
  }

  if (token.trim()) {
    out.push(`${pushIndent()}${token.replace(/\s+/g, " ").trim()}`);
  }

  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

function minifyCss(src: string): string {
  let out = "";
  let inQuote: string | null = null;
  let lastSpace = false;
  let i = 0;

  while (i < src.length) {
    const ch = src[i];
    const next = src[i + 1];

    if (inQuote) {
      out += ch;
      if (ch === "\\" && i + 1 < src.length) {
        out += next;
        i += 2;
        continue;
      }
      if (ch === inQuote) inQuote = null;
      lastSpace = false;
      i++;
      continue;
    }

    if (ch === "/" && next === "*") {
      const end = src.indexOf("*/", i + 2);
      i = end === -1 ? src.length : end + 2;
      continue;
    }

    if (ch === '"' || ch === "'") {
      inQuote = ch;
      out += ch;
      lastSpace = false;
      i++;
      continue;
    }

    if (/\s/.test(ch)) {
      lastSpace = true;
      i++;
      continue;
    }

    const noSpaceAround = "{};:,>+~";
    const prevChar = out[out.length - 1] ?? "";
    if (
      lastSpace &&
      prevChar &&
      !noSpaceAround.includes(ch) &&
      !noSpaceAround.includes(prevChar) &&
      prevChar !== "("
    ) {
      out += " ";
    }
    if (ch === "}" && out.endsWith(";")) {
      out = out.slice(0, -1);
    }
    out += ch;
    lastSpace = false;
    i++;
  }

  return out.trim();
}

type HtmlToken =
  | { type: "comment" | "doctype" | "text"; raw: string }
  | { type: "open" | "close" | "self"; tag: string; raw: string };

function tokenizeHtml(src: string): HtmlToken[] {
  const tokens: HtmlToken[] = [];
  let i = 0;

  while (i < src.length) {
    if (src.startsWith("<!--", i)) {
      const end = src.indexOf("-->", i + 4);
      const closeIdx = end === -1 ? src.length : end + 3;
      tokens.push({ type: "comment", raw: src.slice(i, closeIdx) });
      i = closeIdx;
      continue;
    }

    if (src[i] === "<") {
      const end = src.indexOf(">", i + 1);
      if (end === -1) {
        tokens.push({ type: "text", raw: src.slice(i) });
        break;
      }
      const raw = src.slice(i, end + 1);
      const inner = raw.slice(1, -1).trim();
      if (/^!doctype/i.test(inner)) {
        tokens.push({ type: "doctype", raw });
      } else if (inner.startsWith("/")) {
        const tag = inner.slice(1).trim().toLowerCase().split(/\s+/)[0] ?? "";
        tokens.push({ type: "close", tag, raw });
      } else {
        const tag = inner.toLowerCase().split(/[\s/>]+/)[0] ?? "";
        const selfClose = inner.endsWith("/") || VOID_TAGS.has(tag);
        tokens.push({ type: selfClose ? "self" : "open", tag, raw });
        if (!selfClose && RAW_TEXT_TAGS.has(tag)) {
          const closeRe = new RegExp(`</${tag}\\s*>`, "i");
          const rest = src.slice(end + 1);
          const m = closeRe.exec(rest);
          if (m) {
            if (m.index > 0) {
              tokens.push({ type: "text", raw: rest.slice(0, m.index) });
            }
            tokens.push({
              type: "close",
              tag,
              raw: rest.slice(m.index, m.index + m[0].length),
            });
            i = end + 1 + m.index + m[0].length;
            continue;
          }
        }
      }
      i = end + 1;
      continue;
    }

    const nextTag = src.indexOf("<", i);
    const chunk = nextTag === -1 ? src.slice(i) : src.slice(i, nextTag);
    tokens.push({ type: "text", raw: chunk });
    i = nextTag === -1 ? src.length : nextTag;
  }

  return tokens;
}

function formatHtml(src: string, indentStr: string): string {
  const tokens = tokenizeHtml(src);
  const out: string[] = [];
  let depth = 0;
  let inRaw: string | null = null;

  for (let idx = 0; idx < tokens.length; idx++) {
    const t = tokens[idx];
    if (inRaw) {
      if (t.type === "close" && t.tag === inRaw) {
        inRaw = null;
        depth = Math.max(0, depth - 1);
        out.push(`${indentStr.repeat(depth)}${t.raw}`);
      } else {
        out.push(t.raw.trimEnd());
      }
      continue;
    }

    if (t.type === "text") {
      const cleaned = t.raw.replace(/\s+/g, " ").trim();
      if (cleaned) out.push(`${indentStr.repeat(depth)}${cleaned}`);
    } else if (t.type === "doctype" || t.type === "comment" || t.type === "self") {
      out.push(`${indentStr.repeat(depth)}${t.raw.trim()}`);
    } else if (t.type === "open") {
      const next = tokens[idx + 1];
      const next2 = tokens[idx + 2];
      if (
        !RAW_TEXT_TAGS.has(t.tag) &&
        next?.type === "text" &&
        next2?.type === "close" &&
        next2.tag === t.tag &&
        next.raw.replace(/\s+/g, " ").trim().length <= 60
      ) {
        const inline = next.raw.replace(/\s+/g, " ").trim();
        out.push(`${indentStr.repeat(depth)}${t.raw}${inline}${next2.raw}`);
        idx += 2;
      } else {
        out.push(`${indentStr.repeat(depth)}${t.raw}`);
        depth++;
        if (RAW_TEXT_TAGS.has(t.tag)) inRaw = t.tag;
      }
    } else if (t.type === "close") {
      depth = Math.max(0, depth - 1);
      out.push(`${indentStr.repeat(depth)}${t.raw}`);
    }
  }

  return out.join("\n").trim();
}

function minifyHtml(src: string): string {
  const tokens = tokenizeHtml(src);
  const parts: string[] = [];
  let inPre = false;

  for (const t of tokens) {
    if (t.type === "comment") continue;
    if (t.type === "open" && RAW_TEXT_TAGS.has(t.tag)) {
      if (t.tag === "pre" || t.tag === "textarea") inPre = true;
      parts.push(t.raw.replace(/\s+/g, " "));
      continue;
    }
    if (t.type === "close") {
      if (t.tag === "pre" || t.tag === "textarea") inPre = false;
      parts.push(t.raw.replace(/\s+/g, ""));
      continue;
    }
    if (t.type === "text") {
      if (inPre) {
        parts.push(t.raw);
      } else {
        const collapsed = t.raw.replace(/\s+/g, " ");
        if (collapsed === " ") {
          const prev = parts[parts.length - 1] ?? "";
          if (prev && !prev.endsWith(">")) parts.push(" ");
        } else {
          parts.push(collapsed);
        }
      }
      continue;
    }
    parts.push(t.raw.replace(/\s+/g, " ").trim());
  }

  return parts.join("").replace(/>\s+</g, "><").trim();
}

export default function CodeFormatter({ preset }: { preset?: ToolPreset }) {
  const initialLang = presetString(preset, "lang", ["css", "html"]) ?? "css";
  const initialOp = presetString(preset, "op", ["format", "minify"]) ?? "format";

  const [lang, setLang] = useState<Lang>(initialLang);
  const [op, setOp] = useState<Op>(initialOp);
  const [indent, setIndent] = useState<IndentStyle>("2");
  const [input, setInput] = useState(initialLang === "css" ? SAMPLE_CSS : SAMPLE_HTML);

  useIncomingFiles(async (files) => {
    const file = files[0];
    if (!file) return;
    if (/\.html?$/i.test(file.name)) setLang("html");
    else if (/\.css$/i.test(file.name)) setLang("css");
    const text = await readTextFile(file);
    if (text !== null) setInput(text);
  });

  const indentStr = indent === "tab" ? "\t" : " ".repeat(Number(indent));

  const output = useMemo(() => {
    if (!input.trim()) return "";
    if (lang === "css") {
      return op === "format" ? formatCss(input, indentStr) : minifyCss(input);
    }
    return op === "format" ? formatHtml(input, indentStr) : minifyHtml(input);
  }, [input, lang, op, indentStr]);

  const inBytes = useMemo(() => new TextEncoder().encode(input).length, [input]);
  const outBytes = useMemo(() => new TextEncoder().encode(output).length, [output]);
  const deltaPct = inBytes > 0 ? Math.round(((outBytes - inBytes) / inBytes) * 100) : 0;

  useToolStatus(
    input.trim()
      ? `${inBytes} → ${outBytes} bytes (${deltaPct >= 0 ? `+${deltaPct}` : deltaPct}%)`
      : "Paste code or drop a file to format"
  );

  return (
    <TransformLayout
      input={input}
      setInput={setInput}
      output={output}
      inputLabel={`Input (${lang.toUpperCase()})`}
      outputLabel={op === "format" ? "Formatted" : "Minified"}
      inputMeta={`${inBytes} B`}
      outputMeta={`${outBytes} B`}
      downloadName={`formatted.${lang}`}
      options={
        <>
          <Field label="Language">
            <SegmentedControl
              label="Language"
              value={lang}
              onChange={(next) => {
                setLang(next);
                if (input === SAMPLE_CSS && next === "html") setInput(SAMPLE_HTML);
                else if (input === SAMPLE_HTML && next === "css") setInput(SAMPLE_CSS);
              }}
              options={[
                { value: "css", label: "CSS" },
                { value: "html", label: "HTML" },
              ]}
            />
          </Field>
          <Field label="Mode">
            <SegmentedControl
              label="Mode"
              value={op}
              onChange={setOp}
              options={[
                { value: "format", label: "Format" },
                { value: "minify", label: "Minify" },
              ]}
            />
          </Field>
          {op === "format" && (
            <Field label="Indent">
              <SegmentedControl
                label="Indent size"
                value={indent}
                onChange={setIndent}
                options={[
                  { value: "2", label: "2 spaces" },
                  { value: "4", label: "4 spaces" },
                  { value: "tab", label: "Tab" },
                ]}
              />
            </Field>
          )}
          <Button
            size="sm"
            icon={Sparkles}
            onClick={() => setInput(lang === "css" ? SAMPLE_CSS : SAMPLE_HTML)}
          >
            Load sample
          </Button>
        </>
      }
    />
  );
}
