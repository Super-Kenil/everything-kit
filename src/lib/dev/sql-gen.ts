export type SqlInsertDialect = "postgres" | "mysql" | "sqlite" | "sqlserver";

function quoteIdent(name: string, dialect: SqlInsertDialect): string {
  if (dialect === "mysql") return "`" + name.replace(/`/g, "``") + "`";
  if (dialect === "sqlserver") return "[" + name.replace(/]/g, "]]") + "]";
  return '"' + name.replace(/"/g, '""') + '"';
}

const COLUMN_TYPES: Record<SqlInsertDialect, Record<"integer" | "decimal" | "boolean" | "date" | "timestamp" | "text", string>> = {
  postgres: { integer: "BIGINT", decimal: "NUMERIC", boolean: "BOOLEAN", date: "DATE", timestamp: "TIMESTAMP", text: "TEXT" },
  mysql: { integer: "BIGINT", decimal: "DECIMAL(18,6)", boolean: "TINYINT(1)", date: "DATE", timestamp: "DATETIME", text: "TEXT" },
  sqlite: { integer: "INTEGER", decimal: "REAL", boolean: "INTEGER", date: "TEXT", timestamp: "TEXT", text: "TEXT" },
  sqlserver: { integer: "BIGINT", decimal: "DECIMAL(18,6)", boolean: "BIT", date: "DATE", timestamp: "DATETIME2", text: "NVARCHAR(MAX)" },
};

export function inClause(
  lines: string[],
  opts: { dedupe: boolean; quote: "auto" | "always" | "never"; perLine: number; column: string; dialect: SqlInsertDialect }
) {
  let values = lines.map((s) => s.trim()).filter(Boolean);
  if (opts.dedupe) values = [...new Set(values)];
  const allNumeric = values.every((v) => /^-?\d+(\.\d+)?$/.test(v));
  const formatted = values.map((v) =>
    opts.quote === "never" || (opts.quote === "auto" && allNumeric) ? v : `'${v.replace(/'/g, "''")}'`
  );
  const chunks: string[] = [];
  const step = Math.max(1, opts.perLine);
  for (let i = 0; i < formatted.length; i += step) chunks.push(formatted.slice(i, i + step).join(", "));
  const prefix = opts.column.trim() ? `${quoteIdent(opts.column.trim(), opts.dialect)} ` : "";
  return `${prefix}IN (\n  ${chunks.join(",\n  ")}\n)`;
}

export function jsonToTable(val: unknown): { columns: string[]; rows: unknown[][] } {
  const list = (Array.isArray(val) ? val : val && typeof val === "object" ? (Object.values(val).find(Array.isArray) ?? [val]) : []).filter(
    (item): item is Record<string, unknown> => Boolean(item && typeof item === "object" && !Array.isArray(item))
  );
  if (!list.length) throw new Error('Expected an array of objects, e.g. [{"id": 1, "name": "Ada"}].');
  const columns = [...new Set(list.flatMap((row) => Object.keys(row)))];
  return { columns, rows: list.map((row) => columns.map((c) => row[c] ?? null)) };
}

type InferredColType = "integer" | "decimal" | "boolean" | "date" | "timestamp" | "text";

function inferType(values: unknown[]): InferredColType {
  const sample = values.filter((v) => v != null && v !== "");
  if (!sample.length) return "text";
  if (sample.every((v) => typeof v === "boolean" || /^(true|false)$/i.test(String(v)))) return "boolean";
  if (sample.every((v) => /^-?\d{1,15}$/.test(String(v)))) return "integer";
  if (sample.every((v) => /^-?\d*\.?\d+(e[+-]?\d+)?$/i.test(String(v)))) return "decimal";
  if (sample.every((v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v)))) return "date";
  if (sample.every((v) => /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(String(v)))) return "timestamp";
  return "text";
}

function sqlLiteral(val: unknown, type: InferredColType, dialect: SqlInsertDialect, emptyAsNull = true): string {
  if (val == null || (emptyAsNull && val === "")) return "NULL";
  if (type === "integer" || type === "decimal") {
    const num = Number(val);
    return Number.isFinite(num) ? String(num) : "NULL";
  }
  if (type === "boolean") {
    const yes = /^(true|1|yes|y|t)$/i.test(String(val));
    return dialect === "mysql" || dialect === "sqlserver" || dialect === "sqlite" ? (yes ? "1" : "0") : yes ? "TRUE" : "FALSE";
  }
  const str = typeof val === "object" ? JSON.stringify(val) : String(val);
  const unicodePrefix = dialect === "sqlserver" && /[^\x00-\x7f]/.test(str) ? "N" : "";
  return `${unicodePrefix}'${str.replace(/'/g, "''")}'`;
}

export function toInserts(
  columns: string[],
  rows: unknown[][],
  opts: { table: string; dialect: SqlInsertDialect; createTable: boolean; batch: number; emptyAsNull: boolean }
) {
  const types = columns.map((_, idx) => inferType(rows.map((r) => r[idx])));
  const table = quoteIdent(opts.table || "my_table", opts.dialect);
  const colList = columns.map((c) => quoteIdent(c, opts.dialect)).join(", ");
  const statements: string[] = [];

  if (opts.createTable) {
    const defs = columns.map((c, idx) => `  ${quoteIdent(c, opts.dialect)} ${COLUMN_TYPES[opts.dialect][types[idx]]}`).join(",\n");
    statements.push(`CREATE TABLE ${table} (\n${defs}\n);\n`);
  }

  const batch = Math.max(1, opts.batch);
  for (let i = 0; i < rows.length; i += batch) {
    const tuples = rows
      .slice(i, i + batch)
      .map((r) => `(${columns.map((_, cIdx) => sqlLiteral(r[cIdx], types[cIdx], opts.dialect, opts.emptyAsNull)).join(", ")})`);
    statements.push(`INSERT INTO ${table} (${colList}) VALUES\n  ${tuples.join(",\n  ")};`);
  }
  return statements.join("\n");
}
