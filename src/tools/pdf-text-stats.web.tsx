"use client";

import { useEffect, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { Download, FileText, X } from "lucide-react";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ErrorNotice, MiniTable } from "@/components/tool/kit/display";
import { FileDropZone } from "@/components/tool/kit/files";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { useSinglePdf } from "@/components/tool/pdf-kit";
import { presetString } from "@/lib/design/helpers";
import { baseName } from "@/lib/files";
import { downloadText } from "@/lib/files/helpers";

interface PageStats {
  lines: Array<{ text: string; size: number }>;
  words: number;
  chars: number;
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch] ?? ch);

async function readAllPages(doc: PDFDocumentProxy, onPage: (n: number) => void): Promise<PageStats[]> {
  const out: PageStats[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    onPage(p);
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const lines: Array<{ text: string; size: number }> = [];
    let current: { text: string; size: number } | null = null;
    let lastY: number | null = null;
    for (const item of content.items) {
      if (!("str" in item)) continue;
      const y = Math.round(item.transform[5]);
      const size = Math.round(Math.hypot(item.transform[2], item.transform[3]));
      if (current && lastY !== null && Math.abs(y - lastY) <= 2 && !item.hasEOL) {
        current.text += item.str;
      } else {
        if (current && current.text.trim()) lines.push(current);
        current = { text: item.str, size };
      }
      if (item.hasEOL && current) {
        if (current.text.trim()) lines.push(current);
        current = null;
      }
      lastY = y;
    }
    if (current && current.text.trim()) lines.push(current);
    const full = lines.map((l) => l.text).join(" ");
    out.push({
      lines,
      words: (full.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length,
      chars: full.replace(/\s/g, "").length,
    });
  }
  return out;
}

export function pagesToHtml(pages: PageStats[], title: string): string {
  const sizes = pages.flatMap((p) => p.lines.map((l) => l.size)).sort((a, b) => a - b);
  const bodySize = sizes[Math.floor(sizes.length / 2)] ?? 12;
  const sections = pages.map((p, idx) => {
    const blocks: string[] = [];
    let para: string[] = [];
    const flushPara = () => {
      if (para.length) {
        blocks.push(`<p>${escapeHtml(para.join(" ").replace(/-\s+(?=\p{Ll})/gu, ""))}</p>`);
        para = [];
      }
    };
    for (const line of p.lines) {
      const t = line.text.trim();
      if (line.size >= 1.5 * bodySize) {
        flushPara();
        blocks.push(`<h2>${escapeHtml(t)}</h2>`);
      } else if (line.size >= 1.18 * bodySize) {
        flushPara();
        blocks.push(`<h3>${escapeHtml(t)}</h3>`);
      } else if (/^([•▪◦\-–*]|\d+[.)])\s/.test(t)) {
        flushPara();
        blocks.push(`<p class="li">${escapeHtml(t)}</p>`);
      } else {
        para.push(t);
      }
    }
    flushPara();
    return `<section id="page-${idx + 1}" data-page="${idx + 1}">\n${blocks.join("\n")}\n</section>`;
  });
  return `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>body{max-width:760px;margin:40px auto;padding:0 20px;font:16px/1.6 system-ui,sans-serif}section{border-bottom:1px dashed #ccc;padding-bottom:24px;margin-bottom:24px}.li{margin-left:1.5em}</style></head><body>\n${sections.join("\n")}\n</body></html>\n`;
}

export default function PdfTextStatsTool({
  initial,
  preset,
}: {
  initial?: { files?: File[] };
  preset?: Record<string, unknown>;
}) {
  const mode = presetString(preset, "mode", ["stats", "html"] as const) ?? "stats";
  const pdf = useSinglePdf(initial);
  const [pages, setPages] = useState<PageStats[] | null>(null);
  const [readingPage, setReadingPage] = useState(0);

  useEffect(() => {
    if (!pdf.doc) {
      setPages(null);
      return;
    }
    let alive = true;
    readAllPages(pdf.doc, (n) => alive && setReadingPage(n)).then((res) => {
      if (alive) setPages(res);
    });
    return () => {
      alive = false;
    };
  }, [pdf.doc]);

  const totalWords = pages?.reduce((acc, p) => acc + p.words, 0) ?? 0;
  const totalChars = pages?.reduce((acc, p) => acc + p.chars, 0) ?? 0;
  const html = pages && pdf.file ? pagesToHtml(pages, baseName(pdf.file.name)) : "";

  useToolStatus(
    pages
      ? `${totalWords.toLocaleString()} words · ${pages.length} pages`
      : pdf.doc
        ? `Reading page ${readingPage} of ${pdf.pageCount}…`
        : "Open a PDF",
  );

  if (!pdf.doc) {
    return (
      <ToolPage>
        <FileDropZone
          onFiles={(files) => files[0] && void pdf.open(files[0])}
          accept=".pdf,application/pdf"
          title="Drop a PDF"
          hint={
            mode === "html"
              ? "Converts the text layer to clean HTML. Scanned PDFs have no text."
              : "Counts words, characters and reading time from the text layer."
          }
          icon={FileText}
        />
        {pdf.error && <ErrorNotice error={pdf.error} />}
      </ToolPage>
    );
  }

  const noText = pages && totalWords === 0;

  return (
    <ToolPage wide>
      <ToolActions>
        <Button variant="ghost" icon={X} onClick={() => pdf.close()}>
          Close
        </Button>
        {mode === "html" && pages && pdf.file && (
          <>
            <CopyButton text={html} label="Copy HTML" />
            <Button
              variant="primary"
              icon={Download}
              onClick={() => downloadText(html, `${baseName(pdf.file!.name)}.html`, "text/html")}
            >
              Download .html
            </Button>
          </>
        )}
      </ToolActions>
      {noText && (
        <p className="card p-4 font-bold">
          No text layer found, this looks like a scanned PDF. Text recognition (OCR) isn't available offline.
        </p>
      )}
      {pages && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              ["Words", totalWords.toLocaleString()],
              ["Characters (no spaces)", totalChars.toLocaleString()],
              ["Reading time", `${Math.max(1, Math.round(totalWords / 238))} min`],
              ["Speaking time", `${Math.max(1, Math.round(totalWords / 150))} min`],
              ["Pages", String(pages.length)],
              ["Words per page", pages.length ? Math.round(totalWords / pages.length).toLocaleString() : "0"],
              ["Lines", pages.reduce((acc, p) => acc + p.lines.length, 0).toLocaleString()],
              ["Pages without text", String(pages.filter((p) => !p.words).length)],
            ].map(([label, val], idx) => (
              <div key={label} className={idx < 3 ? "card card-accent p-3" : "card p-3"}>
                <span className="label">{label}</span>
                <p className="mt-1 text-[22px] font-black">{val}</p>
              </div>
            ))}
          </div>
          {mode === "html" ? (
            <section className="card flex flex-col gap-2 p-3">
              <span className="label">HTML preview (sanitized, no scripts)</span>
              <iframe
                title="HTML preview"
                sandbox=""
                srcDoc={html}
                className="h-[520px] w-full border border-border bg-white"
              />
            </section>
          ) : (
            <MiniTable
              caption="Per page"
              columns={["Page", "Words", "Characters"]}
              numeric={[0, 1, 2]}
              maxHeight={520}
              rows={pages.map((p, idx) => [String(idx + 1), p.words.toLocaleString(), p.chars.toLocaleString()])}
            />
          )}
        </>
      )}
    </ToolPage>
  );
}
