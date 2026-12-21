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
import { computeDiff, type DiffCell, type DiffRow } from "@/lib/text/diff";
import { downloadText, presetString, type ToolPreset } from "@/lib/text/helpers";
import { useIncomingFiles } from "@/lib/use-files";
import { Button as ShadcnButton } from "@/components/ui/button";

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
      {cell.segments.map((seg, i) => (
        <span key={i} className={seg.changed ? (cell.type === "del" ? "rounded-[2px] bg-danger/35" : "rounded-[2px] bg-success/35") : undefined}>
          {seg.text}
        </span>
      ))}
    </Fragment>
  );
}

const CELL_CLS = "font-mono text-[12px] leading-[20px] whitespace-pre-wrap break-all";
const rowBg = (t?: "same" | "add" | "del") => (t === "del" ? "bg-danger/10" : t === "add" ? "bg-success/10" : "");

function FoldRow({ count, onExpand, colSpan }: { count: number; onExpand: () => void; colSpan: number }) {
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
          {`⋯ Show ${count} unchanged line${count === 1 ? "" : "s"}`}
        </ShadcnButton>
      </td>
    </tr>
  );
}

function SplitView({ rows, expanded, expand }: { rows: DiffRow[]; expanded: Set<number>; expand: (id: number) => void }) {
  const renderRow = (row: DiffRow, key: string): React.ReactNode => {
    if (row.kind === "fold") {
      return expanded.has(row.id) ? (
        <Fragment key={key}>{row.rows.map((r, idx) => renderRow(r, `${key}-${idx}`))}</Fragment>
      ) : (
        <FoldRow count={row.count} colSpan={4} onExpand={() => expand(row.id)} key={key} />
      );
    }
    return (
      <tr key={key}>
        <td className={cn("w-10 border-r border-subtle px-2 text-right align-top font-mono text-2xs leading-[20px] text-disabled select-none", rowBg(row.left?.type))}>
          {row.left?.n}
        </td>
        <td className={cn(CELL_CLS, "w-1/2 border-r border-subtle px-2 align-top", row.left ? rowBg(row.left.type) : "bg-hover/30")}>
          {row.left && <CellContent cell={row.left} />}
        </td>
        <td className={cn("w-10 border-r border-subtle px-2 text-right align-top font-mono text-2xs leading-[20px] text-disabled select-none", rowBg(row.right?.type))}>
          {row.right?.n}
        </td>
        <td className={cn(CELL_CLS, "w-1/2 px-2 align-top", row.right ? rowBg(row.right.type) : "bg-hover/30")}>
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

function UnifiedView({ rows, expanded, expand }: { rows: DiffRow[]; expanded: Set<number>; expand: (id: number) => void }) {
  const grouped: DiffRow[] = [];
  let delBuf: DiffRow[] = [];
  let addBuf: DiffRow[] = [];
  const flush = () => {
    grouped.push(...delBuf, ...addBuf);
    delBuf = [];
    addBuf = [];
  };
  for (const row of rows) {
    if (row.kind === "line" && row.left?.type !== "same") {
      if (row.left) delBuf.push({ kind: "line", left: row.left, right: null });
      if (row.right) addBuf.push({ kind: "line", left: null, right: row.right });
    } else {
      flush();
      grouped.push(row);
    }
  }
  flush();

  const renderLine = (cell: DiffCell, sym: string, ln: number | undefined, rn: number | undefined, key: string) => (
    <tr className={rowBg(cell.type)} key={key}>
      <td className="w-10 px-2 text-right align-top font-mono text-2xs leading-[20px] text-disabled select-none">{ln}</td>
      <td className="w-10 border-r border-subtle px-2 text-right align-top font-mono text-2xs leading-[20px] text-disabled select-none">{rn}</td>
      <td
        className={cn(
          "w-5 text-center align-top font-mono text-xs leading-[20px] select-none",
          cell.type === "del" ? "text-danger" : cell.type === "add" ? "text-success" : "text-disabled",
        )}
      >
        {sym}
      </td>
      <td className={cn(CELL_CLS, "px-2 align-top")}>
        <CellContent cell={cell} />
      </td>
    </tr>
  );

  const renderRow = (row: DiffRow, key: string): React.ReactNode => {
    if (row.kind === "fold") {
      return expanded.has(row.id) ? (
        <Fragment key={key}>{row.rows.map((r, idx) => renderRow(r, `${key}-${idx}`))}</Fragment>
      ) : (
        <FoldRow count={row.count} colSpan={4} onExpand={() => expand(row.id)} key={key} />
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
      <tbody>{grouped.map((r, i) => renderRow(r, String(i)))}</tbody>
    </table>
  );
}

export default function TextDiffTool({ preset }: { preset?: ToolPreset }) {
  const [left, setLeft] = useState("");
  const [right, setRight] = useState("");
  const [mode, setMode] = useState<"text" | "json">(() => presetString(preset, "mode", ["text", "json"] as const) ?? "text");
  const [layout, setLayout] = useState<"split" | "unified">("split");
  const [ignoreWs, setIgnoreWs] = useState(false);
  const [ignoreCase, setIgnoreCase] = useState(false);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const handoffUsed = useRef(false);

  useIncomingFiles(async (files) => {
    if (handoffUsed.current) return;
    handoffUsed.current = true;
    const [f1, f2] = files;
    if (f1) {
      const t = await readTextFile(f1);
      if (t !== null) setLeft(t);
      if (f1.name.endsWith(".json")) setMode("json");
    }
    if (f2) {
      const t = await readTextFile(f2);
      if (t !== null) setRight(t);
    }
  });

  const dLeft = useDebounced(left, 250);
  const dRight = useDebounced(right, 250);

  const job = useAsync(
    dLeft || dRight
      ? async () => computeDiff(dLeft, dRight, mode === "json", { ignoreWhitespace: ignoreWs, ignoreCase, foldThreshold: 10, context: 3 })
      : null,
    [dLeft, dRight, mode, ignoreWs, ignoreCase],
  );

  useEffect(() => setExpanded(new Set()), [dLeft, dRight, mode, ignoreWs, ignoreCase]);

  const resp = job.status === "done" ? job.value : null;
  const res = resp?.ok ? resp.result : null;

  useToolStatus(
    resp && !resp.ok
      ? { text: `The ${resp.side} text is not valid JSON`, tone: "error" }
      : res
        ? res.identical
          ? "No differences"
          : `${res.additions} addition${res.additions === 1 ? "" : "s"}, ${res.deletions} deletion${res.deletions === 1 ? "" : "s"}`
        : "Paste two texts to compare",
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <ToolActions>
        <Button size="sm" variant="ghost" icon={ArrowLeftRight} onClick={() => (setLeft(right), setRight(left))} tooltip="Swap original and modified">
          Swap
        </Button>
        <Button
          variant="primary"
          icon={Download}
          disabled={!resp?.ok}
          onClick={() => resp?.ok && downloadText(resp.patch, "changes.diff", "text/x-diff")}
        >
          Export patch
        </Button>
      </ToolActions>

      <div className="grid h-[38%] min-h-[160px] shrink-0 gap-3 p-3 pb-0 md:grid-cols-2 max-md:h-[46%] max-md:grid-rows-2">
        <Pane
          title="Original"
          meta={left ? `${left.split("\n").length} lines` : undefined}
          onOpenFile={(t, f) => {
            setLeft(t);
            if (f.name.endsWith(".json")) setMode("json");
          }}
          onClear={() => setLeft("")}
        >
          <PlainTextArea label="Original text" value={left} onChange={setLeft} wrap={false} onDropText={(t) => setLeft(t)} placeholder="Paste or drop the original version" />
        </Pane>
        <Pane
          title="Modified"
          meta={right ? `${right.split("\n").length} lines` : undefined}
          onOpenFile={(t) => setRight(t)}
          onClear={() => setRight("")}
        >
          <PlainTextArea label="Modified text" value={right} onChange={setRight} wrap={false} onDropText={(t) => setRight(t)} placeholder="Paste or drop the modified version" />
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
        <Checkbox label="Ignore whitespace" checked={ignoreWs} onChange={setIgnoreWs} />
        <Checkbox label="Ignore case" checked={ignoreCase} onChange={setIgnoreCase} />
        {res && !res.identical && (
          <span className="ml-auto flex items-center gap-1.5">
            <Badge tone="success">+{res.additions}</Badge>
            <Badge tone="danger">−{res.deletions}</Badge>
          </span>
        )}
        {!left && !right && (
          <Button size="xs" variant="ghost" className="ml-auto" onClick={() => (setLeft(SAMPLE_A), setRight(SAMPLE_B))}>
            Load sample
          </Button>
        )}
      </div>

      <div className="mx-3 mb-3 min-h-0 flex-1 overflow-auto rounded-[var(--r-lg)] border border-border bg-inset" aria-label="Differences" role="region">
        {!res && !(resp && !resp.ok) && <p className="p-6 text-center text-sm text-muted">Differences appear here.</p>}
        {resp && !resp.ok && (
          <p className="p-6 text-center text-sm text-danger">
            {`The ${resp.side} text is not valid JSON. Switch to Text mode or fix the JSON.`}
          </p>
        )}
        {res?.identical && <p className="p-6 text-center text-sm text-success">The two inputs are identical{mode === "json" ? " (semantically)" : ""}.</p>}
        {res &&
          !res.identical &&
          (layout === "split" ? (
            <SplitView rows={res.rows} expanded={expanded} expand={(id) => setExpanded((s) => new Set(s).add(id))} />
          ) : (
            <UnifiedView rows={res.rows} expanded={expanded} expand={(id) => setExpanded((s) => new Set(s).add(id))} />
          ))}
      </div>
    </div>
  );
}
