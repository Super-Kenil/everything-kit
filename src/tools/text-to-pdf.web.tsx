"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import DOMPurify from "dompurify";
import { marked } from "marked";
import { Download, Printer } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { useTextHandoff } from "@/components/tool/kit/files";
import { Field, Input, Textarea } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { PanelSection } from "@/components/tool/kit/panel";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Slider } from "@/components/tool/kit/slider";
import { toast } from "@/components/tool/kit/toast";
import { pdfBlob } from "@/lib/pdf";
import { downloadBlob, presetString, type ToolPreset } from "@/lib/text/helpers";
import { textToPdf, type StampFont } from "@/lib/text/pdf-text";

type Source = "text" | "markdown" | "html";

const SAMPLES: Record<Source, string> = {
  text: "Meeting notes: 14 March\n\nAttendees: Ada, Alan, Grace\n\n1. Ship the offline mode.\n2. Review the PDF export.\n3. Plan the next release.\n\nEverything was converted on this device.",
  markdown:
    "# Project brief\n\nA **local-first** toolbox. Nothing is uploaded.\n\n## Goals\n\n- Fast\n- Private\n- Works offline\n\n| Tool | Status |\n| --- | --- |\n| PDF | Done |\n| Images | Done |\n\n> Printed from Markdown in your browser.",
  html: "<h1>Invoice summary</h1><p>Generated in your <em>browser</em>.</p><ul><li>Design: $2,400</li><li>Hosting: $180</li></ul>",
};

export default function TextToPdfTool({ preset }: { preset?: ToolPreset }) {
  const initialSource = presetString(preset, "source", ["text", "markdown", "html"] as const) ?? "text";
  const [source, setSource] = useState<Source>(initialSource);
  const [content, setContent] = useState(SAMPLES[initialSource]);
  const [title, setTitle] = useState("");
  const [size, setSize] = useState(11);
  const [font, setFont] = useState<StampFont>("Helvetica");
  const [paper, setPaper] = useState<"letter" | "a4">("letter");
  const [margin, setMargin] = useState(54);
  const [pageNumbers, setPageNumbers] = useState(true);
  const [busy, setBusy] = useState(false);
  const [sanitizedHtml, setSanitizedHtml] = useState("");
  const printRef = useRef<HTMLIFrameElement | null>(null);

  useTextHandoff((t) => setContent(t));

  useEffect(() => {
    if (source === "text") return;
    let active = true;
    const raw = source === "markdown" ? (marked.parse(content, { gfm: true, async: false }) as string) : content;
    const clean = DOMPurify.sanitize(raw, {
      FORBID_TAGS: ["style", "form", "input", "iframe", "object", "embed"],
      FORBID_ATTR: ["style"],
    }).replace(/<img[^>]+src="(?!data:)[^"]*"[^>]*>/gi, "");
    if (active) setSanitizedHtml(clean);
    return () => {
      active = false;
    };
  }, [content, source]);

  const bodyHtml =
    source === "text"
      ? `<pre style="font:inherit;white-space:pre-wrap;background:none;padding:0">${content.replace(/[&<]/g, (c) => (c === "&" ? "&amp;" : "&lt;"))}</pre>`
      : sanitizedHtml;

  const docHtml = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:"><title>${(title || "Document").replace(/</g, "&lt;")}</title><style>@page{size:${paper === "a4" ? "A4" : "letter"}}@page{margin:18mm}body{font:12pt/1.55 Georgia,"Times New Roman",serif;color:#111;max-width:720px;margin:0 auto}h1,h2,h3{font-family:Helvetica,Arial,sans-serif;line-height:1.2}code,pre{font-family:ui-monospace,Menlo,monospace;font-size:10pt}pre{background:#f4f4f4;padding:10px;white-space:pre-wrap}table{border-collapse:collapse}td,th{border:1px solid #bbb;padding:4px 8px}img{max-width:100%}blockquote{border-left:3px solid #999;margin:0;padding-left:12px;color:#444}</style></head><body>${title ? `<h1>${title.replace(/</g, "&lt;")}</h1>` : ""}${bodyHtml}</body></html>`;

  useToolStatus(
    source === "text"
      ? `${content.split("\n").length} lines · built-in PDF fonts (Latin characters)`
      : "Use Print → Save as PDF. Your browser renders it, so every language and emoji works.",
  );

  const exportPdf = async () => {
    setBusy(true);
    try {
      const res = await textToPdf(content, { size, font, paper, margin, lineHeight: 1.45, title, pageNumbers });
      downloadBlob(pdfBlob(res.bytes), `${(title || "document").replace(/[^\w-]+/g, "-").toLowerCase()}.pdf`);
      toast(
        res.replaced
          ? `${res.pages} pages · ${res.replaced} character(s) the built-in fonts can’t draw became “?”, use Print for other scripts`
          : `${res.pages} page${res.pages === 1 ? "" : "s"} saved`,
        res.replaced ? "info" : "success",
        5000,
      );
    } finally {
      setBusy(false);
    }
  };

  const panel = (
    <Fragment>
      <PanelSection title="Source">
        <SegmentedControl
          label="Source"
          value={source}
          onChange={(next) => (setSource(next), setContent(SAMPLES[next]))}
          options={[
            { value: "text", label: "Text" },
            { value: "markdown", label: "Markdown" },
            { value: "html", label: "HTML" },
          ]}
        />
        <Field label="Title (optional)">{(id) => <Input id={id} value={title} onChange={(e) => setTitle(e.target.value)} />}</Field>
        <SegmentedControl
          label="Paper"
          size="xs"
          value={paper}
          onChange={setPaper}
          options={[
            { value: "letter", label: "Letter" },
            { value: "a4", label: "A4" },
          ]}
        />
      </PanelSection>
      {source === "text" && (
        <PanelSection title="PDF layout">
          <SegmentedControl
            label="Font"
            size="xs"
            value={font}
            onChange={setFont}
            options={[
              { value: "Helvetica", label: "Sans" },
              { value: "Times", label: "Serif" },
              { value: "Courier", label: "Mono" },
            ]}
          />
          <Slider label="Font size" min={7} max={24} value={size} onChange={setSize} format={(v) => `${v} pt`} />
          <Slider label="Margins" min={18} max={108} value={margin} onChange={setMargin} format={(v) => `${(v / 72).toFixed(2)} in`} />
          <Checkbox label="Page numbers" checked={pageNumbers} onChange={setPageNumbers} />
        </PanelSection>
      )}
    </Fragment>
  );

  return (
    <ToolLayout panel={panel} panelTitle="Text to PDF">
      <ToolActions>
        <Button
          icon={Printer}
          onClick={() => {
            const frame = printRef.current;
            if (frame) {
              frame.srcdoc = docHtml;
              frame.onload = () => frame.contentWindow?.print();
            }
          }}
        >
          Print / Save as PDF
        </Button>
        {source === "text" && (
          <Button variant="primary" icon={Download} loading={busy} onClick={() => void exportPdf()}>
            Download PDF
          </Button>
        )}
      </ToolActions>

      <div className="grid h-full min-h-0 gap-3 p-3 lg:grid-cols-2">
        <Textarea aria-label={`${source} input`} value={content} onChange={(e) => setContent(e.target.value)} mono={source !== "text"} className="h-full min-h-[300px]" />
        {source !== "text" ? (
          <iframe title="Print preview" sandbox="" srcDoc={docHtml} className="card h-full min-h-[300px] w-full bg-white p-0" />
        ) : (
          <div className="card overflow-auto bg-white p-8 font-serif text-[13px] whitespace-pre-wrap text-[#111]">
            {title && <h2 className="mb-3 text-xl font-bold">{title}</h2>}
            {content}
          </div>
        )}
      </div>

      <iframe ref={printRef} title="Print" aria-hidden tabIndex={-1} className="pointer-events-none fixed -left-[9999px] h-0 w-0 opacity-0" />
    </ToolLayout>
  );
}
