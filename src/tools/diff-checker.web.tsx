"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { ArrowLeftRight, Download } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { Badge } from "@/components/tool/kit/display";
import { readTextFile } from "@/components/tool/kit/files";
import { useAsync, useDebounced } from "@/components/tool/kit/hooks";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Pane, PlainTextArea } from "@/components/tool/kit/transform";
import { cn } from "@/lib/utils";
import { presetString, type ToolPreset } from "@/lib/design/helpers";
import { Button as ShadcnButton } from "@/components/ui/button";
import { downloadText } from "@/lib/files/helpers";
import type { DiffCell, DiffResponse, DiffRow } from "@/lib/text/diff";
import { createWorkerClient } from "@/lib/workers/client";

let diffWorker: ReturnType<typeof createWorkerClient> | null = null;
function getDiffWorker() {
  diffWorker ??= createWorkerClient(
    () => new Worker(new URL("../lib/text/diff.worker.web.ts", import.meta.url), { type: "module", name: "diff" }),
  );
  return diffWorker;
}

const SAMPLE_A = `function greet(name) {
  const message = "Hello, " + name;
  console.log(message);
  return message;
}`;

const SAMPLE_B = `function greet(name, punctuation = "!") {
  const message = \`Hello, \${name}\${punctuation}\`;
  console.log(message);
  return message;
}`;

function CellContent({ cell }: { cell: DiffCell }) {
  if (!cell.segments) return <Fragment>{cell.text || " "}</Fragment>;
  return (
    <Fragment>
      {cell.segments.map((seg, idx) => (
        <span
          key={idx}
          className={
            seg.changed ? (cell.type === "del" ? "rounded-[2px] bg-danger/35" : "rounded-[2px] bg-success/35") : undefined
          }
        >
          {seg.text}
        </span>
      ))}
    </Fragment>
  );
}

const CELL_TEXT = "font-mono text-[12px] leading-[20px] whitespace-pre-wrap break-all";
const rowTone = (type?: DiffCell["type"]) =>
  type === "del" ? "bg-danger/10" : type === "add" ? "bg-success/10" : "";

function FoldBar({ count, onExpand, colSpan }: { count: number; onExpand: () => void; colSpan: number }) {
  return (
    <tr>
      <td colSpan={colSpan} className="border-y border-subtle bg-panel">
        <ShadcnButton
          type="button"
          variant="ghost"
          size="xs"
          onClick={onExpand}
          className="h-auto w-full rounded-none py-1 text-center text-2xs font-normal text-muted-foreground hover:text-foreground"
        >
          ⋯ Show {count} unchanged line{count === 1 ? "" : "s"}
        </ShadcnButton>
      </td>
    </tr>
  );
}

function SplitDiffTable({
  rows,
  expanded,
  expand,
}: {
  rows: DiffRow[];
  expanded: Set<number>;
  expand: (id: number) => void;
}) {
  const renderRow = (row: DiffRow, key: string): React.ReactNode => {
    if (row.kind === "fold") {
      return expanded.has(row.id) ? (
        <Fragment key={key}>{row.rows.map((r, i) => renderRow(r, `${key}-${i}`))}</Fragment>
      ) : (
        <FoldBar key={key} count={row.count} colSpan={4} onExpand={() => expand(row.id)} />
      );
    }
    return (
      <tr key={key}>
        <td
          className={cn(
            "w-10 border-r border-subtle px-2 text-right align-top font-mono text-2xs leading-[20px] text-disabled select-none",
            rowTone(row.left?.type),
          )}
        >
          {row.left?.n}
        </td>
        <td className={cn(CELL_TEXT, "w-1/2 border-r border-subtle px-2 align-top", row.left ? rowTone(row.left.type) : "bg-hover/30")}>
          {row.left && <CellContent cell={row.left} />}
        </td>
        <td
          className={cn(
            "w-10 border-r border-subtle px-2 text-right align-top font-mono text-2xs leading-[20px] text-disabled select-none",
            rowTone(row.right?.type),
          )}
        >
          {row.right?.n}
        </td>
        <td className={cn(CELL_TEXT, "w-1/2 px-2 align-top", row.right ? rowTone(row.right.type) : "bg-hover/30")}>
          {row.right && <CellContent cell={row.right} />}
        </td>
      </tr>
    );
  };

  return (
    <table className="w-full table-fixed border-collapse">
      <colgroup>
        <col className="w-10" />
        <col />
        <col className="w-10" />
        <col />
      </colgroup>
      <tbody>{rows.map((r, i) => renderRow(r, String(i)))}</tbody>
    </table>
  );
}

function UnifiedDiffTable({
  rows,
  expanded,
  expand,
}: {
  rows: DiffRow[];
  expanded: Set<number>;
  expand: (id: number) => void;
}) {
  const flat: DiffRow[] = [];
  let dels: DiffRow[] = [];
  let adds: DiffRow[] = [];
  const flush = () => {
    flat.push(...dels, ...adds);
    dels = [];
    adds = [];
  };
  for (const r of rows) {
    if (r.kind === "line" && r.left?.type !== "same") {
      if (r.left) dels.push({ kind: "line", left: r.left, right: null });
      if (r.right) adds.push({ kind: "line", left: null, right: r.right });
    } else {
      flush();
      flat.push(r);
    }
  }
  flush();

  const renderLine = (cell: DiffCell, sym: string, nLeft: number | undefined, nRight: number | undefined, key: string) => (
    <tr key={key} className={rowTone(cell.type)}>
      <td className="w-10 px-2 text-right align-top font-mono text-2xs leading-[20px] text-disabled select-none">{nLeft}</td>
      <td className="w-10 border-r border-subtle px-2 text-right align-top font-mono text-2xs leading-[20px] text-disabled select-none">
        {nRight}
      </td>
      <td
        className={cn(
          "w-5 text-center align-top font-mono text-xs leading-[20px] select-none",
          cell.type === "del" ? "text-danger" : cell.type === "add" ? "text-success" : "text-disabled",
        )}
      >
        {sym}
      </td>
      <td className={cn(CELL_TEXT, "px-2 align-top")}>
        <CellContent cell={cell} />
      </td>
    </tr>
  );

  const renderRow = (row: DiffRow, key: string): React.ReactNode => {
    if (row.kind === "fold") {
      return expanded.has(row.id) ? (
        <Fragment key={key}>{row.rows.map((r, i) => renderRow(r, `${key}-${i}`))}</Fragment>
      ) : (
        <FoldBar key={key} count={row.count} colSpan={4} onExpand={() => expand(row.id)} />
      );
    }
    if (row.left?.type === "same") {
      return renderLine(row.left, " ", row.left.n, row.right?.n, key);
    }
    return (
      <Fragment key={key}>
        {row.left && renderLine(row.left, "−", row.left.n, undefined, `${key}-l`)}
        {row.right && renderLine(row.right, "+", undefined, row.right.n, `${key}-r`)}
      </Fragment>
    );
  };

  return (
    <table className="w-full table-fixed border-collapse">
      <colgroup>
        <col className="w-10" />
        <col className="w-10" />
        <col className="w-5" />
        <col />
      </colgroup>
      <tbody>{flat.map((r, i) => renderRow(r, String(i)))}</tbody>
    </table>
  );
}

export default function DiffCheckerTool({
  initial,
  preset,
}: {
  initial?: { files?: File[]; text?: string };
  preset?: ToolPreset;
}) {
  const [left, setLeft] = useState("");
  const [right, setRight] = useState("");
  const [mode, setMode] = useState<"text" | "json">(presetString(preset, "mode", ["text", "json"] as const) ?? "text");
  const [layout, setLayout] = useState<"split" | "unified">("split");
  const [ignoreWhitespace, setIgnoreWhitespace] = useState(false);
  const [ignoreCase, setIgnoreCase] = useState(false);
  const [expanded, setExpanded] = useState<Set<number>>(() => new Set());
  const loadedInitialRef = useRef(false);

  useEffect(() => {
    if (loadedInitialRef.current || !initial) return;
    loadedInitialRef.current = true;
    if (initial.text !== undefined) setLeft(initial.text);
    const [f1, f2] = initial.files ?? [];
    if (f1) void readTextFile(f1).then((t) => t !== null && setLeft(t));
    if (f2) void readTextFile(f2).then((t) => t !== null && setRight(t));
    if (f1?.name.endsWith(".json")) setMode("json");
  }, [initial]);

  const debLeft = useDebounced(left, 250);
  const debRight = useDebounced(right, 250);

  const task = useAsync<DiffResponse>(
    debLeft || debRight
      ? (signal) =>
          getDiffWorker().call<DiffResponse>(
            "diff",
            {
              a: debLeft,
              b: debRight,
              json: mode === "json",
              opts: { ignoreWhitespace, ignoreCase, foldThreshold: 10, context: 3 },
            },
            { signal },
          )
      : null,
    [debLeft, debRight, mode, ignoreWhitespace, ignoreCase],
  );

  useEffect(() => {
    setExpanded(new Set());
  }, [debLeft, debRight, mode, ignoreWhitespace, ignoreCase]);

  const response = task.status === "done" ? task.value : null;
  const result = response?.ok ? response.result : null;

  useToolStatus(
    response && !response.ok
      ? { text: `The ${response.side} text is not valid JSON`, tone: "error" }
      : result
        ? result.identical
          ? { text: "No differences", tone: "success" }
          : `${result.additions} addition${result.additions === 1 ? "" : "s"}, ${result.deletions} deletion${result.deletions === 1 ? "" : "s"}`
        : "Paste two texts to compare",
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <ToolActions>
        <Button
          size="sm"
          variant="ghost"
          icon={ArrowLeftRight}
          onClick={() => {
            setLeft(right);
            setRight(left);
          }}
          tooltip="Swap original and modified"
        >
          Swap
        </Button>
        <Button
          variant="primary"
          icon={Download}
          disabled={!response?.ok}
          onClick={() => response?.ok && downloadText(response.patch, "changes.diff", "text/x-diff")}
        >
          Export patch
        </Button>
      </ToolActions>

      <div className="grid h-[38%] min-h-[160px] shrink-0 gap-3 p-3 pb-0 md:grid-cols-2 max-md:h-[46%] max-md:grid-rows-2">
        <Pane
          title="Original"
          meta={left ? `${left.split("\n").length} lines` : undefined}
          onOpenFile={(t, file) => {
            setLeft(t);
            if (file.name.endsWith(".json")) setMode("json");
          }}
          onClear={() => setLeft("")}
        >
          <PlainTextArea
            label="Original text"
            value={left}
            onChange={setLeft}
            wrap={false}
            onDropText={setLeft}
            placeholder="Paste or drop the original version"
          />
        </Pane>
        <Pane
          title="Modified"
          meta={right ? `${right.split("\n").length} lines` : undefined}
          onOpenFile={(t) => setRight(t)}
          onClear={() => setRight("")}
        >
          <PlainTextArea
            label="Modified text"
            value={right}
            onChange={setRight}
            wrap={false}
            onDropText={setRight}
            placeholder="Paste or drop the modified version"
          />
        </Pane>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-3 px-3 py-2.5">
        <SegmentedControl
          label="Comparison mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: "text", label: "Text / code" },
            { value: "json", label: "JSON (semantic)" },
          ]}
        />
        <SegmentedControl
          label="Layout"
          value={layout}
          onChange={setLayout}
          options={[
            { value: "split", label: "Side by side" },
            { value: "unified", label: "Unified" },
          ]}
        />
        <Checkbox label="Ignore whitespace" checked={ignoreWhitespace} onChange={setIgnoreWhitespace} />
        <Checkbox label="Ignore case" checked={ignoreCase} onChange={setIgnoreCase} />
        {result && !result.identical && (
          <span className="ml-auto flex items-center gap-1.5">
            <Badge tone="success">+{result.additions}</Badge>
            <Badge tone="danger">−{result.deletions}</Badge>
          </span>
        )}
        {!left && !right && (
          <Button
            size="xs"
            variant="ghost"
            className="ml-auto"
            onClick={() => {
              setLeft(SAMPLE_A);
              setRight(SAMPLE_B);
            }}
          >
            Load sample
          </Button>
        )}
      </div>

      <div
        className="mx-3 mb-3 min-h-0 flex-1 overflow-auto rounded-[var(--r-lg)] border border-border bg-inset"
        aria-label="Differences"
        role="region"
      >
        {!result && !(response && !response.ok) && (
          <p className="p-6 text-center text-sm text-muted">Differences appear here.</p>
        )}
        {response && !response.ok && (
          <p className="p-6 text-center text-sm text-danger">
            The {response.side} text is not valid JSON. Switch to Text mode or fix the JSON.
          </p>
        )}
        {result?.identical && (
          <p className="p-6 text-center text-sm text-success">
            The two inputs are identical{mode === "json" ? " (semantically)" : ""}.
          </p>
        )}
        {result &&
          !result.identical &&
          (layout === "split" ? (
            <SplitDiffTable
              rows={result.rows}
              expanded={expanded}
              expand={(id) => setExpanded((s) => new Set(s).add(id))}
            />
          ) : (
            <UnifiedDiffTable
              rows={result.rows}
              expanded={expanded}
              expand={(id) => setExpanded((s) => new Set(s).add(id))}
            />
          ))}
      </div>
    </div>
  );
}
