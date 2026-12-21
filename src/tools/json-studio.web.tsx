"use client";

import { memo, useMemo, useRef, useState } from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import {
  AlignLeft,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Download,
  FileJson,
  Minimize2,
  Wand2,
} from "lucide-react";
import { Button, CopyButton, IconButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { CodeEditor, type CodeEditorHandle } from "@/components/tool/kit/code-editor";
import { Stat } from "@/components/tool/kit/display";
import { useDropTarget, useFilePicker, useTextHandoff, readTextFile } from "@/components/tool/kit/files";
import { useAsync, useDebounced, useHotkey } from "@/components/tool/kit/hooks";
import { Field } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { PanelSection } from "@/components/tool/kit/panel";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Switch } from "@/components/tool/kit/switch";
import { Tabs } from "@/components/tool/kit/tabs";
import { toast } from "@/components/tool/kit/toast";
import { cn } from "@/lib/utils";
import { jsonWorker } from "@/lib/data/json-worker";
import { findRecords, parseJson, parseJsonLines, toTable, type jsonStats } from "@/lib/data/json-utils";
import { copyText, presetString } from "@/lib/design/helpers";
import { highlight } from "@/lib/dev/sql";
import { baseName } from "@/lib/files";
import { downloadText, formatBytes, formatNumber } from "@/lib/files/helpers";

type JsonView = "raw" | "tree" | "table" | "schema" | "yaml" | "csv";

function JsonTable({
  columns,
  rows,
  maxRows = 500,
  className,
  label,
}: {
  columns: string[];
  rows: Array<Record<string, unknown> | unknown[]>;
  maxRows?: number;
  className?: string;
  label: string;
}) {
  const slice = rows.slice(0, maxRows);
  return (
    <div className={cn("overflow-auto", className)}>
      <table className="w-max min-w-full border-separate border-spacing-0 text-xs" aria-label={label}>
        <thead className="sticky top-0 z-10">
          <tr>
            <th className="sticky left-0 z-20 border-r border-b border-subtle bg-solid-elevated px-2 py-1.5 text-right font-normal text-muted">
              #
            </th>
            {columns.map((col) => (
              <th
                key={col}
                scope="col"
                className="max-w-[320px] truncate border-b border-subtle bg-solid-elevated px-3 py-1.5 text-left font-medium text-secondary"
              >
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {slice.map((row, rowIdx) => (
            <tr key={rowIdx} className="hover:bg-hover/50">
              <td className="sticky left-0 border-r border-b border-subtle bg-solid px-2 py-1 text-right font-mono text-2xs text-muted tabular-nums">
                {rowIdx + 1}
              </td>
              {columns.map((col, colIdx) => {
                const val = Array.isArray(row) ? row[colIdx] : row[col];
                const text = val == null ? "" : typeof val === "object" ? JSON.stringify(val) : String(val);
                return (
                  <td
                    key={col}
                    title={text.length > 60 ? text : undefined}
                    className={cn(
                      "max-w-[320px] truncate border-b border-subtle px-3 py-1 font-mono text-[11.5px]",
                      typeof val === "number" ? "text-right text-[var(--syn-number)] tabular-nums" : "text-primary",
                      (val == null || text === "") && "text-disabled",
                    )}
                  >
                    {text === "" ? "-" : text}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > maxRows && (
        <p className="px-3 py-2 text-xs text-muted">
          Showing first {maxRows.toLocaleString()} of {rows.length.toLocaleString()} rows.
        </p>
      )}
    </div>
  );
}

function LeafValue({ value }: { value: unknown }) {
  if (value === null) return <span className="text-[var(--syn-keyword)]">null</span>;
  if (typeof value === "string") {
    return (
      <span className="break-all text-[var(--syn-string)]">
        {JSON.stringify(value.length > 2000 ? `${value.slice(0, 2000)}…` : value)}
      </span>
    );
  }
  if (typeof value === "number") return <span className="text-[var(--syn-number)]">{String(value)}</span>;
  if (typeof value === "boolean") return <span className="text-[var(--syn-keyword)]">{String(value)}</span>;
  return <span>{String(value)}</span>;
}

const JsonNode = memo(function JsonNodeInner({
  name,
  value,
  path,
  depth,
  defaultDepth,
  expandSignal,
  collapseSignal,
}: {
  name: string | number | null;
  value: unknown;
  path: string;
  depth: number;
  defaultDepth: number;
  expandSignal: number;
  collapseSignal: number;
}) {
  const isComposite = value !== null && typeof value === "object";
  const [open, setOpen] = useState(depth < defaultDepth);
  const [limit, setLimit] = useState(200);
  const [signals, setSignals] = useState({ e: expandSignal, c: collapseSignal });

  if (signals.e !== expandSignal || signals.c !== collapseSignal) {
    setSignals({ e: expandSignal, c: collapseSignal });
    if (signals.e !== expandSignal) setOpen(depth < 6);
    if (signals.c !== collapseSignal) setOpen(depth < 1);
  }

  const keyLabel =
    name === null ? null : (
      <ShadcnButton
        type="button"
        variant="ghost"
        size="xs"
        onClick={async () => {
          if (await copyText(path)) {
            toast(`Copied path ${path.length > 60 ? `${path.slice(0, 60)}…` : path}`);
          }
        }}
        title={`Copy path: ${path}`}
        className={cn(
          "h-auto min-w-0 rounded-sm px-1 py-0 font-mono text-xs font-normal",
          typeof name === "number" ? "text-muted" : "text-[var(--syn-key)]",
        )}
      >
        {typeof name === "number" ? name : JSON.stringify(name)}
      </ShadcnButton>
    );

  if (!isComposite) {
    return (
      <div className="flex gap-1.5 py-px pl-[18px]">
        {keyLabel}
        {keyLabel && <span className="text-muted">:</span>}
        <LeafValue value={value} />
      </div>
    );
  }

  const entries: Array<[string | number, unknown]> = Array.isArray(value)
    ? value.map((item, idx) => [idx, item])
    : Object.entries(value as Record<string, unknown>);
  const count = entries.length;
  const brackets = Array.isArray(value) ? ["[", "]"] : ["{", "}"];

  return (
    <div>
      <div className="flex items-center gap-1.5 py-px">
        <ShadcnButton
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-expanded={open}
          aria-label={open ? "Collapse" : "Expand"}
          onClick={() => setOpen(!open)}
          className="size-4 rounded-sm p-0 text-muted-foreground hover:text-foreground"
        >
          <ChevronRight className={cn("size-3 transition-transform", open && "rotate-90")} aria-hidden="true" />
        </ShadcnButton>
        {keyLabel}
        {keyLabel && <span className="text-muted">:</span>}
        <span className="text-muted">
          {brackets[0]}
          {!open && (
            <>
              <span className="mx-1 text-2xs">
                {count} {Array.isArray(value) ? (count === 1 ? "item" : "items") : count === 1 ? "key" : "keys"}
              </span>
              {brackets[1]}
            </>
          )}
        </span>
      </div>
      {open && (
        <div className="ml-[7px] border-l border-subtle pl-2.5">
          {entries.slice(0, limit).map(([k, v]) => (
            <JsonNode
              key={k}
              name={k}
              value={v}
              path={
                typeof k === "number"
                  ? `${path}[${k}]`
                  : /^[A-Za-z_$][\w$]*$/.test(k)
                    ? `${path}.${k}`
                    : `${path}[${JSON.stringify(k)}]`
              }
              depth={depth + 1}
              defaultDepth={defaultDepth}
              expandSignal={expandSignal}
              collapseSignal={collapseSignal}
            />
          ))}
          {count > limit && (
            <ShadcnButton
              type="button"
              variant="link"
              size="xs"
              onClick={() => setLimit(limit + 1000)}
              className="my-1 ml-[18px] h-auto p-0 text-xs text-primary"
            >
              Show {Math.min(1000, count - limit)} more of {count - limit} remaining
            </ShadcnButton>
          )}
        </div>
      )}
      {open && <div className="pl-[18px] text-muted">{brackets[1]}</div>}
    </div>
  );
});

function JsonTree({
  value,
  expandSignal,
  collapseSignal,
}: {
  value: unknown;
  expandSignal: number;
  collapseSignal: number;
}) {
  return (
    <div className="font-mono text-[12.5px] leading-[20px]" aria-label="JSON tree">
      <JsonNode
        name={null}
        value={value}
        path="$"
        depth={0}
        defaultDepth={2}
        expandSignal={expandSignal}
        collapseSignal={collapseSignal}
      />
    </div>
  );
}

const SAMPLE_JSON = `{
  "project": "Everything Kit",
  "version": 1.2,
  "local": true,
  "tags": ["privacy", "offline", "tools"],
  "owner": { "name": "Ada Lovelace", "email": "ada@example.com" },
  "items": [
    { "id": 1, "name": "Photo Editor", "category": "create", "rating": 4.8, "updated": "2026-09-01T10:00:00Z" },
    { "id": 2, "name": "PDF Studio", "category": "documents", "rating": 4.6, "updated": "2026-08-14T08:30:00Z" },
    { "id": 3, "name": "CSV Studio", "category": "data", "rating": null, "updated": "2026-07-22T17:45:00Z" }
  ]
}`;

type AnalyzeResult =
  | { ok: true; bytes: number; stats: ReturnType<typeof jsonStats> }
  | { ok: false; error: { line: number; column: number; message: string } };

type FormatResult =
  | { ok: true; text: string }
  | { ok: false; error: { line: number; column: number; message: string } };

type ExportResult = { ok: true; text: string } | { ok: false; error: unknown };

export default function JsonStudioTool({
  initial,
  preset,
}: {
  initial?: { files?: File[]; text?: string };
  preset?: Record<string, unknown>;
}) {
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("data.json");
  const [view, setView] = useState<JsonView>(
    presetString(preset, "view", ["raw", "tree", "table", "schema", "yaml", "csv"] as const) ?? "raw",
  );
  const [indentOpt, setIndentOpt] = useState<"2" | "4" | "tab">("2");
  const [sortKeys, setSortKeys] = useState(false);
  const [linesMode, setLinesMode] = useState(false);
  const [expandSig, setExpandSig] = useState(0);
  const [collapseSig, setCollapseSig] = useState(0);
  const editorRef = useRef<CodeEditorHandle>(null);

  const acceptText = (incoming: string, file?: File) => {
    setText(incoming);
    if (file) {
      setFileName(file.name);
      setLinesMode(/\.(jsonl|ndjson)$/i.test(file.name));
    }
  };
  useTextHandoff(initial, acceptText);

  const { open, input } = useFilePicker({
    accept: ".json,.jsonl,.ndjson,.geojson,application/json,text/plain",
    onFiles: async (files) => {
      if (!files[0]) return;
      const content = await readTextFile(files[0]);
      if (content !== null) acceptText(content, files[0]);
    },
  });

  const { over, handlers } = useDropTarget(async (files) => {
    if (!files[0]) return;
    const content = await readTextFile(files[0]);
    if (content !== null) acceptText(content, files[0]);
  });

  useHotkey("mod+o", open);

  const debounced = useDebounced(text, text.length > 200_000 ? 400 : 150);
  const analysis = useAsync<AnalyzeResult | null>(
    debounced.trim()
      ? (signal) =>
          jsonWorker.call("analyze", { text: debounced, lines: linesMode }, { signal }) as Promise<AnalyzeResult>
      : null,
    [debounced, linesMode],
  );

  const analyzed = analysis.status === "done" ? analysis.value : null;
  const isValid = analyzed?.ok === true;
  const parseError = analyzed && !analyzed.ok ? analyzed.error : null;
  const indentValue: number | string = indentOpt === "tab" ? "\t" : Number(indentOpt);

  const parsedValue = useMemo(() => {
    if (!isValid || (view !== "tree" && view !== "table")) return null;
    const res = linesMode ? parseJsonLines(debounced) : parseJson(debounced);
    return res.ok ? res.value : null;
  }, [isValid, view, debounced, linesMode]);

  const table = useMemo(() => {
    if (view !== "table" || parsedValue === null) return null;
    const found = findRecords(parsedValue);
    return found ? { ...toTable(found.records.slice(0, 5000)), total: found.records.length, path: found.path } : null;
  }, [view, parsedValue]);

  const converted = useAsync<ExportResult | null>(
    isValid && (view === "schema" || view === "yaml" || view === "csv")
      ? (signal) => jsonWorker.call(view, { text: debounced, lines: linesMode }, { signal }) as Promise<ExportResult>
      : null,
    [isValid, view, debounced, linesMode],
  );

  const formatDoc = async (mode: "pretty" | "minify") => {
    const res = (await jsonWorker.call("format", {
      text,
      indent: mode === "minify" ? 0 : indentValue,
      sortKeys,
      lines: linesMode,
    })) as FormatResult;
    if (res.ok) setText(res.text);
    else editorRef.current?.revealLine(res.error.line, res.error.column);
  };

  useHotkey("mod+shift+f", () => void formatDoc("pretty"));

  useToolStatus(
    text.trim()
      ? analysis.status === "loading"
        ? { text: "Validating…", tone: "busy" }
        : parseError
          ? { text: `Invalid JSON: line ${parseError.line}, column ${parseError.column}`, tone: "error" }
          : analyzed?.ok
            ? { text: `Valid ${linesMode ? "JSON Lines" : "JSON"} · ${formatBytes(analyzed.bytes)}`, tone: "ok" }
            : null
      : "Paste, type or open JSON",
  );

  const convertedText = converted.status === "done" && converted.value?.ok ? converted.value.text : "";
  const convertError =
    converted.status === "error"
      ? converted.error instanceof Error
        ? converted.error.message
        : String(converted.error)
      : converted.status !== "done" || converted.value?.ok
        ? null
        : "Could not convert.";

  const outExt = view === "yaml" ? "yaml" : view === "csv" ? "csv" : view === "schema" ? "schema.json" : "json";
  const exportPayload = view === "schema" || view === "yaml" || view === "csv" ? convertedText : text;

  const panel = (
    <>
      <PanelSection title="Document">
        {analyzed?.ok ? (
          <div className="grid grid-cols-2 gap-3">
            <Stat label="Size" value={formatBytes(analyzed.bytes)} />
            <Stat label="Depth" value={analyzed.stats.depth} />
            <Stat
              label="Keys"
              value={formatNumber(analyzed.stats.keys)}
              sub={`${formatNumber(analyzed.stats.uniqueKeys)} unique`}
            />
            <Stat label="Objects" value={formatNumber(analyzed.stats.objects)} />
            <Stat label="Arrays" value={formatNumber(analyzed.stats.arrays)} />
            <Stat
              label="Values"
              value={formatNumber(
                analyzed.stats.strings + analyzed.stats.numbers + analyzed.stats.booleans + analyzed.stats.nulls,
              )}
            />
          </div>
        ) : (
          <p className="text-xs text-muted">{parseError ? "Fix the error to see statistics." : "No document yet."}</p>
        )}
      </PanelSection>
      <PanelSection title="Formatting">
        <Field label="Indentation">
          <SegmentedControl
            label="Indentation"
            value={indentOpt}
            onChange={setIndentOpt}
            options={[
              { value: "2", label: "2 spaces" },
              { value: "4", label: "4 spaces" },
              { value: "tab", label: "Tab" },
            ]}
          />
        </Field>
        <Switch label="Sort keys alphabetically" checked={sortKeys} onChange={setSortKeys} />
        <Switch label="JSON Lines (one value per line)" checked={linesMode} onChange={setLinesMode} />
        <div className="flex flex-wrap gap-2">
          <Button
            icon={AlignLeft}
            onClick={() => void formatDoc("pretty")}
            disabled={!text}
            shortcut="mod+shift+f"
            className="flex-1"
          >
            Beautify
          </Button>
          <Button icon={Minimize2} onClick={() => void formatDoc("minify")} disabled={!text} className="flex-1">
            Minify
          </Button>
        </div>
      </PanelSection>
    </>
  );

  return (
    <ToolLayout panel={panel} panelTitle="Details">
      {input}
      <ToolActions>
        <CopyButton text={() => exportPayload} disabled={!exportPayload} />
        <Button
          variant="primary"
          icon={Download}
          disabled={!exportPayload}
          onClick={() =>
            downloadText(exportPayload, `${baseName(fileName)}.${outExt}`, view === "csv" ? "text/csv" : "application/json")
          }
        >
          Export
        </Button>
      </ToolActions>
      <div {...handlers} className="flex h-full min-h-0 flex-col">
        <div className="flex shrink-0 items-center gap-2 border-b border-line-mid px-3">
          <Tabs
            label="JSON views"
            value={view}
            onChange={setView}
            items={[
              { value: "raw", label: "Raw" },
              { value: "tree", label: "Tree" },
              { value: "table", label: "Table" },
              { value: "schema", label: "Schema" },
              { value: "yaml", label: "YAML" },
              { value: "csv", label: "CSV" },
            ]}
          />
          <div className="ml-auto flex items-center gap-1">
            {view === "tree" && (
              <>
                <IconButton
                  icon={ChevronsUpDown}
                  label="Expand all"
                  size="xs"
                  onClick={() => setExpandSig((n) => n + 1)}
                />
                <IconButton
                  icon={ChevronsDownUp}
                  label="Collapse all"
                  size="xs"
                  onClick={() => setCollapseSig((n) => n + 1)}
                />
              </>
            )}
            <Button size="xs" variant="ghost" icon={FileJson} onClick={open}>
              Open
            </Button>
            {!text && (
              <Button size="xs" variant="ghost" icon={Wand2} onClick={() => setText(SAMPLE_JSON)}>
                Sample
              </Button>
            )}
          </div>
        </div>
        {parseError && (
          <div
            role="alert"
            className="flex shrink-0 items-center gap-3 border-b border-danger/20 bg-danger-muted px-3 py-2 text-xs"
          >
            <span className="font-medium text-danger">
              Line {parseError.line}, column {parseError.column}
            </span>
            <span className="min-w-0 flex-1 truncate text-secondary">{parseError.message}</span>
            <Button
              size="xs"
              onClick={() => {
                setView("raw");
                requestAnimationFrame(() => editorRef.current?.revealLine(parseError.line, parseError.column));
              }}
            >
              Go to error
            </Button>
          </div>
        )}
        <div className={over ? "relative min-h-0 flex-1 ring-2 ring-accent ring-inset" : "relative min-h-0 flex-1"}>
          {view === "raw" && (
            <CodeEditor
              ref={editorRef}
              label="JSON input"
              value={text}
              onChange={setText}
              language="json"
              errorLine={parseError?.line}
              placeholder="Paste JSON here, drop a .json file, or press ⌘O"
              className="h-full"
              onDropFile={async (file) => {
                const content = await readTextFile(file);
                if (content !== null) acceptText(content, file);
              }}
            />
          )}
          {view !== "raw" && !isValid && (
            <div className="flex h-full items-center justify-center p-6 text-sm text-muted">
              {text.trim() ? "This view is available once the JSON is valid." : "Add some JSON in the Raw view first."}
            </div>
          )}
          {view === "tree" && isValid && parsedValue !== null && (
            <div className="h-full overflow-auto p-3">
              <JsonTree value={parsedValue} expandSignal={expandSig} collapseSignal={collapseSig} />
            </div>
          )}
          {view === "table" && isValid && table && (
            <div className="flex h-full flex-col">
              <p className="shrink-0 border-b border-subtle px-3 py-1.5 text-2xs text-muted">
                {formatNumber(table.total)} rows from <code className="font-mono">{table.path}</code> ·{" "}
                {table.columns.length} columns · nested keys flattened with dot notation
              </p>
              <JsonTable label="JSON as table" columns={table.columns} rows={table.rows} className="min-h-0 flex-1" />
            </div>
          )}
          {(view === "schema" || view === "yaml" || view === "csv") && isValid && (
            <div className="h-full overflow-auto">
              {converted.status === "loading" && <p className="p-3 text-xs text-muted">Converting…</p>}
              {convertError && <p className="p-3 text-sm text-danger">{convertError}</p>}
              {convertedText && (
                <pre className="p-3 font-mono text-[12.5px] leading-[20px] whitespace-pre text-primary">
                  {highlight(convertedText, view === "yaml" ? "yaml" : view === "schema" ? "json" : "plain")}
                </pre>
              )}
            </div>
          )}
        </div>
      </div>
    </ToolLayout>
  );
}
