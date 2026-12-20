import Papa from "papaparse";

export type ColumnType = "integer" | "number" | "boolean" | "date" | "text" | "empty";

export interface Dataset {
  columns: string[];
  rows: string[][];
}

export interface ColumnProfile {
  index: number;
  name: string;
  type: ColumnType;
  missing: number;
  unique: number;
}

export interface DatasetProfile {
  rowCount: number;
  columnCount: number;
  columns: ColumnProfile[];
  missingCells: number;
  missingRatio: number;
  duplicateRows: number;
  delimiter: string;
}

function dedupeColumnNames(names: string[]): string[] {
  const counts = new Map<string, number>();
  return names.map((name) => {
    const n = counts.get(name) ?? 0;
    counts.set(name, n + 1);
    return n ? `${name} (${n + 1})` : name;
  });
}

const INT_RE = /^[-+]?\d{1,3}(,\d{3})+$|^[-+]?\d+$/;
const NUM_RE = /^[-+]?(\d{1,3}(,\d{3})+|\d*)(\.\d+)?([eE][-+]?\d+)?$/;
const BOOL_RE = /^(true|false|yes|no|y|n|t|f)$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$|^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}$/;
const isMissing = (v: string) => v === "" || /^(na|n\/a|null|nan|none|-)$/i.test(v.trim());

function parseNum(raw: string): number {
  const clean = raw.trim().replace(/,(?=\d{3}\b)/g, "");
  return clean && /\d/.test(clean) ? Number(clean) : NaN;
}

function buildHistogram(nums: number[], bins = 20) {
  if (!nums.length) return [];
  let min = Infinity;
  let max = -Infinity;
  for (const x of nums) {
    if (x < min) min = x;
    if (x > max) max = x;
  }
  if (min === max) return [{ from: min, to: max, count: nums.length }];
  const step = (max - min) / bins;
  const out = Array.from({ length: bins }, (_, i) => ({ from: min + i * step, to: min + (i + 1) * step, count: 0 }));
  for (const x of nums) out[Math.min(bins - 1, Math.floor((x - min) / step))].count++;
  return out;
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
const toTitleCase = (s: string) => s.toLowerCase().replace(/(^|[\s\-_/(])(\p{L})/gu, (_, p, ch: string) => p + ch.toUpperCase());

export type CleanOp =
  | { op: "trim"; cols: "all" | number[] }
  | { op: "dedupe" }
  | { op: "removeEmptyRows" }
  | { op: "removeEmptyColumns" }
  | { op: "findReplace"; cols: "all" | number[]; find: string; replace: string; regex?: boolean; caseSensitive?: boolean; wholeCell?: boolean }
  | { op: "rename"; col: number; name: string }
  | { op: "case"; col: number; mode: "upper" | "lower" | "title" }
  | { op: "split"; col: number; delimiter: string; keep?: boolean }
  | { op: "merge"; cols: number[]; name: string; separator: string; keep?: boolean }
  | { op: "convert"; col: number; to: "number" | "integer" | "boolean" | "date" | "text" }
  | { op: "deleteColumn"; col: number }
  | { op: "fillMissing"; col: number; value: string }
  | { op: "deleteRows"; indexes: number[] };

export function applyClean(ds: Dataset, spec: CleanOp): { dataset: Dataset; summary: string } {
  const rowCount = ds.rows.length;
  const targetCols = (cols: "all" | number[]) => (cols === "all" ? ds.columns.map((_, i) => i) : cols);

  switch (spec.op) {
    case "trim": {
      const cols = targetCols(spec.cols);
      let changed = 0;
      const rows = ds.rows.map((row) => {
        let next = row;
        for (const c of cols) {
          const val = row[c].trim().replace(/\s{2,}/g, " ");
          if (val !== row[c]) {
            if (next === row) next = [...row];
            next[c] = val;
            changed++;
          }
        }
        return next;
      });
      return { dataset: { columns: ds.columns.map((c) => c.trim()), rows }, summary: `Trimmed whitespace in ${changed.toLocaleString()} cells` };
    }
    case "dedupe": {
      const seen = new Set<string>();
      const rows = ds.rows.filter((r) => {
        const key = r.join("\x01");
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      return { dataset: { columns: ds.columns, rows }, summary: `Removed ${(rowCount - rows.length).toLocaleString()} duplicate rows` };
    }
    case "removeEmptyRows": {
      const rows = ds.rows.filter((r) => r.some((cell) => !isMissing(cell)));
      return { dataset: { columns: ds.columns, rows }, summary: `Removed ${(rowCount - rows.length).toLocaleString()} empty rows` };
    }
    case "removeEmptyColumns": {
      const keep = ds.columns.map((_, col) => ds.rows.some((r) => !isMissing(r[col])));
      const dropped = keep.filter((k) => !k).length;
      return {
        dataset: { columns: ds.columns.filter((_, i) => keep[i]), rows: ds.rows.map((r) => r.filter((_, i) => keep[i])) },
        summary: `Removed ${dropped} empty column${dropped === 1 ? "" : "s"}`,
      };
    }
    case "findReplace": {
      const cols = targetCols(spec.cols);
      const flags = spec.caseSensitive ? "g" : "gi";
      const escaped = spec.regex ? spec.find : spec.find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = new RegExp(spec.wholeCell ? `^(?:${escaped})$` : escaped, flags);
      let changed = 0;
      const rows = ds.rows.map((row) => {
        let next = row;
        for (const c of cols) {
          re.lastIndex = 0;
          if (!re.test(row[c])) continue;
          re.lastIndex = 0;
          const val = row[c].replace(re, spec.replace);
          if (val !== row[c]) {
            if (next === row) next = [...row];
            next[c] = val;
            changed++;
          }
        }
        return next;
      });
      return { dataset: { columns: ds.columns, rows }, summary: `Replaced in ${changed.toLocaleString()} cells` };
    }
    case "rename": {
      const cols = [...ds.columns];
      const prev = cols[spec.col];
      cols[spec.col] = spec.name.trim() || prev;
      return { dataset: { columns: dedupeColumnNames(cols), rows: ds.rows }, summary: `Renamed “${prev}” to “${cols[spec.col]}”` };
    }
    case "case": {
      const fn = spec.mode === "upper" ? (s: string) => s.toUpperCase() : spec.mode === "lower" ? (s: string) => s.toLowerCase() : toTitleCase;
      const rows = ds.rows.map((r) => {
        const next = [...r];
        next[spec.col] = fn(r[spec.col]);
        return next;
      });
      return { dataset: { columns: ds.columns, rows }, summary: `Changed case of “${ds.columns[spec.col]}”` };
    }
    case "split": {
      const partsList = ds.rows.map((r) => (spec.delimiter ? r[spec.col].split(spec.delimiter) : [r[spec.col]]));
      const maxParts = Math.min(50, Math.max(1, ...partsList.map((p) => p.length)));
      const colName = ds.columns[spec.col];
      const newHeaders = Array.from({ length: maxParts }, (_, i) => `${colName} ${i + 1}`);
      const before = ds.columns.slice(0, spec.col + +Boolean(spec.keep));
      const after = ds.columns.slice(spec.col + 1);
      const rows = ds.rows.map((r, idx) => {
        const parts = partsList[idx];
        const expanded = Array.from({ length: maxParts }, (_, i) =>
          (i === maxParts - 1 ? parts.slice(i).join(spec.delimiter) : (parts[i] ?? "")).trim()
        );
        return [...r.slice(0, spec.col + +Boolean(spec.keep)), ...expanded, ...r.slice(spec.col + 1)];
      });
      return { dataset: { columns: dedupeColumnNames([...before, ...newHeaders, ...after]), rows }, summary: `Split “${colName}” into ${maxParts} columns` };
    }
    case "merge": {
      const cols = [...spec.cols].sort((a, b) => a - b);
      const name = spec.name.trim() || cols.map((c) => ds.columns[c]).join(" ");
      const keepCol = (idx: number) => spec.keep || !cols.includes(idx);
      return {
        dataset: {
          columns: dedupeColumnNames([...ds.columns.filter((_, i) => keepCol(i)), name]),
          rows: ds.rows.map((r) => [
            ...r.filter((_, i) => keepCol(i)),
            cols
              .map((c) => r[c])
              .filter((v) => v !== "")
              .join(spec.separator),
          ]),
        },
        summary: `Merged ${cols.length} columns into “${name}”`,
      };
    }
    case "convert": {
      let failed = 0;
      const rows = ds.rows.map((r) => {
        const next = [...r];
        const raw = r[spec.col];
        if (isMissing(raw)) {
          next[spec.col] = "";
          return next;
        }
        switch (spec.to) {
          case "number": {
            const v = parseNum(raw);
            if (!Number.isFinite(v)) {
              failed++;
              next[spec.col] = "";
            } else next[spec.col] = String(v);
            break;
          }
          case "integer": {
            const v = parseNum(raw);
            if (!Number.isFinite(v)) {
              failed++;
              next[spec.col] = "";
            } else next[spec.col] = String(Math.round(v));
            break;
          }
          case "boolean":
            if (/^(true|yes|y|t|1)$/i.test(raw.trim())) next[spec.col] = "true";
            else if (/^(false|no|n|f|0)$/i.test(raw.trim())) next[spec.col] = "false";
            else {
              failed++;
              next[spec.col] = "";
            }
            break;
          case "date": {
            const ts = Date.parse(raw);
            if (Number.isNaN(ts)) {
              failed++;
              next[spec.col] = "";
            } else {
              const d = new Date(ts);
              next[spec.col] = /\d{1,2}:\d{2}/.test(raw) ? d.toISOString() : d.toISOString().slice(0, 10);
            }
            break;
          }
          case "text":
            next[spec.col] = String(raw);
            break;
        }
        return next;
      });
      return {
        dataset: { columns: ds.columns, rows },
        summary: `Converted “${ds.columns[spec.col]}” to ${spec.to}${failed ? ` · ${failed.toLocaleString()} values could not be converted and were cleared` : ""}`,
      };
    }
    case "deleteColumn":
      return {
        dataset: { columns: ds.columns.filter((_, i) => i !== spec.col), rows: ds.rows.map((r) => r.filter((_, i) => i !== spec.col)) },
        summary: `Deleted column “${ds.columns[spec.col]}”`,
      };
    case "fillMissing": {
      let count = 0;
      const rows = ds.rows.map((r) => {
        if (!isMissing(r[spec.col])) return r;
        count++;
        const next = [...r];
        next[spec.col] = spec.value;
        return next;
      });
      return { dataset: { columns: ds.columns, rows }, summary: `Filled ${count.toLocaleString()} missing values in “${ds.columns[spec.col]}”` };
    }
    case "deleteRows": {
      const drop = new Set(spec.indexes);
      const rows = ds.rows.filter((_, idx) => !drop.has(idx));
      return { dataset: { columns: ds.columns, rows }, summary: `Deleted ${(rowCount - rows.length).toLocaleString()} rows` };
    }
  }
}

export interface ChartSpec {
  kind: "bar" | "line" | "area" | "pie" | "scatter" | "histogram";
  x: number;
  y: number | null;
  agg: "count" | "sum" | "mean" | "min" | "max";
  limit?: number;
}

export function chartData(ds: Dataset, indexes: Uint32Array | number[], spec: ChartSpec) {
  const xLabel = ds.columns[spec.x];
  const yColName = spec.y === null ? "" : ds.columns[spec.y];

  if (spec.kind === "histogram") {
    const nums: number[] = [];
    for (let i = 0; i < indexes.length; i++) {
      const v = parseNum(ds.rows[indexes[i]][spec.x]);
      if (Number.isFinite(v)) nums.push(v);
    }
    const bins = buildHistogram(nums, 24);
    const fmtBin = (v: number) => Number(v.toPrecision(4)).toLocaleString();
    return {
      kind: "histogram" as const,
      points: bins.map((b) => ({ label: `${fmtBin(b.from)}–${fmtBin(b.to)}`, x: b.from, value: b.count })),
      xLabel,
      yLabel: "Count",
      truncated: 0,
    };
  }

  if (spec.kind === "scatter") {
    if (spec.y === null) return { kind: "scatter" as const, points: [], xLabel, yLabel: "", truncated: 0 };
    const pts: Array<{ label: string; x: number; value: number }> = [];
    const stride = Math.max(1, Math.floor(indexes.length / 3000));
    for (let i = 0; i < indexes.length; i += stride) {
      const row = ds.rows[indexes[i]];
      const xv = parseNum(row[spec.x]);
      const yv = parseNum(row[spec.y]);
      if (Number.isFinite(xv) && Number.isFinite(yv)) pts.push({ label: "", x: xv, value: yv });
    }
    return { kind: "scatter" as const, points: pts, xLabel, yLabel: yColName, truncated: 0, sampled: stride > 1 };
  }

  const buckets = new Map<string, { sum: number; count: number; min: number; max: number }>();
  for (let i = 0; i < indexes.length; i++) {
    const row = ds.rows[indexes[i]];
    const key = isMissing(row[spec.x]) ? "(empty)" : row[spec.x];
    const b = buckets.get(key) ?? { sum: 0, count: 0, min: Infinity, max: -Infinity };
    if (spec.agg === "count" || spec.y === null) {
      b.count++;
    } else {
      const v = parseNum(row[spec.y]);
      if (Number.isFinite(v)) {
        b.sum += v;
        b.count++;
        if (v < b.min) b.min = v;
        if (v > b.max) b.max = v;
      }
    }
    buckets.set(key, b);
  }

  let points = [...buckets.entries()]
    .map(([label, b]) => ({
      label,
      x: parseNum(label),
      value:
        spec.agg === "count" || spec.y === null
          ? b.count
          : spec.agg === "sum"
            ? b.sum
            : spec.agg === "mean"
              ? b.count
                ? b.sum / b.count
                : 0
              : spec.agg === "min"
                ? b.min
                : b.max,
    }))
    .filter((p) => Number.isFinite(p.value));

  const yLabel = spec.agg === "count" || spec.y === null ? "Count" : `${spec.agg} of ${yColName}`;

  if (spec.kind === "line" || spec.kind === "area") {
    const allNum = points.every((p) => Number.isFinite(p.x));
    const allDate = !allNum && points.every((p) => !Number.isNaN(Date.parse(p.label)));
    points.sort((a, b) => (allNum ? a.x - b.x : allDate ? Date.parse(a.label) - Date.parse(b.label) : collator.compare(a.label, b.label)));
    const limit = spec.limit ?? 2000;
    const truncated = Math.max(0, points.length - limit);
    return { kind: spec.kind, points: points.slice(0, limit), xLabel, yLabel, truncated };
  }

  points.sort((a, b) => b.value - a.value);
  const limit = spec.limit ?? (spec.kind === "pie" ? 8 : 30);
  let truncated = 0;
  if (points.length > limit) {
    truncated = points.length - limit;
    if (spec.kind === "pie") {
      const restSum = points.slice(limit - 1).reduce((s, p) => s + p.value, 0);
      points = [...points.slice(0, limit - 1), { label: "Other", x: NaN, value: restSum }];
    } else {
      points = points.slice(0, limit);
    }
  }
  return { kind: spec.kind, points, xLabel, yLabel, truncated };
}

export function columnStats(ds: Dataset, col: number, type: ColumnType) {
  let minStr: string | undefined;
  let maxStr: string | undefined;
  const freq = new Map<string, number>();
  const nums: number[] = [];
  let missing = 0;
  let minLen = Infinity;
  let maxLen = 0;

  for (const row of ds.rows) {
    const val = row[col] ?? "";
    if (isMissing(val)) {
      missing++;
      continue;
    }
    freq.set(val, (freq.get(val) ?? 0) + 1);
    if (val.length < minLen) minLen = val.length;
    if (val.length > maxLen) maxLen = val.length;
    if (type === "integer" || type === "number") {
      const n = parseNum(val);
      if (Number.isFinite(n)) nums.push(n);
    } else if (type === "date" || type === "text") {
      if (minStr === undefined || val < minStr) minStr = val;
      if (maxStr === undefined || val > maxStr) maxStr = val;
    }
  }

  const top = [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
  const base = {
    name: ds.columns[col],
    type,
    count: ds.rows.length - missing,
    missing,
    unique: freq.size,
    top,
    minLength: Number.isFinite(minLen) ? minLen : undefined,
    maxLength: maxLen || undefined,
  };

  if (nums.length) {
    const sorted = Float64Array.from(nums).sort();
    let sum = 0;
    for (const v of nums) sum += v;
    const mean = sum / nums.length;
    let sq = 0;
    for (const v of nums) sq += (v - mean) ** 2;
    const mid = (sorted.length - 1) * 0.5;
    const lo = Math.floor(mid);
    const hi = Math.ceil(mid);
    const median = sorted[lo] + (sorted[hi] - sorted[lo]) * (mid - lo);
    return {
      ...base,
      min: sorted[0],
      max: sorted[sorted.length - 1],
      sum,
      mean,
      median,
      std: nums.length > 1 ? Math.sqrt(sq / (nums.length - 1)) : 0,
      histogram: buildHistogram(nums),
    };
  }
  return { ...base, min: minStr, max: maxStr };
}

export function parseCsv(text: string, opts: { delimiter?: string; header?: boolean } = {}, onFraction?: (f: number) => void) {
  const clean = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let fixedRows = 0;
  let delimiter = opts.delimiter ?? "";
  let lastReport = 0;
  const warnings: string[] = [];

  Papa.parse<string[]>(clean, {
    delimiter: opts.delimiter || "",
    delimitersToGuess: [",", "\t", ";", "|"],
    skipEmptyLines: "greedy",
    step: (res) => {
      rows.push(res.data);
      if (res.errors.length && warnings.length < 5) warnings.push(`Row ${rows.length}: ${res.errors[0].message}`);
      if (!delimiter) delimiter = res.meta.delimiter;
      if (onFraction && rows.length - lastReport > 5000) {
        lastReport = rows.length;
        onFraction(res.meta.cursor / clean.length);
      }
    },
  });

  if (!rows.length) return { dataset: { columns: [], rows: [] }, delimiter: delimiter || ",", warnings: ["The file contains no rows."] };

  const hasHeader = opts.header ?? true;
  const maxSampleCols = Math.max(...rows.slice(0, 1000).map((r) => r.length));
  const rawHeader = hasHeader ? rows.shift()! : Array.from({ length: maxSampleCols }, (_, i) => `Column ${i + 1}`);
  const colCount = Math.max(rawHeader.length, maxSampleCols);
  const columns = dedupeColumnNames(Array.from({ length: colCount }, (_, i) => (rawHeader[i] ?? "").trim() || `Column ${i + 1}`));

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (r.length !== colCount) {
      fixedRows++;
      if (r.length < colCount) while (r.length < colCount) r.push("");
      else rows[i] = r.slice(0, colCount);
    }
  }

  const outWarnings = [...warnings];
  if (fixedRows) {
    outWarnings.push(`${fixedRows.toLocaleString()} row${fixedRows === 1 ? " had" : "s had"} a different number of fields and ${fixedRows === 1 ? "was" : "were"} padded or trimmed.`);
  }
  return { dataset: { columns, rows }, delimiter: delimiter || ",", warnings: outWarnings };
}

function classifyCell(raw: string): ColumnType {
  const s = raw.trim();
  if (isMissing(s)) return "empty";
  if (INT_RE.test(s)) return "integer";
  if (NUM_RE.test(s) && /\d/.test(s)) return "number";
  if (BOOL_RE.test(s)) return "boolean";
  if (DATE_RE.test(s) && !Number.isNaN(Date.parse(s.replace(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/, "$3-$2-$1")))) return "date";
  return "text";
}

function inferColumnType(rows: string[][], col: number, maxSamples = 5000): ColumnType {
  const counts: Record<ColumnType, number> = { integer: 0, number: 0, boolean: 0, date: 0, text: 0, empty: 0 };
  const step = Math.max(1, Math.floor(rows.length / maxSamples));
  let sampled = 0;
  for (let i = 0; i < rows.length; i += step) {
    counts[classifyCell(rows[i][col] ?? "")]++;
    sampled++;
  }
  const nonEmpty = sampled - counts.empty;
  if (nonEmpty === 0) return "empty";
  if (counts.integer / nonEmpty >= 0.9) return "integer";
  if ((counts.integer + counts.number) / nonEmpty >= 0.9) return "number";
  if (counts.boolean / nonEmpty >= 0.9) return "boolean";
  if (counts.date / nonEmpty >= 0.9) return "date";
  return "text";
}

export function profileDataset(ds: Dataset, delimiter = ","): DatasetProfile {
  let missingCells = 0;
  const columns: ColumnProfile[] = ds.columns.map((name, index) => {
    let missing = 0;
    const uniq = new Set<string>();
    for (const r of ds.rows) {
      const val = r[index];
      if (isMissing(val)) missing++;
      else if (uniq.size < 100001) uniq.add(val);
    }
    missingCells += missing;
    return { index, name, type: inferColumnType(ds.rows, index), missing, unique: uniq.size };
  });

  const totalCells = ds.rows.length * ds.columns.length;
  const seenRows = new Set<string>();
  let duplicateRows = 0;
  for (const r of ds.rows) {
    const key = r.join("\x01");
    if (seenRows.has(key)) duplicateRows++;
    else seenRows.add(key);
  }

  return {
    rowCount: ds.rows.length,
    columnCount: ds.columns.length,
    columns,
    missingCells,
    missingRatio: totalCells ? missingCells / totalCells : 0,
    duplicateRows,
    delimiter,
  };
}

export type QueryFilterOp = "empty" | "notEmpty" | "contains" | "equals" | "notEquals" | "startsWith" | "gt" | "gte" | "lt" | "lte";

export interface QuerySpec {
  search?: string;
  filters?: Array<{ col: number; op: QueryFilterOp; value: string }>;
  sort?: { col: number; dir: "asc" | "desc" } | null;
}

function matchFilter(val: string, filter: { op: QueryFilterOp; value: string }, isNumeric: boolean): boolean {
  switch (filter.op) {
    case "empty":
      return isMissing(val);
    case "notEmpty":
      return !isMissing(val);
    case "contains":
      return val.toLowerCase().includes(filter.value.toLowerCase());
    case "equals":
      return isNumeric ? parseNum(val) === parseNum(filter.value) : val.toLowerCase() === filter.value.toLowerCase();
    case "notEquals":
      return isNumeric ? parseNum(val) !== parseNum(filter.value) : val.toLowerCase() !== filter.value.toLowerCase();
    case "startsWith":
      return val.toLowerCase().startsWith(filter.value.toLowerCase());
  }
  const a = isNumeric ? parseNum(val) : Date.parse(val);
  const b = isNumeric ? parseNum(filter.value) : Date.parse(filter.value);
  if (Number.isNaN(a) || Number.isNaN(b)) return false;
  return filter.op === "gt" ? a > b : filter.op === "gte" ? a >= b : filter.op === "lt" ? a < b : a <= b;
}

export function queryIndexes(ds: Dataset, types: ColumnType[], query: QuerySpec): Uint32Array {
  const q = query.search?.trim().toLowerCase();
  const filters = query.filters ?? [];
  const matches: number[] = [];

  for (let i = 0; i < ds.rows.length; i++) {
    const row = ds.rows[i];
    if (q && !row.some((c) => c.toLowerCase().includes(q))) continue;
    let ok = true;
    for (const f of filters) {
      const t = types[f.col];
      if (!matchFilter(row[f.col] ?? "", f, t === "integer" || t === "number")) {
        ok = false;
        break;
      }
    }
    if (ok) matches.push(i);
  }

  if (query.sort) {
    const { col, dir } = query.sort;
    const type = types[col];
    const sign = dir === "asc" ? 1 : -1;
    if (type === "integer" || type === "number") {
      const cache = new Float64Array(ds.rows.length);
      for (const idx of matches) {
        const v = parseNum(ds.rows[idx][col]);
        cache[idx] = Number.isFinite(v) ? v : NaN;
      }
      matches.sort((a, b) => (Number.isNaN(cache[a]) ? 1 : Number.isNaN(cache[b]) ? -1 : (cache[a] - cache[b]) * sign));
    } else if (type === "date") {
      const cache = new Float64Array(ds.rows.length);
      for (const idx of matches) cache[idx] = Date.parse(ds.rows[idx][col]);
      matches.sort((a, b) => (Number.isNaN(cache[a]) ? 1 : Number.isNaN(cache[b]) ? -1 : (cache[a] - cache[b]) * sign));
    } else {
      matches.sort((a, b) => {
        const va = ds.rows[a][col];
        const vb = ds.rows[b][col];
        return isMissing(va) ? 1 : isMissing(vb) ? -1 : collator.compare(va, vb) * sign;
      });
    }
  }

  return Uint32Array.from(matches);
}

export function toDelimited(ds: Dataset, delimiter: string, indexes?: Uint32Array | number[]) {
  const rows = indexes ? Array.from(indexes, (i) => ds.rows[i]) : ds.rows;
  return Papa.unparse({ fields: ds.columns, data: rows }, { delimiter, newline: "\n" });
}

export function toJsonRecords(ds: Dataset, types: ColumnType[], indexes?: Uint32Array | number[]) {
  const rows = indexes ? Array.from(indexes, (i) => ds.rows[i]) : ds.rows;
  return JSON.stringify(
    rows.map((r) =>
      Object.fromEntries(
        ds.columns.map((col, idx) => {
          const val = r[idx];
          const t = types[idx];
          if (isMissing(val)) return [col, null];
          if (t === "integer" || t === "number") {
            const n = parseNum(val);
            return [col, Number.isFinite(n) ? n : val];
          }
          if (t === "boolean") {
            return [col, /^(true|yes|y|t)$/i.test(val.trim()) ? true : /^(false|no|n|f)$/i.test(val.trim()) ? false : val];
          }
          return [col, val];
        })
      )
    ),
    null,
    2
  );
}
