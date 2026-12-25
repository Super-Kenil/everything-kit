"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Columns2, Download, Eye, FileCode2, PenLine } from "lucide-react";
import { marked } from "marked";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { useTextHandoff } from "@/components/tool/kit/files";
import { useDebounced, useHotkey, useIsDesktop } from "@/components/tool/kit/hooks";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Switch } from "@/components/tool/kit/switch";
import { toast } from "@/components/tool/kit/toast";
import { Pane, PlainTextArea } from "@/components/tool/kit/transform";
import { analyzeText } from "@/lib/text/analyze";
import { loadDraft, saveDraft } from "@/lib/text/drafts";
import { baseName, downloadText, presetString, type ToolPreset } from "@/lib/text/helpers";
import { sanitizeMarkdownHtml } from "@/lib/text/sanitize";

const SAMPLE = `# Markdown Editor

Write on the left, see the **sanitized preview** on the right. It's privacy-first—everything stays in this browser, and drafts autosave automatically.

## Features

- GitHub-flavored Markdown: tables, task lists, ~~strikethrough~~
- Code blocks with \`inline code\`
- Export as \`.md\` or a standalone \`.html\` file

| Tool | Runs |
| ---- | ---- |
| Preview | on-device |
| Export | on-device |

- [x] Write
- [ ] Ship

> Remote images are blocked by default so previewing never contacts other servers.

\`\`\`js
const local = true;
\`\`\`
`;

type Layout = "edit" | "split" | "preview";

export default function MarkdownEditor({ preset }: { preset?: ToolPreset }) {
  const [text, setText] = useState<string | null>(null);
  const [filename, setFilename] = useState("document");
  const [layout, setLayout] = useState<Layout>(() => presetString(preset, "layout", ["edit", "split", "preview"] as const) ?? "split");
  const [allowRemote, setAllowRemote] = useState(false);
  const isDesktop = useIsDesktop();
  const handoffUsed = useRef(false);

  useTextHandoff((content, file) => {
    handoffUsed.current = true;
    setText(content);
    if (file) setFilename(baseName(file.name));
  });

  useEffect(() => {
    loadDraft("markdown-editor").then((draft) => {
      if (!handoffUsed.current) setText((prev) => prev ?? draft?.text ?? SAMPLE);
    });
  }, []);

  const current = text ?? "";
  const debouncedPreview = useDebounced(current, 120);
  const html = useMemo(() => {
    const raw = marked.parse(debouncedPreview, { gfm: true, breaks: false, async: false }) as string;
    return sanitizeMarkdownHtml(raw, { allowRemoteImages: allowRemote });
  }, [debouncedPreview, allowRemote]);

  const debouncedSave = useDebounced(current, 800);
  useEffect(() => {
    if (text !== null) saveDraft("markdown-editor", debouncedSave).catch(() => {});
  }, [debouncedSave, text]);

  useHotkey("mod+s", () => {
    saveDraft("markdown-editor", current).then(
      () => toast("Draft saved in this browser"),
      () => toast("Local storage is unavailable", "error"),
    );
  });

  const stats = useMemo(() => analyzeText(debouncedPreview), [debouncedPreview]);
  useToolStatus(`${stats.words.toLocaleString()} words · ${stats.lines.toLocaleString()} lines · draft autosaved on-device`);

  const activeLayout: Layout = isDesktop || layout !== "split" ? layout : "edit";

  return (
    <div className="flex h-full min-h-0 flex-col">
      <ToolActions>
        <SegmentedControl
          label="Layout"
          value={layout}
          onChange={setLayout}
          options={[
            { value: "edit", label: <PenLine className="size-3.5" aria-label="Editor only" />, title: "Editor" },
            ...(isDesktop ? [{ value: "split" as const, label: <Columns2 className="size-3.5" aria-label="Split view" />, title: "Split" }] : []),
            { value: "preview", label: <Eye className="size-3.5" aria-label="Preview only" />, title: "Preview" },
          ]}
        />
        <CopyButton text={html} label="Copy HTML" variant="ghost" />
        <Button
          size="sm"
          variant="ghost"
          icon={FileCode2}
          onClick={() =>
            downloadText(
              `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${filename.replace(/</g, "&lt;")}</title>
<style>body{max-width:760px;margin:40px auto;padding:0 20px;font:16px/1.65 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#1d1f23}
pre{background:#f5f6f8;padding:12px 14px;border-radius:6px;overflow:auto}code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:.9em}
:not(pre)>code{background:#f0f1f3;padding:.1em .35em;border-radius:4px}table{border-collapse:collapse}th,td{border:1px solid #d9dbe0;padding:6px 10px}
blockquote{border-left:3px solid #d9dbe0;margin:0;padding-left:1em;color:#5b5f67}img{max-width:100%}h1,h2{border-bottom:1px solid #e6e7ea;padding-bottom:.3em}</style>
</head><body>
${html}
</body></html>
`,
              `${filename}.html`,
              "text/html",
            )
          }
        >
          HTML
        </Button>
        <Button variant="primary" icon={Download} onClick={() => downloadText(current, `${filename}.md`, "text/markdown")}>
          Export .md
        </Button>
      </ToolActions>
      <div className={`grid min-h-0 flex-1 gap-3 p-3 ${activeLayout === "split" ? "md:grid-cols-2" : ""}`}>
        {activeLayout !== "preview" && (
          <Pane
            title="Markdown"
            onOpenFile={(content, file) => {
              setText(content);
              setFilename(baseName(file.name));
            }}
            accept=".md,.markdown,.txt,text/*"
            onClear={() => setText("")}
          >
            <PlainTextArea label="Markdown source" value={current} onChange={setText} className="font-mono" placeholder="# Start writing…" />
          </Pane>
        )}
        {activeLayout !== "edit" && (
          <Pane
            title="Preview"
            actions={<Switch label={<span className="text-2xs">Load remote images</span>} checked={allowRemote} onChange={setAllowRemote} className="mr-2 gap-2" />}
          >
            <div className="min-h-0 flex-1 overflow-auto bg-inset px-6 py-5">
              <div className="prose-md mx-auto max-w-[72ch]" dangerouslySetInnerHTML={{ __html: html }} />
            </div>
          </Pane>
        )}
      </div>
    </div>
  );
}
