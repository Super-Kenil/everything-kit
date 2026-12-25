"use client";

import { useEffect, useRef, useState } from "react";
import { Download, FileText, X } from "lucide-react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ErrorNotice, Notice, type ErrorInfo } from "@/components/tool/kit/display";
import { FileDropZone } from "@/components/tool/kit/files";
import { ProgressBar } from "@/components/tool/kit/progress";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { Textarea } from "@/components/ui/textarea";
import { openPdf } from "@/lib/pdf";
import { baseName, downloadText } from "@/lib/text/helpers";
import { pdfErrorInfo } from "@/lib/text/pdf-text";
import { useIncomingFiles } from "@/lib/use-files";

type TextItemLike = { str: string; transform: number[]; width: number; hasEOL?: boolean };

function extractPageText(items: TextItemLike[]): string {
  let out = "";
  let prevY: number | null = null;
  let prevRight = 0;
  for (const item of items) {
    const y = item.transform[5];
    const x = item.transform[4];
    const h = Math.hypot(item.transform[0], item.transform[1]) || 10;
    if (prevY !== null && Math.abs(y - prevY) > 0.5 * h) {
      out += Math.abs(y - prevY) > 1.8 * h ? "\n\n" : "\n";
    } else if (prevY !== null && x - prevRight > 0.2 * h && !out.endsWith(" ")) {
      out += " ";
    }
    out += item.str;
    if (item.hasEOL) out += "\n";
    prevY = y;
    prevRight = x + item.width;
  }
  return out.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

export default function PdfToTextTool() {
  const [file, setFile] = useState<File | null>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [error, setError] = useState<ErrorInfo | null>(null);
  const [pages, setPages] = useState<string[] | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [pageMarks, setPageMarks] = useState(true);
  const docRef = useRef<PDFDocumentProxy | null>(null);

  const openFile = async (f: File) => {
    setError(null);
    setPages(null);
    try {
      const next = await openPdf(await f.arrayBuffer());
      docRef.current?.loadingTask.destroy();
      docRef.current = next;
      setDoc(next);
      setFile(f);
    } catch (e) {
      setError(pdfErrorInfo(e));
    }
  };

  const closeFile = () => {
    docRef.current?.loadingTask.destroy();
    docRef.current = null;
    setDoc(null);
    setFile(null);
    setPages(null);
    setProgress(null);
  };

  useIncomingFiles((files) => {
    if (files[0]) void openFile(files[0]);
  });

  useEffect(() => () => void docRef.current?.loadingTask.destroy(), []);

  useEffect(() => {
    if (!doc) {
      setPages(null);
      return;
    }
    let active = true;
    (async () => {
      const out: string[] = [];
      for (let i = 1; i <= doc.numPages && active; i++) {
        setProgress({ done: i - 1, total: doc.numPages });
        const page = await doc.getPage(i);
        const content = await page.getTextContent();
        const textItems = content.items.filter((x): x is Extract<(typeof content.items)[number], { str: string }> => "str" in x);
        out.push(extractPageText(textItems));
        page.cleanup();
      }
      if (active) {
        setPages(out);
        setProgress(null);
      }
    })().catch(() => {
      if (active) setProgress(null);
    });
    return () => {
      active = false;
    };
  }, [doc]);

  const text = pages ? pages.map((p, i) => (pageMarks ? `--- Page ${i + 1} ---\n${p}` : p)).join("\n\n") : "";
  const emptyPages = pages ? pages.filter((p) => !p.trim()).length : 0;
  const wordCount = text.split(/\s+/).filter(Boolean).length;

  useToolStatus(
    progress
      ? { text: `Reading page ${progress.done + 1} of ${progress.total}`, tone: "busy" }
      : pages
        ? `${pages.length} pages · ${wordCount.toLocaleString()} words`
        : "Open a PDF",
  );

  if (!doc || !file) {
    return (
      <ToolPage>
        <FileDropZone
          onFiles={(files) => files[0] && void openFile(files[0])}
          accept=".pdf,application/pdf"
          title="Drop a PDF"
          hint="Extracts the text layer from every page as plain text."
          icon={FileText}
        />
        {error && <ErrorNotice error={error} />}
      </ToolPage>
    );
  }

  return (
    <ToolPage wide>
      <ToolActions>
        <Button size="sm" variant="ghost" icon={X} onClick={closeFile}>
          Close
        </Button>
        <CopyButton text={text} disabled={!pages} />
        <Button variant="primary" icon={Download} disabled={!pages} onClick={() => downloadText(text, `${baseName(file.name)}.txt`)}>
          Download .txt
        </Button>
      </ToolActions>

      {progress && <ProgressBar value={progress.done / progress.total} label="Extracting text" />}

      {pages && emptyPages === pages.length && (
        <Notice tone="warning" title="No text found">
          This looks like a scanned PDF, its pages are images. Text recognition (OCR) isn't available in this browser-only app.
        </Notice>
      )}
      {pages && emptyPages > 0 && emptyPages < pages.length && (
        <Notice tone="info">
          {emptyPages} page{emptyPages === 1 ? " has" : "s have"} no text layer (probably scanned images).
        </Notice>
      )}

      <div className="flex items-center gap-4">
        <Checkbox label="Mark page breaks" checked={pageMarks} onChange={setPageMarks} />
      </div>
      <Textarea aria-label="Extracted text" readOnly value={text} className="card h-[65vh] w-full resize-none p-4 font-mono text-[13px] leading-relaxed" />
    </ToolPage>
  );
}
