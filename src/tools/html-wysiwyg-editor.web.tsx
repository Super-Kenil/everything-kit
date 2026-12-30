"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import DOMPurify from "dompurify";
import {
  Bold,
  Code,
  Download,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  RemoveFormatting,
  Strikethrough,
  Underline,
  Undo2,
} from "lucide-react";
import { Button, CopyButton, IconButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { Pane, PlainTextArea } from "@/components/tool/kit/transform";
import { downloadText } from "@/lib/files/helpers";

const DEFAULT_HTML = `<h1>Hello!</h1><p>Welcome to the <strong>HTML WYSIWYG Editor</strong>. Edit visually on the left or inspect clean formatted HTML on the right.</p><ul><li>Format headings, lists, quotes, and code</li><li>Paste rich text safely (sanitized with DOMPurify)</li><li>Copy or download clean HTML</li></ul>`;

const VOID_TAGS = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);

function formatHtmlOutput(raw: string): string {
  if (typeof window === "undefined") return raw;
  const clean = DOMPurify.sanitize(raw);
  const tokens = clean.match(/<!--[\s\S]*?-->|<[^>]+>|[^<]+/g) ?? [];
  const lines: string[] = [];
  let depth = 0;

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (!tok.startsWith("<")) {
      const txt = tok.replace(/\s+/g, " ").trim();
      if (txt) lines.push(`${"  ".repeat(depth)}${txt}`);
      continue;
    }
    if (tok.startsWith("<!--")) {
      lines.push(`${"  ".repeat(depth)}${tok.trim()}`);
      continue;
    }
    if (tok.startsWith("</")) {
      depth = Math.max(0, depth - 1);
      lines.push(`${"  ".repeat(depth)}${tok}`);
      continue;
    }
    const tagMatch = tok.match(/^<([a-zA-Z0-9-]+)/);
    const tag = tagMatch?.[1]?.toLowerCase() ?? "";
    const isSelf = tok.endsWith("/>") || VOID_TAGS.has(tag);
    const next = tokens[i + 1];
    const next2 = tokens[i + 2];
    if (!isSelf && next && !next.startsWith("<") && next2?.toLowerCase() === `</${tag}>` && next.trim().length <= 80) {
      lines.push(`${"  ".repeat(depth)}${tok}${next.replace(/\s+/g, " ").trim()}${next2}`);
      i += 2;
      continue;
    }
    lines.push(`${"  ".repeat(depth)}${tok}`);
    if (!isSelf) depth++;
  }
  return lines.join("\n").trim();
}

export default function HtmlWysiwygEditorTool() {
  const editorRef = useRef<HTMLDivElement>(null);
  const [rawHtml, setRawHtml] = useState(DEFAULT_HTML);
  const initializedRef = useRef(false);

  useEffect(() => {
    if (editorRef.current && !initializedRef.current) {
      editorRef.current.innerHTML = DOMPurify.sanitize(DEFAULT_HTML);
      initializedRef.current = true;
    }
  }, []);

  const syncFromEditor = () => {
    if (!editorRef.current) return;
    setRawHtml(editorRef.current.innerHTML);
  };

  const runCmd = (command: string, value?: string) => {
    editorRef.current?.focus();
    document.execCommand(command, false, value);
    syncFromEditor();
  };

  const applyInlineCode = () => {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || !editorRef.current?.contains(sel.anchorNode)) return;
    const range = sel.getRangeAt(0);
    const codeEl = document.createElement("code");
    codeEl.textContent = range.toString() || "code";
    range.deleteContents();
    range.insertNode(codeEl);
    sel.collapseToEnd();
    syncFromEditor();
  };

  const applyLink = () => {
    const url = window.prompt("Enter link URL:", "https://");
    if (!url) return;
    if (!/^https?:\/\/|^mailto:|^\//i.test(url.trim())) return;
    runCmd("createLink", url.trim());
  };

  const formattedHtml = useMemo(() => formatHtmlOutput(rawHtml), [rawHtml]);

  useToolStatus(`${formattedHtml.length.toLocaleString()} HTML characters (sanitization on-device)`);

  return (
    <ToolPage wide>
      <ToolActions>
        <CopyButton text={formattedHtml} label="Copy HTML" />
        <Button
          variant="primary"
          icon={Download}
          onClick={() => downloadText(`${formattedHtml}\n`, "content.html")}
        >
          Export .html
        </Button>
      </ToolActions>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card-flat flex min-h-[460px] flex-col overflow-hidden">
          <div className="flex flex-wrap items-center gap-1 border-b border-border bg-surface px-2.5 py-2">
            <IconButton icon={Bold} label="Bold" size="xs" onClick={() => runCmd("bold")} />
            <IconButton icon={Italic} label="Italic" size="xs" onClick={() => runCmd("italic")} />
            <IconButton icon={Underline} label="Underline" size="xs" onClick={() => runCmd("underline")} />
            <IconButton icon={Strikethrough} label="Strikethrough" size="xs" onClick={() => runCmd("strikeThrough")} />
            <IconButton icon={Code} label="Inline code" size="xs" onClick={applyInlineCode} />
            <span className="mx-1 h-4 w-0.5 bg-line-mid" />
            <IconButton icon={Heading1} label="Heading 1" size="xs" onClick={() => runCmd("formatBlock", "h1")} />
            <IconButton icon={Heading2} label="Heading 2" size="xs" onClick={() => runCmd("formatBlock", "h2")} />
            <IconButton icon={Heading3} label="Heading 3" size="xs" onClick={() => runCmd("formatBlock", "h3")} />
            <Button size="xs" variant="ghost" onClick={() => runCmd("formatBlock", "p")}>
              P
            </Button>
            <span className="mx-1 h-4 w-0.5 bg-line-mid" />
            <IconButton icon={List} label="Bullet list" size="xs" onClick={() => runCmd("insertUnorderedList")} />
            <IconButton icon={ListOrdered} label="Numbered list" size="xs" onClick={() => runCmd("insertOrderedList")} />
            <IconButton icon={Quote} label="Blockquote" size="xs" onClick={() => runCmd("formatBlock", "blockquote")} />
            <IconButton icon={Minus} label="Horizontal rule" size="xs" onClick={() => runCmd("insertHorizontalRule")} />
            <IconButton icon={Link2} label="Insert link" size="xs" onClick={applyLink} />
            <span className="mx-1 h-4 w-0.5 bg-line-mid" />
            <IconButton icon={RemoveFormatting} label="Clear formatting" size="xs" onClick={() => runCmd("removeFormat")} />
            <IconButton icon={Undo2} label="Undo" size="xs" onClick={() => runCmd("undo")} />
            <IconButton icon={Redo2} label="Redo" size="xs" onClick={() => runCmd("redo")} />
          </div>

          <div
            ref={editorRef}
            role="textbox"
            aria-label="Visual HTML editor"
            aria-multiline="true"
            contentEditable
            suppressContentEditableWarning
            onInput={syncFromEditor}
            className="prose-md scroll-thin min-h-[380px] flex-1 overflow-y-auto bg-inset p-4 outline-none"
          />
        </section>

        <Pane
          title="Formatted HTML"
          meta={`${formattedHtml.length.toLocaleString()} chars`}
          className="min-h-[460px]"
          actions={<CopyButton iconOnly size="xs" text={formattedHtml} label="Copy HTML" />}
        >
          <PlainTextArea
            label="Formatted HTML output"
            value={formattedHtml}
            onChange={(next) => {
              setRawHtml(next);
              if (editorRef.current) {
                editorRef.current.innerHTML = DOMPurify.sanitize(next);
              }
            }}
            className="min-h-[400px]"
          />
        </Pane>
      </div>
    </ToolPage>
  );
}
