"use client";

import { forwardRef, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Download,
  Filter,
  ImageDown,
  Search,
  Table2,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { Button, IconButton } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { Badge, ErrorNotice, Notice, Stat, type ErrorInfo } from "@/components/tool/kit/display";
import { FileDropZone, useFilePicker } from "@/components/tool/kit/files";
import { useDebounced, useHotkey } from "@/components/tool/kit/hooks";
import { Field, Input } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { PanelSection } from "@/components/tool/kit/panel";
import { ProgressCard } from "@/components/tool/kit/progress";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Select } from "@/components/tool/kit/select";
import { Switch } from "@/components/tool/kit/switch";
import { Tabs } from "@/components/tool/kit/tabs";
import { toast } from "@/components/tool/kit/toast";
import { cn } from "@/lib/utils";
import { Button as ShadcnButton } from "@/components/ui/button";
import type {
  chartData,
  ChartSpec,
  CleanOp,
  ColumnProfile,
  columnStats,
  ColumnType,
  DatasetProfile,
  QueryFilterOp,
  QuerySpec,
} from "@/lib/data/csv-engine";
import { csvWorker } from "@/lib/data/csv-worker";
import { presetString } from "@/lib/design/helpers";
import { baseName } from "@/lib/files";
import { COMMON_ERRORS, describeError, downloadBlob, formatBytes, formatNumber, formatPercent } from "@/lib/files/helpers";
import { isAbortError } from "@/lib/workers/client";

type ChartPayload = ReturnType<typeof chartData> & { sampled?: boolean };
type ColStats = ReturnType<typeof columnStats>;
type CsvFilter = { col: number; op: QueryFilterOp; value: string };
type SortState = { col: number; dir: "asc" | "desc" } | null;

interface GridCol {
  name: string;
  width: number;
  numeric: boolean;
  badge: string;
}

const ROW_H = 28;
const BLOCK_ROWS = 200;

function VirtualGrid({
  columns,
  total,
  fetchBlock,
  version,
  sort,
  onSort,
  selectedCol,
  onSelectCol,
  label,
}: {
  columns: GridCol[];
  total: number;
  fetchBlock: (offset: number, limit: number) => Promise<{ total: number; offset: number; rows: string[][]; rowIds: number[] }>;
  version: string;
  sort: SortState;
  onSort: (col: number) => void;
  selectedCol: number | null;
  onSelectCol: (col: number) => void;
  label: string;
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewH, setViewH] = useState(600);
  const [blocks, setBlocks] = useState<Map<number, { rows: string[][]; rowIds: number[] }>>(() => new Map());
  const inflightRef = useRef<Set<number>>(new Set());
  const versionRef = useRef(version);

  useEffect(() => {
    versionRef.current = version;
    inflightRef.current.clear();
    setBlocks(new Map());
  }, [version]);

  useLayoutEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const obs = new ResizeObserver(() => setViewH(el.clientHeight));
    obs.observe(el);
    setViewH(el.clientHeight);
    return () => obs.disconnect();
  }, []);

  const startRow = Math.max(0, Math.floor(scrollTop / ROW_H) - 10);
  const endRow = Math.min(total, Math.ceil((scrollTop + viewH) / ROW_H) + 10);

  const loadBlock = useCallback(
    (blockIdx: number) => {
      if (inflightRef.current.has(blockIdx)) return;
      inflightRef.current.add(blockIdx);
      const token = versionRef.current;
      fetchBlock(blockIdx * BLOCK_ROWS, BLOCK_ROWS).then(
        (res) => {
          if (versionRef.current === token) {
            setBlocks((prev) => new Map(prev).set(blockIdx, { rows: res.rows, rowIds: res.rowIds }));
          }
        },
        () => {
          inflightRef.current.delete(blockIdx);
        },
      );
    },
    [fetchBlock],
  );

  useEffect(() => {
    const first = Math.floor(startRow / BLOCK_ROWS);
    const last = Math.floor(Math.max(startRow, endRow - 1) / BLOCK_ROWS);
    for (let b = first; b <= last; b++) {
      if (!blocks.has(b)) loadBlock(b);
    }
  }, [startRow, endRow, blocks, loadBlock, version]);

  const template = useMemo(() => `56px ${columns.map((c) => `${c.width}px`).join(" ")}`, [columns]);
  const totalWidth = 56 + columns.reduce((acc, c) => acc + c.width, 0);

  const renderedRows = [];
  for (let r = startRow; r < endRow; r++) {
    const block = blocks.get(Math.floor(r / BLOCK_ROWS));
    const cells = block?.rows[r % BLOCK_ROWS];
    renderedRows.push(
      <div
        key={r}
        role="row"
        aria-rowindex={r + 2}
        className="absolute left-0 grid border-b border-subtle hover:bg-hover/50"
        style={{ top: ROW_H * r, height: ROW_H, gridTemplateColumns: template, width: totalWidth }}
      >
        <div
          role="rowheader"
          className="sticky left-0 z-[1] flex items-center justify-end border-r border-subtle bg-solid pr-2 font-mono text-2xs text-muted tabular-nums"
        >
          {(block?.rowIds[r % BLOCK_ROWS] ?? r) + 1}
        </div>
        {columns.map((col, colIdx) => {
          const val = cells?.[colIdx];
          return (
            <div
              key={colIdx}
              role="gridcell"
              title={val && val.length > 40 ? val : undefined}
              className={cn(
                "truncate px-2.5 font-mono text-[11.5px] leading-[28px]",
                col.numeric ? "text-right tabular-nums" : "",
                val === undefined ? "text-transparent" : val === "" ? "text-disabled" : "text-primary",
                selectedCol === colIdx && "bg-accent-muted/40",
              )}
            >
              {val === undefined ? "·" : val === "" ? "-" : val}
            </div>
          );
        })}
      </div>,
    );
  }

  return (
    <div
      ref={scrollerRef}
      role="grid"
      aria-label={label}
      aria-rowcount={total + 1}
      aria-colcount={columns.length}
      className="relative h-full overflow-auto"
      onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
      tabIndex={0}
    >
      <div
        role="row"
        className="sticky top-0 z-[2] grid border-b border-default bg-solid-elevated"
        style={{ gridTemplateColumns: template, width: totalWidth, height: 34 }}
      >
        <div className="sticky left-0 z-[3] border-r border-subtle bg-solid-elevated" />
        {columns.map((col, idx) => (
          <div
            key={idx}
            role="columnheader"
            aria-sort={sort?.col === idx ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
            className={cn("group flex min-w-0 items-center border-r border-subtle", selectedCol === idx && "bg-accent-muted")}
          >
            <ShadcnButton
              type="button"
              variant="ghost"
              onClick={() => onSelectCol(idx)}
              className="flex h-full min-w-0 flex-1 flex-col items-start justify-center rounded-none px-2.5 text-left font-normal"
              title={`${col.name}: click for column details`}
            >
              <span className="w-full truncate text-xs font-medium text-primary">{col.name}</span>
              {col.badge && <span className="text-[9.5px] tracking-wide text-muted uppercase">{col.badge}</span>}
            </ShadcnButton>
            <ShadcnButton
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => onSort(idx)}
              aria-label={`Sort by ${col.name}`}
              className={cn(
                "mr-1 size-6 rounded p-1",
                sort?.col === idx
                  ? "text-primary"
                  : "text-muted opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
              )}
            >
              {sort?.col === idx && sort.dir === "desc" ? <ArrowDown className="size-3" aria-hidden="true" /> : <ArrowUp className="size-3" aria-hidden="true" />}
            </ShadcnButton>
          </div>
        ))}
      </div>
      <div className="relative" style={{ height: ROW_H * total, width: totalWidth }}>
        {renderedRows}
      </div>
    </div>
  );
}

const CHART_COLORS = ["#4D6FFF", "#FF6B5E", "#B8F34A", "#FFD84D", "#B8A7FF", "#FF8FC7", "#5CE1A3", "#FF9F43", "#46D4E6"];
const INK_HEX = "#111111";
const MUTED_HEX = "#3D3A34";

function niceTicks(min: number, max: number, steps = 5): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0];
  let lo = min;
  let hi = max;
  if (lo === hi) {
    lo -= 1;
    hi += 1;
  }
  const span = hi - lo;
  const pow = 10 ** Math.floor(Math.log10(span / steps));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => span / s <= steps) ?? 10 * pow;
  const start = Math.floor(lo / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= hi + 0.5 * step; v += step) ticks.push(Number(v.toPrecision(12)));
  return ticks;
}

const formatAxis = (v: number) => {
  const abs = Math.abs(v);
  if (abs >= 1e9) return `${(v / 1e9).toFixed(1)}B`;
  if (abs >= 1e6) return `${(v / 1e6).toFixed(1)}M`;
  if (abs >= 1e4) return `${(v / 1e3).toFixed(0)}k`;
  return Number(v.toPrecision(4)).toLocaleString();
};

const shortLabel = (text: string, max = 14) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

const ChartCanvas = forwardRef<SVGSVGElement, { data: ChartPayload }>(function ChartCanvas({ data }, ref) {
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null);
  const plotW = 676;
  const plotH = 320;

  const content = useMemo(() => {
    const pts = data.points;
    if (!pts.length) return null;

    if (data.kind === "pie") {
      const total = pts.reduce((sum, p) => sum + Math.max(0, p.value), 0) || 1;
      let angle = -Math.PI / 2;
      return (
        <g>
          {pts.map((pt, idx) => {
            const share = Math.max(0, pt.value) / total;
            const nextAngle = angle + share * Math.PI * 2;
            const large = +(nextAngle - angle > Math.PI);
            const d =
              share >= 0.9999
                ? "M 270 30 A 170 170 0 1 1 269.99 30 Z"
                : `M 270 200 L ${270 + 170 * Math.cos(angle)} ${200 + 170 * Math.sin(angle)} A 170 170 0 ${large} 1 ${270 + 170 * Math.cos(nextAngle)} ${200 + 170 * Math.sin(nextAngle)} Z`;
            const mid = (angle + nextAngle) / 2;
            angle = nextAngle;
            return (
              <path
                key={idx}
                d={d}
                fill={CHART_COLORS[idx % CHART_COLORS.length]}
                stroke={INK_HEX}
                strokeWidth={2}
                onMouseMove={() =>
                  setTip({
                    x: 270 + 106.25 * Math.cos(mid),
                    y: 200 + 106.25 * Math.sin(mid),
                    text: `${pt.label}: ${formatAxis(pt.value)} (${(100 * share).toFixed(1)}%)`,
                  })
                }
                onMouseLeave={() => setTip(null)}
              />
            );
          })}
          {pts.map((pt, idx) => (
            <g key={`l${idx}`} transform={`translate(470, ${40 + 24 * idx})`}>
              <rect width={12} height={12} rx={2} fill={CHART_COLORS[idx % CHART_COLORS.length]} stroke={INK_HEX} strokeWidth={1.5} />
              <text x={20} y={10} fontSize={12} fontWeight={600} fill={INK_HEX}>
                {shortLabel(pt.label, 28)} · {((Math.max(0, pt.value) / total) * 100).toFixed(1)}%
              </text>
            </g>
          ))}
        </g>
      );
    }

    const isScatter = data.kind === "scatter";
    const isArea = data.kind === "area";
    const isLine = data.kind === "line" || isArea;
    const numericX = isScatter || (isLine && pts.every((p) => Number.isFinite(p.x)));
    const vals = pts.map((p) => p.value);
    const minVal = Math.min(0, ...vals);
    const maxVal = Math.max(...vals);
    const yTicks = niceTicks(isScatter ? Math.min(...vals) : minVal, maxVal);
    const yLo = yTicks[0];
    const yHi = yTicks[yTicks.length - 1];
    const yAt = (v: number) => 16 + plotH - ((v - yLo) / (yHi - yLo || 1)) * plotH;

    let xAt: (idx: number) => number;
    let xTicks: Array<{ pos: number; label: string }> = [];

    if (numericX) {
      const xs = pts.map((p) => p.x);
      const ticks = niceTicks(Math.min(...xs), Math.max(...xs), 6);
      const xLo = ticks[0];
      const xHi = ticks[ticks.length - 1];
      const scaleX = (x: number) => 64 + ((x - xLo) / (xHi - xLo || 1)) * plotW;
      xAt = (idx) => scaleX(pts[idx].x);
      xTicks = ticks.map((t) => ({ pos: scaleX(t), label: formatAxis(t) }));
    } else {
      const band = plotW / pts.length;
      xAt = (idx) => 64 + band * idx + band / 2;
      const stride = Math.ceil(pts.length / (isLine ? 10 : 24));
      xTicks = pts.map((p, idx) => ({ pos: xAt(idx), label: shortLabel(p.label) })).filter((_, idx) => idx % stride === 0);
    }

    const slot = plotW / pts.length;
    const barW = Math.max(1, data.kind === "histogram" ? slot - 1 : Math.min(48, 0.72 * slot));

    return (
      <g>
        {yTicks.map((tick) => (
          <g key={tick}>
            <line x1={64} x2={740} y1={yAt(tick)} y2={yAt(tick)} stroke="#E3DED3" />
            <text x={56} y={yAt(tick) + 4} textAnchor="end" fontSize={11} fill={MUTED_HEX}>
              {formatAxis(tick)}
            </text>
          </g>
        ))}
        {xTicks.map((t, idx) => (
          <text
            key={idx}
            x={t.pos}
            y={352}
            fontSize={11}
            fill={MUTED_HEX}
            textAnchor={numericX ? "middle" : "end"}
            transform={numericX ? undefined : `rotate(-35 ${t.pos} 352)`}
          >
            {t.label}
          </text>
        ))}
        <line x1={64} x2={740} y1={yAt(Math.max(yLo, 0))} y2={yAt(Math.max(yLo, 0))} stroke={INK_HEX} strokeWidth={2} />
        {(data.kind === "bar" || data.kind === "histogram") &&
          pts.map((pt, idx) => {
            const topY = yAt(Math.max(0, pt.value));
            const h = Math.abs(yAt(pt.value) - yAt(0));
            return (
              <rect
                key={idx}
                x={xAt(idx) - barW / 2}
                y={pt.value >= 0 ? topY : yAt(0)}
                width={barW}
                height={Math.max(0.5, h)}
                rx={data.kind === "bar" ? 2 : 0}
                fill={tip && tip.text.startsWith(`${pt.label}:`) ? CHART_COLORS[3] : CHART_COLORS[2]}
                stroke={INK_HEX}
                strokeWidth={data.kind === "histogram" && barW < 4 ? 0 : 1.5}
                onMouseMove={() => setTip({ x: xAt(idx), y: topY, text: `${pt.label}: ${formatAxis(pt.value)}` })}
                onMouseLeave={() => setTip(null)}
              />
            );
          })}
        {isLine && (
          <>
            {isArea && pts.length > 1 && (
              <path
                d={`M ${xAt(0)} ${yAt(Math.max(yLo, 0))} ${pts.map((p, idx) => `L ${xAt(idx)} ${yAt(p.value)}`).join(" ")} L ${xAt(pts.length - 1)} ${yAt(Math.max(yLo, 0))} Z`}
                fill={CHART_COLORS[2]}
                fillOpacity={0.55}
                stroke="none"
              />
            )}
            <path
              d={pts.map((p, idx) => `${idx ? "L" : "M"} ${xAt(idx)} ${yAt(p.value)}`).join(" ")}
              fill="none"
              stroke={INK_HEX}
              strokeWidth={2.5}
              strokeLinejoin="round"
            />
            {pts.length <= 120 &&
              pts.map((pt, idx) => (
                <circle
                  key={idx}
                  cx={xAt(idx)}
                  cy={yAt(pt.value)}
                  r={3.5}
                  fill={CHART_COLORS[2]}
                  stroke={INK_HEX}
                  strokeWidth={1.5}
                  onMouseMove={() => setTip({ x: xAt(idx), y: yAt(pt.value), text: `${pt.label}: ${formatAxis(pt.value)}` })}
                  onMouseLeave={() => setTip(null)}
                />
              ))}
          </>
        )}
        {isScatter &&
          pts.map((pt, idx) => (
            <circle
              key={idx}
              cx={xAt(idx)}
              cy={yAt(pt.value)}
              r={3}
              fill={CHART_COLORS[0]}
              fillOpacity={0.7}
              stroke={INK_HEX}
              strokeWidth={0.75}
              onMouseMove={() => setTip({ x: xAt(idx), y: yAt(pt.value), text: `${formatAxis(pt.x)}, ${formatAxis(pt.value)}` })}
              onMouseLeave={() => setTip(null)}
            />
          ))}
        <text x={64 + plotW / 2} y={394} textAnchor="middle" fontSize={12} fontWeight={700} fill={INK_HEX}>
          {data.xLabel}
        </text>
        <text
          x={14}
          y={16 + plotH / 2}
          textAnchor="middle"
          fontSize={12}
          fontWeight={700}
          fill={INK_HEX}
          transform={`rotate(-90 14 ${16 + plotH / 2})`}
        >
          {data.yLabel}
        </text>
      </g>
    );
  }, [data, plotW, plotH, tip]);

  return (
    <div className="relative w-full">
      <svg
        ref={ref}
        viewBox="0 0 760 400"
        xmlns="http://www.w3.org/2000/svg"
        className="h-auto w-full"
        role="img"
        aria-label={`${data.kind} chart of ${data.yLabel} by ${data.xLabel}`}
        fontFamily="Inter Variable, Helvetica Neue, Arial, sans-serif"
      >
        <rect width={760} height={400} fill="#FFFDF8" />
        {content ?? (
          <text x={380} y={200} textAnchor="middle" fill={MUTED_HEX} fontSize={13}>
            No numeric data to plot for this selection.
          </text>
        )}
      </svg>
      {tip && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-[4px] border border-border bg-[var(--ink)] px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap text-[var(--paper)]"
          style={{ left: `${(tip.x / 760) * 100}%`, top: `calc(${(tip.y / 400) * 100}% - 6px)` }}
        >
          {tip.text}
        </div>
      )}
    </div>
  );
});

async function svgToPngBlob(svg: SVGSVGElement, scale = 2): Promise<Blob> {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const vb = svg.viewBox.baseVal;
  clone.setAttribute("width", String(vb.width));
  clone.setAttribute("height", String(vb.height));
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = vb.width * scale;
    canvas.height = vb.height * scale;
    canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("encode"))), "image/png"),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

const TYPE_LABEL: Record<ColumnType, string> = {
  integer: "integer",
  number: "number",
  boolean: "boolean",
  date: "date",
  text: "text",
  empty: "empty",
};

const FILTER_OPS: Array<{ value: QueryFilterOp; label: string; needsValue: boolean }> = [
  { value: "contains", label: "contains", needsValue: true },
  { value: "equals", label: "equals", needsValue: true },
  { value: "notEquals", label: "is not", needsValue: true },
  { value: "startsWith", label: "starts with", needsValue: true },
  { value: "gt", label: ">", needsValue: true },
  { value: "gte", label: "≥", needsValue: true },
  { value: "lt", label: "<", needsValue: true },
  { value: "lte", label: "≤", needsValue: true },
  { value: "empty", label: "is empty", needsValue: false },
  { value: "notEmpty", label: "is not empty", needsValue: false },
];

const formatCellStat = (val: string | number | undefined) =>
  val === undefined ? "-" : typeof val === "number" ? formatNumber(val, 4) : val;

function ColumnStatsPanel({ stats }: { stats: ColStats | null }) {
  if (!stats) return <p className="text-xs text-muted">Loading…</p>;
  const isNum = stats.type === "integer" || stats.type === "number";
  const topMax = stats.top[0]?.[1] ?? 1;
  const histogram = "histogram" in stats ? stats.histogram : undefined;
  const histMax = Math.max(1, ...(histogram?.map((b) => b.count) ?? [1]));

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-3 gap-2">
        <Stat label="Values" value={formatNumber(stats.count)} />
        <Stat label="Missing" value={formatNumber(stats.missing)} />
        <Stat label="Unique" value={formatNumber(stats.unique)} />
      </div>
      {isNum && "mean" in stats ? (
        <div className="grid grid-cols-3 gap-2">
          <Stat label="Min" value={formatCellStat(stats.min)} />
          <Stat label="Max" value={formatCellStat(stats.max)} />
          <Stat label="Mean" value={formatCellStat(stats.mean)} />
          <Stat label="Median" value={formatCellStat(stats.median)} />
          <Stat label="Std dev" value={formatCellStat(stats.std)} />
          <Stat label="Sum" value={formatCellStat(stats.sum)} />
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <Stat label="Min" value={<span className="text-xs">{formatCellStat(stats.min)}</span>} />
          <Stat label="Max" value={<span className="text-xs">{formatCellStat(stats.max)}</span>} />
          <Stat label="Shortest" value={`${stats.minLength ?? 0} chars`} />
          <Stat label="Longest" value={`${stats.maxLength ?? 0} chars`} />
        </div>
      )}
      {histogram && histogram.length > 1 && (
        <div>
          <p className="mb-1 text-2xs tracking-wider text-muted uppercase">Distribution</p>
          <div className="flex h-12 items-end gap-px" aria-label="Histogram" role="img">
            {histogram.map((bin, idx) => (
              <div
                key={idx}
                className="flex-1 rounded-t-[1px] bg-[var(--ink)]"
                style={{ height: `${Math.max(2, (bin.count / histMax) * 100)}%` }}
                title={`${formatCellStat(bin.from)}–${formatCellStat(bin.to)}: ${bin.count}`}
              />
            ))}
          </div>
        </div>
      )}
      <div>
        <p className="mb-1 text-2xs tracking-wider text-muted uppercase">Most common</p>
        <ul className="flex flex-col gap-0.5">
          {stats.top.map(([val, cnt]) => (
            <li key={val} className="flex items-center gap-2 text-xs">
              <span className="w-28 truncate font-mono text-primary" title={val}>
                {val}
              </span>
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-hover">
                <span className="block h-full border-r border-border bg-[var(--cat)]" style={{ width: `${(cnt / topMax) * 100}%` }} />
              </span>
              <span className="w-10 text-right text-muted tabular-nums">{formatNumber(cnt)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function ColumnsOverview({
  profile,
  version,
  onSelect,
}: {
  profile: DatasetProfile;
  version: number;
  onSelect: (col: number) => void;
}) {
  const [byCol, setByCol] = useState<Record<number, ColStats>>({});

  useEffect(() => {
    let alive = true;
    setByCol({});
    (async () => {
      for (const col of profile.columns.slice(0, 100)) {
        const stats = (await csvWorker.call("stats", { col: col.index })) as ColStats;
        if (!alive) return;
        setByCol((prev) => ({ ...prev, [col.index]: stats }));
      }
    })().catch(() => {});
    return () => {
      alive = false;
    };
  }, [profile, version]);

  return (
    <div className="grid gap-3 p-3 sm:grid-cols-2 xl:grid-cols-3">
      {profile.columns.slice(0, 100).map((col: ColumnProfile) => {
        const stats = byCol[col.index];
        const missRatio = profile.rowCount ? col.missing / profile.rowCount : 0;
        const histogram = stats && "histogram" in stats ? stats.histogram : undefined;
        return (
          <ShadcnButton
            key={col.index}
            type="button"
            variant="ghost"
            onClick={() => onSelect(col.index)}
            className="flex h-auto flex-col items-stretch gap-2 card-flat p-3 text-left font-normal hover:border-ring"
          >
            <div className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-primary">{col.name}</span>
              <Badge>{TYPE_LABEL[col.type]}</Badge>
            </div>
            <div className="flex gap-4 text-2xs text-muted">
              <span>{formatNumber(col.unique)} unique</span>
              <span className={missRatio > 0.1 ? "text-warning" : undefined}>{formatPercent(missRatio)} missing</span>
            </div>
            {histogram && histogram.length > 1 ? (
              <div className="flex h-10 items-end gap-px">
                {histogram.map((bin, idx) => (
                  <div
                    key={idx}
                    className="flex-1 bg-[var(--ink)]"
                    style={{
                      height: `${Math.max(3, (bin.count / Math.max(...histogram.map((b) => b.count))) * 100)}%`,
                    }}
                  />
                ))}
              </div>
            ) : (
              <ul className="flex h-10 flex-col justify-center gap-0.5 overflow-hidden text-2xs">
                {stats?.top.slice(0, 2).map(([val, cnt]) => (
                  <li key={val} className="flex justify-between gap-2">
                    <span className="truncate font-mono text-secondary">{val}</span>
                    <span className="text-muted">{formatNumber(cnt)}</span>
                  </li>
                ))}
              </ul>
            )}
            {stats && (stats.type === "integer" || stats.type === "number") && "mean" in stats && (
              <div className="flex justify-between font-mono text-2xs text-muted">
                <span>min {formatCellStat(stats.min)}</span>
                <span>mean {formatCellStat(stats.mean)}</span>
                <span>max {formatCellStat(stats.max)}</span>
              </div>
            )}
          </ShadcnButton>
        );
      })}
    </div>
  );
}

function ChartView({
  profile,
  query,
  version,
  name,
}: {
  profile: DatasetProfile;
  query: QuerySpec;
  version: number;
  name: string;
}) {
  const numCols = profile.columns.filter((c) => c.type === "integer" || c.type === "number");
  const validCols = profile.columns.filter((c) => c.type !== "empty");
  const [kind, setKind] = useState<ChartSpec["kind"]>("bar");
  const [xCol, setXCol] = useState<number>(validCols.find((c) => c.type === "text" || c.type === "boolean")?.index ?? 0);
  const [yCol, setYCol] = useState<number | null>(numCols[0]?.index ?? null);
  const [agg, setAgg] = useState<ChartSpec["agg"]>("count");
  const [chart, setChart] = useState<ChartPayload | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const effectiveX =
    kind === "histogram" || kind === "scatter"
      ? numCols.some((c) => c.index === xCol)
        ? xCol
        : (numCols[0]?.index ?? xCol)
      : xCol;

  useEffect(() => {
    let alive = true;
    const spec: ChartSpec = {
      kind,
      x: effectiveX,
      y: kind === "histogram" || (agg === "count" && kind !== "scatter") ? null : yCol,
      agg,
    };
    csvWorker.call("chart", { spec, q: query }).then((res) => {
      if (alive) setChart(res as ChartPayload);
    });
    return () => {
      alive = false;
    };
  }, [kind, effectiveX, yCol, agg, query, version]);

  const renderOptions = (cols: ColumnProfile[]) =>
    cols.map((c) => (
      <option key={c.index} value={c.index}>
        {c.name}
      </option>
    ));

  const needsNumX = kind === "histogram" || kind === "scatter";

  return (
    <div className="flex flex-col gap-3 p-3">
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Chart">
          <SegmentedControl
            label="Chart type"
            value={kind}
            onChange={setKind}
            options={[
              { value: "bar", label: "Bar" },
              { value: "line", label: "Line" },
              { value: "area", label: "Area" },
              { value: "histogram", label: "Histogram" },
              { value: "scatter", label: "Scatter" },
              { value: "pie", label: "Pie" },
            ]}
          />
        </Field>
        <Field label={needsNumX ? "X (numeric)" : "Group by (X)"}>
          {(id) => (
            <Select id={id} value={String(effectiveX)} onChange={(e) => setXCol(Number(e.target.value))} className="w-44">
              {renderOptions(needsNumX ? numCols : validCols)}
            </Select>
          )}
        </Field>
        {kind !== "histogram" && (
          <>
            {kind !== "scatter" && (
              <Field label="Measure">
                {(id) => (
                  <Select
                    id={id}
                    value={agg}
                    onChange={(e) => setAgg(e.target.value as ChartSpec["agg"])}
                    className="w-28"
                  >
                    <option value="count">Count</option>
                    <option value="sum">Sum</option>
                    <option value="mean">Average</option>
                    <option value="min">Min</option>
                    <option value="max">Max</option>
                  </Select>
                )}
              </Field>
            )}
            {(agg !== "count" || kind === "scatter") && (
              <Field label="Y (numeric)">
                {(id) => (
                  <Select
                    id={id}
                    value={String(yCol ?? "")}
                    onChange={(e) => setYCol(Number(e.target.value))}
                    className="w-44"
                  >
                    {renderOptions(numCols)}
                  </Select>
                )}
              </Field>
            )}
          </>
        )}
        <div className="ml-auto flex gap-2">
          <Button
            size="sm"
            icon={ImageDown}
            disabled={!chart}
            onClick={async () => {
              if (svgRef.current) downloadBlob(await svgToPngBlob(svgRef.current), `${name}-${kind}.png`);
            }}
          >
            PNG
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={!chart}
            onClick={() => {
              if (!svgRef.current) return;
              downloadBlob(
                new Blob([new XMLSerializer().serializeToString(svgRef.current)], { type: "image/svg+xml" }),
                `${name}-${kind}.svg`,
              );
            }}
          >
            SVG
          </Button>
        </div>
      </div>
      {needsNumX && numCols.length === 0 ? (
        <p className="p-6 text-center text-sm text-muted">This dataset has no numeric columns to plot.</p>
      ) : (
        chart && (
          <div className="card-flat p-2">
            <ChartCanvas ref={svgRef} data={chart} />
            {(chart.truncated > 0 || chart.sampled) && (
              <p className="px-2 pb-1 text-2xs text-muted">
                {chart.sampled ? "Points are sampled evenly for performance. " : ""}
                {chart.truncated > 0
                  ? `${formatNumber(chart.truncated)} more groups not shown${chart.kind === "pie" ? " (combined into “Other”)" : ""}.`
                  : ""}
              </p>
            )}
          </div>
        )
      )}
      <p className="text-2xs text-muted">
        Charts reflect the current search and filters. Values are aggregated directly; no inference is applied.
      </p>
    </div>
  );
}

function CleanPanel({
  profile,
  col,
  run,
}: {
  profile: DatasetProfile;
  col: number | null;
  run: (op: CleanOp) => void;
}) {
  const [colName, setColName] = useState("");
  const [findStr, setFindStr] = useState("");
  const [replaceStr, setReplaceStr] = useState("");
  const [scope, setScope] = useState<"all" | "column">("all");
  const [useRegex, setUseRegex] = useState(false);
  const [caseSens, setCaseSens] = useState(false);
  const [wholeCell, setWholeCell] = useState(false);
  const [convertTo, setConvertTo] = useState<"number" | "integer" | "boolean" | "date" | "text">("number");
  const [fillVal, setFillVal] = useState("");
  const [splitDelim, setSplitDelim] = useState(",");
  const [mergeCols, setMergeCols] = useState<Set<number>>(() => new Set());
  const [mergeSep, setMergeSep] = useState(" ");
  const [mergeName, setMergeName] = useState("");

  const activeCol = col !== null ? profile.columns[col] : null;
  useEffect(() => {
    setColName(activeCol?.name ?? "");
  }, [activeCol?.name]);

  return (
    <>
      <PanelSection title="Clean dataset">
        <div className="grid grid-cols-2 gap-1.5">
          <Button
            size="sm"
            onClick={() => run({ op: "trim", cols: "all" })}
            tooltip="Trim and collapse whitespace in every cell"
          >
            Trim spaces
          </Button>
          <Button
            size="sm"
            disabled={!profile.duplicateRows}
            onClick={() => run({ op: "dedupe" })}
            tooltip="Remove exact duplicate rows"
          >
            Dedupe{profile.duplicateRows ? ` (${formatNumber(profile.duplicateRows)})` : ""}
          </Button>
          <Button
            size="sm"
            onClick={() => run({ op: "removeEmptyRows" })}
            tooltip="Remove rows where every cell is empty"
          >
            Empty rows
          </Button>
          <Button
            size="sm"
            onClick={() => run({ op: "removeEmptyColumns" })}
            tooltip="Remove columns where every cell is empty"
          >
            Empty columns
          </Button>
        </div>
      </PanelSection>
      <PanelSection title="Find & replace" collapsible>
        <Input aria-label="Find" placeholder="Find" value={findStr} onChange={(e) => setFindStr(e.target.value)} />
        <Input
          aria-label="Replace with"
          placeholder="Replace with"
          value={replaceStr}
          onChange={(e) => setReplaceStr(e.target.value)}
        />
        <SegmentedControl
          label="Scope"
          size="xs"
          value={scope}
          onChange={setScope}
          options={[
            { value: "all", label: "All columns" },
            { value: "column", label: activeCol ? `“${activeCol.name}”` : "Selected column", disabled: !activeCol },
          ]}
        />
        <div className="flex flex-wrap gap-x-3 gap-y-1">
          <Checkbox label="Regex" checked={useRegex} onChange={setUseRegex} />
          <Checkbox label="Match case" checked={caseSens} onChange={setCaseSens} />
          <Checkbox label="Whole cell" checked={wholeCell} onChange={setWholeCell} />
        </div>
        <Button
          size="sm"
          disabled={!findStr}
          onClick={() => {
            try {
              if (useRegex) new RegExp(findStr);
            } catch {
              toast("The regular expression is invalid", "error");
              return;
            }
            run({
              op: "findReplace",
              cols: scope === "column" && col !== null ? [col] : "all",
              find: findStr,
              replace: replaceStr,
              regex: useRegex,
              caseSensitive: caseSens,
              wholeCell,
            });
          }}
        >
          Replace all
        </Button>
      </PanelSection>
      <PanelSection title={activeCol ? `Column · ${activeCol.name}` : "Column"} collapsible>
        {activeCol && col !== null ? (
          <>
            <div className="flex gap-1.5">
              <Input aria-label="Column name" value={colName} onChange={(e) => setColName(e.target.value)} />
              <Button
                size="sm"
                disabled={!colName.trim() || colName === activeCol.name}
                onClick={() => run({ op: "rename", col, name: colName })}
              >
                Rename
              </Button>
            </div>
            <div className="flex gap-1.5">
              <Button size="xs" onClick={() => run({ op: "case", col, mode: "upper" })}>
                UPPER
              </Button>
              <Button size="xs" onClick={() => run({ op: "case", col, mode: "lower" })}>
                lower
              </Button>
              <Button size="xs" onClick={() => run({ op: "case", col, mode: "title" })}>
                Title
              </Button>
            </div>
            <div className="flex gap-1.5">
              <Select
                aria-label="Convert to type"
                value={convertTo}
                onChange={(e) => setConvertTo(e.target.value as typeof convertTo)}
                className="flex-1"
              >
                <option value="number">Number</option>
                <option value="integer">Integer</option>
                <option value="boolean">Boolean</option>
                <option value="date">Date (ISO)</option>
                <option value="text">Text</option>
              </Select>
              <Button size="sm" onClick={() => run({ op: "convert", col, to: convertTo })}>
                Convert
              </Button>
            </div>
            <div className="flex gap-1.5">
              <Input
                aria-label="Fill missing with"
                placeholder="Fill missing with…"
                value={fillVal}
                onChange={(e) => setFillVal(e.target.value)}
              />
              <Button
                size="sm"
                disabled={!activeCol.missing}
                onClick={() => run({ op: "fillMissing", col, value: fillVal })}
              >
                Fill {activeCol.missing ? formatNumber(activeCol.missing) : ""}
              </Button>
            </div>
            <div className="flex gap-1.5">
              <Input
                aria-label="Split delimiter"
                value={splitDelim}
                onChange={(e) => setSplitDelim(e.target.value)}
                className="w-16 font-mono"
              />
              <Button
                size="sm"
                className="flex-1"
                disabled={!splitDelim}
                onClick={() => run({ op: "split", col, delimiter: splitDelim, keep: false })}
              >
                Split column
              </Button>
            </div>
            <Button size="sm" variant="danger" icon={Trash2} onClick={() => run({ op: "deleteColumn", col })}>
              Delete column
            </Button>
          </>
        ) : (
          <p className="text-xs text-muted">Select a column header to rename, convert, split or delete it.</p>
        )}
      </PanelSection>
      <PanelSection title="Merge columns" collapsible defaultOpen={false}>
        <div className="flex max-h-40 flex-col gap-1 overflow-y-auto">
          {profile.columns.map((c) => (
            <Checkbox
              key={c.index}
              label={c.name}
              checked={mergeCols.has(c.index)}
              onChange={(checked) =>
                setMergeCols((prev) => {
                  const next = new Set(prev);
                  if (checked) next.add(c.index);
                  else next.delete(c.index);
                  return next;
                })
              }
            />
          ))}
        </div>
        <div className="flex gap-1.5">
          <Input
            aria-label="Separator"
            value={mergeSep}
            onChange={(e) => setMergeSep(e.target.value)}
            className="w-16 font-mono"
            placeholder="sep"
          />
          <Input
            aria-label="New column name"
            value={mergeName}
            onChange={(e) => setMergeName(e.target.value)}
            placeholder="New column name"
          />
        </div>
        <Button
          size="sm"
          disabled={mergeCols.size < 2}
          onClick={() => {
            run({ op: "merge", cols: [...mergeCols], separator: mergeSep, name: mergeName, keep: false });
            setMergeCols(new Set());
          }}
        >
          Merge {mergeCols.size || ""} columns
        </Button>
      </PanelSection>
    </>
  );
}

export default function CsvStudioTool({
  initial,
  preset,
}: {
  initial?: { files?: File[]; text?: string };
  preset?: Record<string, unknown>;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [profile, setProfile] = useState<DatasetProfile | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [progress, setProgress] = useState<{ done: number; total: number; label?: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ErrorInfo | null>(null);
  const [version, setVersion] = useState(0);
  const [canUndo, setCanUndo] = useState(false);
  const [tab, setTab] = useState<"table" | "columns" | "chart">(
    presetString(preset, "tab", ["table", "columns", "chart"] as const) ?? "table",
  );
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<CsvFilter[]>([]);
  const [sort, setSort] = useState<SortState>(null);
  const [selectedCol, setSelectedCol] = useState<number | null>(null);
  const [selectedStats, setSelectedStats] = useState<ColStats | null>(null);
  const [matchCount, setMatchCount] = useState(0);
  const [filterOp, setFilterOp] = useState<QueryFilterOp>("contains");
  const [filterVal, setFilterVal] = useState("");
  const [exportFmt, setExportFmt] = useState<"csv" | "tsv" | "json">("csv");
  const [onlyVisible, setOnlyVisible] = useState(false);
  const [hasHeader, setHasHeader] = useState(true);
  const loadCtrlRef = useRef<AbortController | null>(null);

  const stem = file ? baseName(file.name) : "data";
  const debouncedSearch = useDebounced(search, 200);
  const query = useMemo<QuerySpec>(
    () => ({ search: debouncedSearch, filters, sort }),
    [debouncedSearch, filters, sort],
  );
  const gridVersion = `${version}:${JSON.stringify(query)}`;

  const openCsv = useCallback(async (f: File, opts: { header?: boolean } = {}) => {
    loadCtrlRef.current?.abort();
    const ctrl = new AbortController();
    loadCtrlRef.current = ctrl;
    setFile(f);
    setLoading(true);
    setError(null);
    setProfile(null);
    setFilters([]);
    setSort(null);
    setSearch("");
    setSelectedCol(null);
    try {
      const res = (await csvWorker.call(
        "load",
        { file: f, header: opts.header ?? true },
        { signal: ctrl.signal, onProgress: setProgress, hardCancel: true },
      )) as { profile: DatasetProfile; warnings: string[] };
      if (!res.profile.columnCount) throw new Error("empty");
      setProfile(res.profile);
      setWarnings(res.warnings);
      setVersion((v) => v + 1);
      setCanUndo(false);
    } catch (err) {
      if (isAbortError(err)) setFile(null);
      else setError(describeError(err, COMMON_ERRORS.csvParse));
    } finally {
      setLoading(false);
      setProgress(null);
    }
  }, []);

  const initRef = useRef(false);
  useEffect(() => {
    if (!initRef.current && initial) {
      initRef.current = true;
      if (initial.files?.[0]) void openCsv(initial.files[0]);
      else if (initial.text) void openCsv(new File([initial.text], "pasted.csv", { type: "text/csv" }));
    }
  }, [initial, openCsv]);

  const { open, input } = useFilePicker({
    accept: ".csv,.tsv,.txt,text/csv,text/tab-separated-values",
    onFiles: (files) => files[0] && void openCsv(files[0]),
  });
  useHotkey("mod+o", open);

  const fetchBlock = useCallback(
    async (offset: number, limit: number) => {
      const res = (await csvWorker.call("query", { q: query, offset, limit })) as {
        total: number;
        offset: number;
        rows: string[][];
        rowIds: number[];
      };
      setMatchCount(res.total);
      return res;
    },
    [query],
  );

  useEffect(() => {
    if (profile) void fetchBlock(0, 1);
  }, [profile, fetchBlock, version]);

  useEffect(() => {
    if (!profile || selectedCol === null || selectedCol >= profile.columnCount) {
      setSelectedStats(null);
      return;
    }
    let alive = true;
    setSelectedStats(null);
    csvWorker.call("stats", { col: selectedCol, q: query }).then((res) => {
      if (alive) setSelectedStats(res as ColStats);
    });
    return () => {
      alive = false;
    };
  }, [profile, selectedCol, query, version]);

  const runClean = async (op: CleanOp) => {
    try {
      const res = (await csvWorker.call("clean", { op })) as {
        profile: DatasetProfile;
        summary: string;
        canUndo: boolean;
      };
      setProfile(res.profile);
      setCanUndo(res.canUndo);
      setVersion((v) => v + 1);
      if (op.op === "deleteColumn" || op.op === "removeEmptyColumns" || op.op === "merge" || op.op === "split") {
        setSelectedCol(null);
        setFilters([]);
        setSort(null);
      }
      toast(res.summary, "success");
    } catch (err) {
      toast(err instanceof Error && err.message ? err.message : "That operation could not be applied", "error");
    }
  };

  const handleUndo = async () => {
    const res = (await csvWorker.call("undo", undefined)) as {
      profile: DatasetProfile | null;
      summary: string | null;
      canUndo: boolean;
    };
    if (res.profile) setProfile(res.profile);
    setCanUndo(res.canUndo);
    setVersion((v) => v + 1);
    setFilters([]);
    setSort(null);
    if (res.summary) toast(res.summary, "info");
  };

  useHotkey("mod+z", () => {
    if (canUndo) void handleUndo();
  });

  const handleExport = async () => {
    const blob = (await csvWorker.call("export", { format: exportFmt, q: query, onlyVisible })) as Blob;
    downloadBlob(blob, `${stem}-clean.${exportFmt}`);
  };

  const isFiltered = !!(debouncedSearch || filters.length);

  useToolStatus(
    loading
      ? { text: progress?.label ?? "Loading…", tone: "busy" }
      : profile
        ? `${formatNumber(profile.rowCount)} rows × ${profile.columnCount} columns${isFiltered ? ` · ${formatNumber(matchCount)} match` : ""} · ${formatBytes(file?.size ?? 0)}`
        : "Open a CSV or TSV file",
  );

  if (!profile) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 p-6">
        {input}
        {loading ? (
          <ProgressCard title={`Opening ${file?.name ?? "file"}`} progress={progress} onCancel={() => loadCtrlRef.current?.abort()} />
        ) : (
          <>
            <FileDropZone
              onFiles={(files) => files[0] && void openCsv(files[0])}
              accept=".csv,.tsv,.txt,text/csv"
              title="Drop a CSV or TSV file"
              hint="Delimiter, column types, missing values and duplicates are detected automatically"
              icon={Table2}
              className="w-full max-w-xl"
            />
            {error && <ErrorNotice error={error} className="w-full max-w-xl" onDismiss={() => setError(null)} />}
          </>
        )}
      </div>
    );
  }

  const gridCols: GridCol[] = profile.columns.map((c) => ({
    name: c.name,
    width: Math.min(320, Math.max(96, 8 * c.name.length + 36)),
    numeric: c.type === "integer" || c.type === "number",
    badge: TYPE_LABEL[c.type],
  }));

  const activeColProfile = selectedCol !== null ? profile.columns[selectedCol] : null;
  const activeOpSpec = FILTER_OPS.find((o) => o.value === filterOp) ?? FILTER_OPS[0];

  const panel = (
    <>
      {tab === "table" && activeColProfile && selectedCol !== null && (
        <>
          <PanelSection
            title={activeColProfile.name}
            actions={<IconButton icon={X} label="Deselect column" size="xs" onClick={() => setSelectedCol(null)} />}
          >
            <ColumnStatsPanel stats={selectedStats} />
          </PanelSection>
          <PanelSection title="Filter this column">
            <div className="flex gap-1.5">
              <Select
                aria-label="Condition"
                value={filterOp}
                onChange={(e) => setFilterOp(e.target.value as QueryFilterOp)}
                className="w-32 shrink-0"
              >
                {FILTER_OPS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
              {activeOpSpec.needsValue && (
                <Input
                  aria-label="Filter value"
                  value={filterVal}
                  onChange={(e) => setFilterVal(e.target.value)}
                  placeholder="Value"
                />
              )}
            </div>
            <Button
              size="sm"
              icon={Filter}
              disabled={activeOpSpec.needsValue && !filterVal}
              onClick={() => {
                setFilters((prev) => [...prev, { col: selectedCol, op: filterOp, value: filterVal }]);
                setFilterVal("");
              }}
            >
              Add filter
            </Button>
          </PanelSection>
        </>
      )}
      <CleanPanel profile={profile} col={selectedCol} run={(op) => void runClean(op)} />
      <PanelSection title="Export">
        <SegmentedControl
          label="Export format"
          value={exportFmt}
          onChange={setExportFmt}
          options={[
            { value: "csv", label: "CSV" },
            { value: "tsv", label: "TSV" },
            { value: "json", label: "JSON" },
          ]}
        />
        <Switch label="Only rows matching search & filters" checked={onlyVisible} onChange={setOnlyVisible} disabled={!isFiltered} />
        <Button icon={Download} onClick={() => void handleExport()}>
          Download {exportFmt.toUpperCase()}
        </Button>
      </PanelSection>
      <PanelSection title="Parsing" collapsible defaultOpen={false}>
        <Switch
          label="First row is a header"
          checked={hasHeader}
          onChange={(checked) => {
            setHasHeader(checked);
            if (file) void openCsv(file, { header: checked });
          }}
        />
      </PanelSection>
    </>
  );

  const delimLabel =
    profile.delimiter === "\t"
      ? "Tab"
      : profile.delimiter === ","
        ? "Comma"
        : profile.delimiter === ";"
          ? "Semicolon"
          : profile.delimiter;

  return (
    <ToolLayout panel={panel} panelTitle="Data" panelWidth={300}>
      {input}
      <ToolActions>
        <Button size="sm" variant="ghost" icon={Undo2} disabled={!canUndo} onClick={() => void handleUndo()} shortcut="mod+z">
          Undo
        </Button>
        <Button size="sm" variant="ghost" onClick={open}>
          Open…
        </Button>
        <Button variant="primary" icon={Download} onClick={() => void handleExport()}>
          Export
        </Button>
      </ToolActions>
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-1 border-b border-border px-3 py-2 text-xs">
          <span className="font-medium text-primary">{file?.name}</span>
          <span className="text-secondary">
            <b className="font-medium text-primary tabular-nums">{formatNumber(profile.rowCount)}</b> rows
          </span>
          <span className="text-secondary">
            <b className="font-medium text-primary tabular-nums">{profile.columnCount}</b> columns
          </span>
          <span className={cn("text-secondary", profile.missingRatio > 0.05 && "text-warning")}>
            Missing values: {formatPercent(profile.missingRatio)}
          </span>
          <span className={cn("text-secondary", profile.duplicateRows > 0 && "text-warning")}>
            Duplicates: {formatNumber(profile.duplicateRows)}
          </span>
          <span className="text-muted">Delimiter: {delimLabel}</span>
        </div>
        {warnings.length > 0 && (
          <Notice tone="warning" className="m-3 mb-0">
            {warnings.join(" ")}
          </Notice>
        )}
        <div className="flex shrink-0 items-center gap-3 border-b border-border px-3">
          <Tabs
            label="View"
            value={tab}
            onChange={setTab}
            items={[
              { value: "table", label: "Table" },
              { value: "columns", label: "Columns" },
              { value: "chart", label: "Chart" },
            ]}
          />
          <div className="relative ml-auto w-64 max-sm:w-40">
            <Search className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted" aria-hidden="true" />
            <Input
              aria-label="Search all columns"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search rows"
              className="pl-7"
            />
          </div>
        </div>
        {(filters.length > 0 || sort) && (
          <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-border px-3 py-1.5">
            {filters.map((flt, idx) => (
              <span
                key={idx}
                className="flex h-6 items-center gap-1 rounded-sm bg-primary/10 pr-0.5 pl-2 text-xs text-primary"
              >
                {profile.columns[flt.col]?.name} {FILTER_OPS.find((o) => o.value === flt.op)?.label}{" "}
                {flt.value && `“${flt.value}”`}
                <ShadcnButton
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Remove filter"
                  onClick={() => setFilters((prev) => prev.filter((_, i) => i !== idx))}
                  className="size-5 rounded p-0.5 hover:bg-primary/20"
                >
                  <X className="size-3" aria-hidden="true" />
                </ShadcnButton>
              </span>
            ))}
            {sort && (
              <span className="flex h-6 items-center gap-1 rounded-sm bg-muted pr-0.5 pl-2 text-xs text-secondary">
                Sorted by {profile.columns[sort.col]?.name} ({sort.dir})
                <ShadcnButton
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Clear sort"
                  onClick={() => setSort(null)}
                  className="size-5 rounded p-0.5"
                >
                  <X className="size-3" aria-hidden="true" />
                </ShadcnButton>
              </span>
            )}
            <span className="ml-auto text-2xs text-muted">
              {formatNumber(matchCount)} of {formatNumber(profile.rowCount)} rows
            </span>
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-auto">
          {tab === "table" && matchCount === 0 && isFiltered && (
            <p className="p-8 text-center text-sm text-muted">No rows match the current search and filters.</p>
          )}
          {tab === "table" && (matchCount > 0 || !isFiltered) && (
            <VirtualGrid
              label={`${file?.name} data`}
              columns={gridCols}
              total={matchCount}
              fetchBlock={fetchBlock}
              version={gridVersion}
              sort={sort}
              onSort={(colIdx) =>
                setSort((curr) =>
                  curr?.col !== colIdx
                    ? { col: colIdx, dir: "asc" }
                    : curr.dir === "asc"
                      ? { col: colIdx, dir: "desc" }
                      : null,
                )
              }
              selectedCol={selectedCol}
              onSelectCol={(colIdx) => setSelectedCol((curr) => (curr === colIdx ? null : colIdx))}
            />
          )}
          {tab === "columns" && (
            <ColumnsOverview
              profile={profile}
              version={version}
              onSelect={(colIdx) => {
                setSelectedCol(colIdx);
                setTab("table");
              }}
            />
          )}
          {tab === "chart" && <ChartView profile={profile} query={query} version={version} name={stem} />}
        </div>
      </div>
    </ToolLayout>
  );
}
