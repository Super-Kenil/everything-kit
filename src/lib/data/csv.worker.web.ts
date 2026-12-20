import { exposeWorker } from "@/lib/workers/expose";
import {
  applyClean,
  chartData,
  columnStats,
  parseCsv,
  profileDataset,
  queryIndexes,
  toDelimited,
  toJsonRecords,
  type ChartSpec,
  type CleanOp,
  type Dataset,
  type DatasetProfile,
  type QuerySpec,
} from "./csv-engine";

let currentDataset: Dataset = { columns: [], rows: [] };
let currentProfile: DatasetProfile | null = null;
let currentDelimiter = ",";
const undoStack: Array<{ ds: Dataset; label: string }> = [];
let lastQueryKey = "";
let lastIndexes: Uint32Array = new Uint32Array(0);

const columnTypes = () => currentProfile?.columns.map((c) => c.type) ?? [];

function setDataset(ds: Dataset) {
  currentDataset = ds;
  currentProfile = profileDataset(ds, currentDelimiter);
  lastQueryKey = "";
}

function runQuery(q: QuerySpec) {
  const key = JSON.stringify(q);
  if (key !== lastQueryKey) {
    lastIndexes = queryIndexes(currentDataset, columnTypes(), q);
    lastQueryKey = key;
  }
  return lastIndexes;
}

exposeWorker({
  async load({ file, delimiter, header }: { file: Blob; delimiter?: string; header?: boolean }, ctx) {
    ctx.progress(0, 100, "Reading file…");
    const text = await file.text();
    ctx.check();
    const parsed = parseCsv(text, { delimiter, header }, (f) => ctx.progress(Math.round(80 * f), 100, "Parsing…"));
    ctx.check();
    currentDelimiter = parsed.delimiter;
    undoStack.length = 0;
    ctx.progress(85, 100, "Profiling columns…");
    setDataset(parsed.dataset);
    return { profile: currentProfile!, warnings: parsed.warnings };
  },

  query({ q, offset, limit }: { q: QuerySpec; offset: number; limit: number }) {
    const idxs = runQuery(q);
    const end = Math.min(idxs.length, offset + limit);
    const rows: string[][] = [];
    const rowIds: number[] = [];
    for (let i = offset; i < end; i++) {
      rows.push(currentDataset.rows[idxs[i]]);
      rowIds.push(idxs[i]);
    }
    return { total: idxs.length, offset, rows, rowIds };
  },

  stats({ col, q }: { col: number; q?: QuerySpec }) {
    const type = columnTypes()[col];
    if (q && (q.search || q.filters?.length)) {
      const idxs = runQuery(q);
      return columnStats({ columns: currentDataset.columns, rows: Array.from(idxs, (i) => currentDataset.rows[i]) }, col, type);
    }
    return columnStats(currentDataset, col, type);
  },

  chart: ({ spec, q }: { spec: ChartSpec; q: QuerySpec }) => chartData(currentDataset, runQuery(q), spec),

  clean({ op }: { op: CleanOp }) {
    const { dataset, summary } = applyClean(currentDataset, op);
    undoStack.push({ ds: currentDataset, label: summary });
    if (undoStack.length > 8) undoStack.shift();
    setDataset(dataset);
    return { profile: currentProfile!, summary, canUndo: undoStack.length > 0 };
  },

  undo() {
    const prev = undoStack.pop();
    if (!prev) return { profile: currentProfile, summary: null, canUndo: false };
    setDataset(prev.ds);
    return { profile: currentProfile!, summary: `Undid: ${prev.label}`, canUndo: undoStack.length > 0 };
  },

  export({ format, q, onlyVisible }: { format: "csv" | "tsv" | "json"; q: QuerySpec; onlyVisible?: boolean }) {
    const idxs = onlyVisible ? runQuery(q) : undefined;
    const text =
      format === "json"
        ? toJsonRecords(currentDataset, columnTypes(), idxs)
        : toDelimited(currentDataset, format === "tsv" ? "\t" : currentDelimiter === "\t" ? "," : currentDelimiter, idxs);
    const mime = format === "json" ? "application/json" : format === "tsv" ? "text/tab-separated-values" : "text/csv";
    return new Blob([format === "json" ? text : "\uFEFF" + text], { type: `${mime};charset=utf-8` });
  },
});
