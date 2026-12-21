"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Files, Plus } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ErrorNotice } from "@/components/tool/kit/display";
import { FileDropZone, useDropTarget, useFilePicker } from "@/components/tool/kit/files";
import { Input } from "@/components/tool/kit/inputs";
import { ProgressCard } from "@/components/tool/kit/progress";
import { ReorderList } from "@/components/tool/kit/reorder-list";
import { toast } from "@/components/tool/kit/toast";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { COMMON_ERRORS, describeError, downloadBlob, formatBytes, type ErrorInfo } from "@/lib/files/helpers";
import { pdfBlob, pdfErrorInfo, pdfOps } from "@/lib/pdf/ops";
import { parseRanges } from "@/lib/pdf/ranges";
import { isAbortError } from "@/lib/workers/client";

type MergeItem = {
  id: string;
  file: File;
  pages: number | null;
  range: string;
  error?: string;
};

export default function PdfMergeTool({ initial }: { initial?: { files?: File[] } }) {
  const [items, setItems] = useState<MergeItem[]>([]);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<ErrorInfo | null>(null);
  const ctrlRef = useRef<AbortController | null>(null);
  const loadedInitial = useRef(false);

  const addFiles = (incoming: File[]) => {
    const pdfs = incoming.filter((f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name));
    if (pdfs.length < incoming.length) {
      toast("Only PDF files can be merged here. Use PDF Studio to add images.", "info");
    }
    const next: MergeItem[] = pdfs.map((file) => ({
      id: Math.random().toString(36).slice(2),
      file,
      pages: null,
      range: "",
    }));
    setItems((prev) => [...prev, ...next]);
    for (const item of next) {
      pdfOps.call<{ pageCount: number }>("info", { file: item.file }).then(
        (info) =>
          setItems((prev) =>
            prev.map((x) => (x.id === item.id ? { ...x, pages: info.pageCount } : x)),
          ),
        (err) =>
          setItems((prev) =>
            prev.map((x) => (x.id === item.id ? { ...x, error: pdfErrorInfo(err).title } : x)),
          ),
      );
    }
  };

  useEffect(() => {
    if (!loadedInitial.current && initial?.files?.length) {
      loadedInitial.current = true;
      addFiles(initial.files);
    }
  }, [initial]);

  const { open, input } = useFilePicker({
    accept: ".pdf,application/pdf",
    multiple: true,
    onFiles: addFiles,
  });
  const { over, handlers } = useDropTarget(addFiles);

  const readyItems = items.filter((item) => item.pages && !item.error);
  const totalPages = readyItems.reduce((sum, item) => {
    try {
      return sum + (item.range.trim() ? parseRanges(item.range, item.pages!).flat().length : item.pages!);
    } catch {
      return sum;
    }
  }, 0);

  const mergeAll = async () => {
    setError(null);
    const pages: Array<{ key: string; src: number; index: number; rotate: number }> = [];
    try {
      readyItems.forEach((item, srcIdx) => {
        const list = item.range.trim()
          ? parseRanges(item.range, item.pages!).flat()
          : Array.from({ length: item.pages! }, (_, i) => i);
        list.forEach((index) => {
          pages.push({ key: `${srcIdx}-${index}-${pages.length}`, src: srcIdx, index, rotate: 0 });
        });
      });
    } catch (err) {
      setError({
        title: "A page range is invalid.",
        reason: (err as Error).message,
        action: "Fix the range or leave it empty to include all pages.",
      });
      return;
    }

    ctrlRef.current = new AbortController();
    setProgress({ done: 0, total: pages.length });
    try {
      const bytes = await pdfOps.call<Uint8Array>(
        "assemble",
        { sources: readyItems.map((i) => i.file), pages },
        { signal: ctrlRef.current.signal, onProgress: setProgress },
      );
      downloadBlob(pdfBlob(bytes), "merged.pdf");
      toast(`Merged ${readyItems.length} files into ${pages.length} pages (${formatBytes(bytes.byteLength)})`);
    } catch (err) {
      if (!isAbortError(err)) setError(describeError(err, COMMON_ERRORS.pdfExport));
    } finally {
      setProgress(null);
    }
  };

  useToolStatus(
    progress
      ? { text: `Merging… ${progress.done}/${progress.total}`, tone: "busy" }
      : items.length
        ? `${readyItems.length} PDFs · ${totalPages} pages`
        : "Add PDFs to merge",
  );

  return (
    <div {...handlers} className={over ? "h-full ring-2 ring-accent ring-inset" : "h-full"}>
      <ToolPage>
        {input}
        <ToolActions>
          <Button size="sm" variant="ghost" icon={Plus} onClick={open}>
            Add PDFs
          </Button>
          <Button variant="primary" icon={Download} disabled={readyItems.length < 1 || !!progress} onClick={mergeAll}>
            Merge {readyItems.length > 1 ? `${readyItems.length} files` : ""}
          </Button>
        </ToolActions>

        {items.length ? (
          <>
            <ReorderList
              label="Files to merge"
              items={items}
              setItems={setItems}
              keyOf={(item) => item.id}
              render={(item) => (
                <div className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-primary">{item.file.name}</p>
                    <p className="text-2xs text-muted">
                      {item.error ? (
                        <span className="text-danger">{item.error}</span>
                      ) : item.pages === null ? (
                        "Reading…"
                      ) : (
                        `${item.pages} pages · ${formatBytes(item.file.size)}`
                      )}
                    </p>
                  </div>
                  {item.pages && !item.error && (
                    <Input
                      aria-label={`Page range for ${item.file.name}`}
                      placeholder={`All (1-${item.pages})`}
                      value={item.range}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((x) => (x.id === item.id ? { ...x, range: e.target.value } : x)),
                        )
                      }
                      className="w-32 font-mono text-xs"
                    />
                  )}
                </div>
              )}
            />
            <p className="text-xs text-muted">
              Output: {totalPages} pages. Files are combined on this device; nothing is uploaded.
            </p>
          </>
        ) : (
          <FileDropZone
            onFiles={addFiles}
            multiple
            accept=".pdf,application/pdf"
            title="Drop PDFs to merge"
            hint="Drag to set the order. Optionally choose page ranges per file."
            icon={Files}
          />
        )}

        {error && <ErrorNotice error={error} onDismiss={() => setError(null)} />}
        {progress && (
          <ProgressCard
            title="Merging PDFs"
            progress={progress}
            onCancel={() => ctrlRef.current?.abort()}
            className="max-w-none"
          />
        )}
      </ToolPage>
    </div>
  );
}
