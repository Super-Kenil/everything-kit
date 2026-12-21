"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import DOMPurify from "dompurify";
import { marked } from "marked";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { MiniTable } from "@/components/tool/kit/display";
import { useTextHandoff } from "@/components/tool/kit/files";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { TransformLayout } from "@/components/tool/kit/transform";
import { presetString, type ToolPreset } from "@/lib/text/helpers";

type Mode = "to-html" | "from-html" | "toc" | "links" | "format";

const SAMPLE_MD = `# Project Everything Kit

A local-first toolbox. **No uploads**, ever.

## Features
* Images — edit, compress, convert
* PDFs — merge, split, sign
+ Data: CSV and JSON

## Install
\`\`\`bash
bun install
\`\`\`

## Links
See the [docs](https://example.com/docs) and ![logo](logo.png).

[changelog]: https://example.com/changelog
`;

const SAMPLE_HTML =
  '<h1>Release notes</h1><p>This release adds <strong>dark mode</strong> and <a href="https://example.com/blog">a blog post</a>.</p><ul><li>Faster PDF export</li><li>New <code>--json</code> flag</li></ul><pre><code class="language-js">const x = 1;</code></pre><table><tr><th>Plan</th><th>Price</th></tr><tr><td>Free</td><td>$0</td></tr></table>';

function domToMarkdown(node: Node, ctx: { pre?: boolean; list?: string; depth: number }): string {
  if (node.nodeType === Node.TEXT_NODE) {
    const t = node.textContent ?? "";
    return ctx.pre ? t : t.replace(/\s+/g, " ").replace(/([\\`*_[\]#])/g, "\\$1");
  }
  if (node.nodeType === Node.DOCUMENT_NODE || node.nodeType === Node.DOCUMENT_FRAGMENT_NODE) {
    return Array.from(node.childNodes, (c) => domToMarkdown(c, ctx)).join("");
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return "";
  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  const children = (nextCtx = ctx) => Array.from(el.childNodes, (c) => domToMarkdown(c, nextCtx)).join("");

  switch (tag) {
    case "h1":
    case "h2":
    case "h3":
    case "h4":
    case "h5":
    case "h6":
      return `\n\n${"#".repeat(Number(tag[1]))} ${children().trim()}\n\n`;
    case "p":
    case "div":
    case "section":
    case "article":
    case "header":
    case "footer":
    case "main":
      return `\n\n${children().trim()}\n\n`;
    case "br":
      return "  \n";
    case "hr":
      return "\n\n---\n\n";
    case "strong":
    case "b": {
      const inner = children().trim();
      return inner ? `**${inner}**` : "";
    }
    case "em":
    case "i": {
      const inner = children().trim();
      return inner ? `_${inner}_` : "";
    }
    case "del":
    case "s":
    case "strike":
      return `~~${children()}~~`;
    case "code":
      return ctx.pre ? children() : `\`${el.textContent ?? ""}\``;
    case "pre": {
      const lang = (el.querySelector("code")?.className.match(/language-(\S+)/) ?? [])[1] ?? "";
      return `\n\n\`\`\`${lang}\n${(el.textContent ?? "").replace(/\n$/, "")}\n\`\`\`\n\n`;
    }
    case "a": {
      const href = el.getAttribute("href") ?? "";
      const label = children().trim() || href;
      const title = el.getAttribute("title");
      return href ? `[${label}](${href}${title ? ` "${title}"` : ""})` : label;
    }
    case "img":
      return `![${el.getAttribute("alt") ?? ""}](${el.getAttribute("src") ?? ""})`;
    case "blockquote":
      return `\n\n${children().trim().split("\n").map((l) => `> ${l}`).join("\n")}\n\n`;
    case "ul":
    case "ol": {
      let idx = 0;
      const items = Array.from(el.children)
        .filter((c) => c.tagName === "LI")
        .map((li) => {
          idx++;
          const body = Array.from(li.childNodes, (c) => domToMarkdown(c, { ...ctx, list: tag, depth: ctx.depth + 1 }))
            .join("")
            .trim()
            .replace(/\n{2,}/g, "\n");
          const marker = tag === "ol" ? `${idx}.` : "-";
          return `${"  ".repeat(ctx.depth)}${marker} ${body.replace(/\n/g, `\n${"  ".repeat(ctx.depth + 1)}`)}`;
        });
      return `${ctx.depth ? "\n" : "\n\n"}${items.join("\n")}${ctx.depth ? "" : "\n\n"}`;
    }
    case "table": {
      const rows = Array.from(el.querySelectorAll("tr")).map((tr) =>
        Array.from(tr.children, (td) => domToMarkdown(td, ctx).trim().replace(/\|/g, "\\|").replace(/\n/g, " ")),
      );
      if (!rows.length) return "";
      const cols = Math.max(...rows.map((r) => r.length));
      const fmtRow = (r: string[]) => `| ${Array.from({ length: cols }, (_, i) => r[i] ?? "").join(" | ")} |`;
      return `\n\n${[fmtRow(rows[0]), `| ${Array(cols).fill("---").join(" | ")} |`, ...rows.slice(1).map(fmtRow)].join("\n")}\n\n`;
    }
    case "script":
    case "style":
    case "head":
      return "";
    default:
      return children();
  }
}

function buildToc(md: string, opts: { minLevel: number; maxLevel: number; ordered: boolean }): string {
  const seen = new Map<string, number>();
  const out: string[] = [];
  let inFence = false;
  for (const line of md.split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const m = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (!m) continue;
    const level = m[1].length;
    const title = m[2].replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[*_`]/g, "");
    const base = title
      .toLowerCase()
      .replace(/<[^>]+>/g, "")
      .replace(/[^\p{L}\p{N}\s-]/gu, "")
      .trim()
      .replace(/\s+/g, "-");
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    const slug = n ? `${base}-${n}` : base;
    if (level >= opts.minLevel && level <= opts.maxLevel) {
      out.push(`${"  ".repeat(level - opts.minLevel)}${opts.ordered ? "1." : "-"} [${title}](#${slug})`);
    }
  }
  return out.join("\n");
}

function formatMd(md: string): string {
  const out: string[] = [];
  let inFence = false;
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
      out.push(line.trimEnd());
      continue;
    }
    if (inFence) {
      out.push(line);
      continue;
    }
    if (i + 1 < lines.length && line.trim() && /^\s*(=+|-+)\s*$/.test(lines[i + 1]) && !/^\s*[-*+]\s/.test(line) && !/^\s*-{3,}\s*$/.test(line)) {
      out.push(`${lines[i + 1].includes("=") ? "#" : "##"} ${line.trim()}`);
      i++;
      continue;
    }
    line = line
      .replace(/^(#{1,6})([^#\s])/, "$1 $2")
      .replace(/^(#{1,6}\s.*?)\s+#+\s*$/, "$1")
      .replace(/^(\s*)[*+-]\s+(?=\S)/, "$1- ");
    line = /\S {2}$/.test(line) ? line.replace(/\s+$/, "  ") : line.trimEnd();
    const isHeading = /^#{1,6}\s/.test(line);
    if (isHeading && out.length && out[out.length - 1] !== "") out.push("");
    out.push(line);
    if (isHeading && lines[i + 1]?.trim()) out.push("");
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

export default function MarkdownTools({ preset }: { preset?: ToolPreset }) {
  const mode = presetString(preset, "mode", ["to-html", "from-html", "toc", "links", "format"] as const) ?? "to-html";
  const [input, setInput] = useState(mode === "from-html" ? SAMPLE_HTML : SAMPLE_MD);
  const [maxDepth, setMaxDepth] = useState("3");
  const [ordered, setOrdered] = useState(false);
  const [htmlOut, setHtmlOut] = useState("");
  const [mdOut, setMdOut] = useState("");

  useTextHandoff((t) => setInput(t));

  useEffect(() => {
    let active = true;
    if (mode === "to-html") {
      const parsed = marked.parse(input, { gfm: true, async: false }) as string;
      const clean = DOMPurify.sanitize(parsed);
      if (active) setHtmlOut(clean);
    } else if (mode === "from-html") {
      const frag = DOMPurify.sanitize(input, { RETURN_DOM_FRAGMENT: true });
      const converted = frag
        ? domToMarkdown(frag, { depth: 0 })
            .replace(/\n{3,}/g, "\n\n")
            .replace(/[ \t]+\n/g, (s) => (s.startsWith("  ") ? "  \n" : "\n"))
            .trim() + "\n"
        : "";
      if (active) setMdOut(converted);
    }
    return () => {
      active = false;
    };
  }, [input, mode]);

  const links = useMemo(() => {
    if (mode !== "links") return [];
    const list: { text: string; url: string; line: number; kind: string }[] = [];
    input.split("\n").forEach((line, idx) => {
      for (const m of line.matchAll(/(!?)\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)) {
        list.push({ text: m[2], url: m[3], line: idx + 1, kind: m[1] ? "image" : "link" });
      }
      for (const m of line.matchAll(/<(https?:\/\/[^>\s]+)>/g)) {
        list.push({ text: m[1], url: m[1], line: idx + 1, kind: "autolink" });
      }
      const ref = line.match(/^\s{0,3}\[([^\]]+)\]:\s*<?(\S+?)>?(?:\s+.*)?$/);
      if (ref) list.push({ text: ref[1], url: ref[2], line: idx + 1, kind: "reference" });
    });
    return list;
  }, [input, mode]);

  const output =
    mode === "to-html"
      ? htmlOut
      : mode === "from-html"
        ? mdOut
        : mode === "toc"
          ? buildToc(input, { minLevel: 1, maxLevel: Number(maxDepth), ordered })
          : mode === "format"
            ? formatMd(input)
            : links.map((l) => l.url).join("\n");

  useToolStatus(
    mode === "links"
      ? `${links.length} links`
      : mode === "toc"
        ? `${output.split("\n").filter(Boolean).length} headings`
        : `${new Blob([output]).size.toLocaleString()} bytes`,
  );

  const outputLabels: Record<Mode, string> = {
    "to-html": "HTML (sanitized)",
    "from-html": "Markdown",
    toc: "Table of contents",
    links: "Links",
    format: "Formatted Markdown",
  };

  return (
    <TransformLayout
      input={input}
      setInput={setInput}
      output={output}
      inputLabel={mode === "from-html" ? "HTML" : "Markdown"}
      outputLabel={outputLabels[mode]}
      downloadName={mode === "to-html" ? "document.html" : "document.md"}
      outputNode={
        mode === "links" ? (
          <div className="min-h-0 flex-1 overflow-auto p-2">
            <MiniTable
              caption="Links"
              className="shadow-none"
              maxHeight={9999}
              columns={["Line", "Kind", "Text", "URL"]}
              numeric={[0]}
              rows={links.map((l) => [
                String(l.line),
                l.kind,
                l.text,
                <code className="font-mono text-xs break-all" key="u">
                  {l.url}
                </code>,
              ])}
            />
          </div>
        ) : undefined
      }
      options={
        mode === "toc" ? (
          <Fragment>
            <SegmentedControl
              label="Depth"
              size="xs"
              value={maxDepth}
              onChange={setMaxDepth}
              options={[
                { value: "2", label: "H1–H2" },
                { value: "3", label: "H1–H3" },
                { value: "6", label: "All" },
              ]}
            />
            <Checkbox label="Numbered" checked={ordered} onChange={setOrdered} />
          </Fragment>
        ) : undefined
      }
    />
  );
}
