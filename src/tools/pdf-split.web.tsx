"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { Download, Scissors, X } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ErrorNotice } from "@/components/tool/kit/display";
import { FileDropZone } from "@/components/tool/kit/files";
import { Field, Input } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { NumberInput } from "@/components/tool/kit/number-input";
import { PanelSection } from "@/components/tool/kit/panel";
import { ProgressCard } from "@/components/tool/kit/progress";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { toast } from "@/components/tool/kit/toast";
import { cn } from "@/lib/utils";
import { Button as ShadcnButton } from "@/components/ui/button";
import { useSinglePdf } from "@/components/tool/pdf-kit";
import { presetString, type ToolPreset } from "@/lib/design/helpers";
import { COMMON_ERRORS, baseName, buildZip, describeError, downloadBlob, formatBytes } from "@/lib/files/helpers";
import { pdfBlob, pdfOps } from "@/lib/pdf/ops";
import { formatRanges, parseRanges } from "@/lib/pdf/ranges";
import { ThumbnailCache } from "@/lib/pdf/render";
import { isAbortError } from "@/lib/workers/client";

type SplitMode = "extract" | "remove" | "ranges" | "every" | "chunks";

function PageThumb({
  doc,
  index,
  cache,
  selected,
  onToggle,
}: {
  doc: PDFDocumentProxy;
  index: number;
  cache: ThumbnailCache;
  selected: boolean;
  onToggle: (shiftKey: boolean) => void;
}) {
  const [url, setUrl] = useState<string | undefined>(() => cache.get(`${index}`));
  const ref = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (url || !ref.current) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          obs.disconnect();
          void cache.load(`${index}`, doc, index, 0).then(setUrl);
        }
      },
      { rootMargin: "300px" },
    );
    obs.observe(ref.current);
    return () => obs.disconnect();
  }, [url, cache, doc, index]);

  return (
    <ShadcnButton
      ref={ref}
      type="button"
      variant="ghost"
      aria-pressed={selected}
      aria-label={`Page ${index + 1}`}
      onClick={(e) => onToggle(e.shiftKey)}
      className={cn("flex h-auto flex-col items-center gap-1 rounded-md p-1.5 font-normal", selected ? "bg-primary/10 hover:bg-primary/15" : "hover:bg-accent")}
    >
      <span
        className={cn(
          "block aspect-[3/4] w-full overflow-hidden rounded-sm bg-white ring-1",
          selected ? "ring-2 ring-primary" : "ring-black/20",
        )}
      >
        {url && <img src={url} alt="" className="size-full object-contain" />}
      </span>
      <span className="text-2xs text-secondary">{index + 1}</span>
    </ShadcnButton>
  );
}

export default function PdfSplitTool({
  initial,
  preset,
}: {
  initial?: { files?: File[] };
  preset?: ToolPreset;
}) {
  const pdf = useSinglePdf(initial);
  const [mode, setMode] = useState<SplitMode>(
    presetString(preset, "mode", ["extract", "remove", "ranges", "every", "chunks"] as const) ?? "extract",
  );
  const [rangesInput, setRangesInput] = useState("1-2, 3-");
  const [chunkSize, setChunkSize] = useState(2);
  const [selected, setSelected] = useState<Set<number>>(() => new Set());
  const [pickText, setPickText] = useState("");
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const ctrlRef = useRef<AbortController | null>(null);
  const lastClickedRef = useRef<number | null>(null);
  const typingRef = useRef(false);

  useEffect(() => {
    if (!typingRef.current) setPickText(formatRanges([...selected]));
  }, [selected]);

  const cache = useMemo(() => new ThumbnailCache(140), [pdf.doc]);
  useEffect(() => () => cache.dispose(), [cache]);

  const pageCount = pdf.pageCount;

  const plan = useMemo(() => {
    if (!pageCount) return { groups: [] as number[][], error: null as string | null };
    try {
      if (mode === "extract") {
        return {
          groups: selected.size ? [[...selected].sort((a, b) => a - b)] : [],
          error: null,
        };
      }
      if (mode === "remove") {
        const kept = Array.from({ length: pageCount }, (_, i) => i).filter((i) => !selected.has(i));
        return selected.size && kept.length
          ? { groups: [kept], error: null }
          : { groups: [], error: selected.size ? "You can’t remove every page." : null };
      }
      if (mode === "every") {
        return {
          groups: Array.from({ length: pageCount }, (_, i) => [i]),
          error: null,
        };
      }
      if (mode === "chunks") {
        const size = Math.max(1, Math.floor(chunkSize));
        return {
          groups: Array.from({ length: Math.ceil(pageCount / size) }, (_, gIdx) =>
            Array.from({ length: Math.min(size, pageCount - gIdx * size) }, (_, offset) => gIdx * size + offset),
          ),
          error: null,
        };
      }
      return { groups: parseRanges(rangesInput, pageCount), error: null };
    } catch (err) {
      return { groups: [], error: (err as Error).message };
    }
  }, [mode, pageCount, selected, chunkSize, rangesInput]);

  const splitPdf = async () => {
    if (!pdf.file || !plan.groups.length) return;
    ctrlRef.current = new AbortController();
    const jobs = plan.groups.map((group) => ({
      sources: [pdf.file!],
      pages: group.map((pageIndex, idx) => ({ key: `${pageIndex}-${idx}`, src: 0, index: pageIndex, rotate: 0 })),
    }));
    setProgress({ done: 0, total: jobs.length });
    try {
      const outputs = await pdfOps.call<Uint8Array[]>(
        "assembleMany",
        { jobs },
        { signal: ctrlRef.current.signal, onProgress: setProgress },
      );
      const name = baseName(pdf.file.name);
      if (outputs.length === 1) {
        downloadBlob(
          pdfBlob(outputs[0]),
          mode === "remove"
            ? `${name}-edited.pdf`
            : `${name}-pages-${formatRanges(plan.groups[0]).replace(/[, ]+/g, "_")}.pdf`,
        );
      } else {
        const padLen = String(outputs.length).length;
        const zip = await buildZip(
          outputs.map((data, idx) => ({
            name: `${name}-${String(idx + 1).padStart(padLen, "0")}-p${formatRanges(plan.groups[idx]).replace(/[, ]+/g, "_")}.pdf`,
            data,
          })),
        );
        downloadBlob(zip, `${name}-split.zip`);
      }
      toast(`Created ${outputs.length} PDF${outputs.length === 1 ? "" : "s"}`);
    } catch (err) {
      if (!isAbortError(err)) pdf.setError(describeError(err, COMMON_ERRORS.pdfExport));
    } finally {
      setProgress(null);
    }
  };

  useToolStatus(
    progress
      ? { text: `Splitting… ${progress.done}/${progress.total}`, tone: "busy" }
      : pdf.file
        ? `${pageCount} pages · ${plan.groups.length} output file${plan.groups.length === 1 ? "" : "s"}`
        : "Open a PDF to split",
  );

  if (!pdf.doc || !pdf.file) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6">
        <FileDropZone
          onFiles={(files) => pdf.open(files[0])}
          accept=".pdf,application/pdf"
          title="Drop a PDF to split"
          hint="Extract pages, split by ranges, every page, or every N pages"
          icon={Scissors}
          className="w-full max-w-xl"
        />
        {pdf.loading && <p className="text-sm text-muted">Opening…</p>}
        {pdf.error && <ErrorNotice error={pdf.error} className="w-full max-w-xl" />}
      </div>
    );
  }

  const panel = (
    <>
      <PanelSection title="Split mode">
        <SegmentedControl
          label="Split mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: "extract", label: "Pick" },
            { value: "remove", label: "Remove" },
            { value: "ranges", label: "Ranges" },
            { value: "every", label: "Each" },
            { value: "chunks", label: "Every N" },
          ]}
        />
        {(mode === "extract" || mode === "remove") && (
          <>
            <p className="text-xs text-muted">
              {mode === "remove"
                ? "Click the pages to delete (Shift-click for a range). The rest are saved as one PDF."
                : "Click pages to pick them (Shift-click for a range). They are extracted into one PDF."}
            </p>
            <Field label="Or type pages">
              {(id) => (
                <Input
                  id={id}
                  placeholder="e.g. 1-3, 7"
                  value={pickText}
                  onChange={(e) => {
                    setPickText(e.target.value);
                    try {
                      setSelected(new Set(parseRanges(e.target.value, pageCount).flat()));
                    } catch {
                      // ignore while typing
                    }
                  }}
                  onFocus={() => {
                    typingRef.current = true;
                  }}
                  onBlur={() => {
                    typingRef.current = false;
                    setPickText(formatRanges([...selected]));
                  }}
                  className="font-mono"
                />
              )}
            </Field>
            <div className="flex gap-2 text-xs">
              <ShadcnButton
                type="button"
                variant="link"
                size="xs"
                className="h-auto p-0 text-primary"
                onClick={() => setSelected(new Set(Array.from({ length: pageCount }, (_, i) => i)))}
              >
                All
              </ShadcnButton>
              <ShadcnButton
                type="button"
                variant="link"
                size="xs"
                className="h-auto p-0 text-primary"
                onClick={() => setSelected(new Set())}
              >
                None
              </ShadcnButton>
              <ShadcnButton
                type="button"
                variant="link"
                size="xs"
                className="h-auto p-0 text-primary"
                onClick={() =>
                  setSelected(new Set(Array.from({ length: pageCount }, (_, i) => i).filter((i) => i % 2 === 0)))
                }
              >
                Odd
              </ShadcnButton>
              <ShadcnButton
                type="button"
                variant="link"
                size="xs"
                className="h-auto p-0 text-primary"
                onClick={() =>
                  setSelected(new Set(Array.from({ length: pageCount }, (_, i) => i).filter((i) => i % 2 === 1)))
                }
              >
                Even
              </ShadcnButton>
            </div>
          </>
        )}
        {mode === "ranges" && (
          <Field label="Ranges (one file each)" hint="e.g. 1-3, 4-6, 7- (open-ended)">
            {(id) => <Input id={id} value={rangesInput} onChange={(e) => setRangesInput(e.target.value)} className="font-mono" />}
          </Field>
        )}
        {mode === "chunks" && (
          <Field label="Pages per file">
            {(id) => <NumberInput id={id} value={chunkSize} min={1} max={pageCount} onChange={setChunkSize} />}
          </Field>
        )}
        {plan.error && <p className="text-xs text-danger">{plan.error}</p>}
      </PanelSection>

      <PanelSection title="Output">
        {plan.groups.length === 0 ? (
          <p className="text-xs text-muted">No pages chosen yet.</p>
        ) : (
          <ul className="flex max-h-60 flex-col gap-0.5 overflow-y-auto font-mono text-xs">
            {plan.groups.slice(0, 200).map((group, idx) => (
              <li key={idx} className="flex justify-between text-secondary">
                <span>File {idx + 1}</span>
                <span className="text-muted">pages {formatRanges(group)}</span>
              </li>
            ))}
          </ul>
        )}
        {plan.groups.length > 1 && <p className="text-2xs text-muted">Multiple files download as a ZIP.</p>}
      </PanelSection>
    </>
  );

  return (
    <ToolLayout panel={panel} panelTitle="Split">
      <ToolActions>
        <Button size="sm" variant="ghost" icon={X} onClick={pdf.close}>
          Close
        </Button>
        <Button variant="primary" icon={Download} disabled={!plan.groups.length || !!progress} onClick={splitPdf}>
          {mode === "extract"
            ? "Extract"
            : mode === "remove"
              ? `Remove ${selected.size} page${selected.size === 1 ? "" : "s"}`
              : "Split"}
        </Button>
      </ToolActions>

      <div className="flex flex-col gap-3 p-4">
        <p className="text-sm">
          <span className="font-medium">{pdf.file.name}</span>{" "}
          <span className="text-muted">
            · {pageCount} pages · {formatBytes(pdf.file.size)}
          </span>
        </p>
        {pdf.error && <ErrorNotice error={pdf.error} onDismiss={() => pdf.setError(null)} />}
        {progress && (
          <ProgressCard
            title="Splitting PDF"
            progress={progress}
            onCancel={() => ctrlRef.current?.abort()}
            className="max-w-none"
          />
        )}
        <div className="grid gap-2" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(104px, 1fr))" }}>
          {Array.from({ length: pageCount }, (_, idx) => (
            <PageThumb
              key={idx}
              doc={pdf.doc!}
              index={idx}
              cache={cache}
              selected={
                mode === "extract" || mode === "remove"
                  ? selected.has(idx)
                  : plan.groups.some((group) => group.includes(idx))
              }
              onToggle={(shiftKey) => {
                if (mode !== "extract" && mode !== "remove") return;
                setSelected((prev) => {
                  const next = new Set(prev);
                  if (shiftKey && lastClickedRef.current !== null) {
                    const [a, b] =
                      lastClickedRef.current < idx
                        ? [lastClickedRef.current, idx]
                        : [idx, lastClickedRef.current];
                    for (let i = a; i <= b; i++) next.add(i);
                  } else if (next.has(idx)) {
                    next.delete(idx);
                  } else {
                    next.add(idx);
                  }
                  lastClickedRef.current = idx;
                  return next;
                });
              }}
            />
          ))}
        </div>
      </div>
    </ToolLayout>
  );
}
