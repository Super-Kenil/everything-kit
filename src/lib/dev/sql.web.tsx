import type { ReactNode } from "react";

const SQL_KEYWORDS = new Set(
  `select from where and or not in is null as on join left right inner outer full cross natural using group by order having limit offset
  insert into values update set delete create table view index drop alter add column primary key foreign references unique default
  distinct union all except intersect case when then else end exists between like ilike asc desc with recursive returning
  begin commit rollback transaction if replace temporary temp truncate grant revoke cascade constraint check over partition window
  rows range preceding following unbounded current row fetch first next only top true false any some lateral materialized
  database schema trigger procedure function returns language declare execute exec do loop while for each before after instead of
  int integer bigint smallint decimal numeric real float double precision varchar char text boolean bool date time timestamp interval
  json jsonb uuid serial bigserial blob clob`
    .split(/\s+/)
    .filter(Boolean)
);

export type SqlTokenType = "ws" | "comment" | "string" | "ident" | "number" | "keyword" | "function" | "word" | "param" | "punct";

export function tokenizeSql(sql: string): Array<{ type: SqlTokenType; value: string }> {
  const tokens: Array<{ type: SqlTokenType; value: string }> = [];
  let i = 0;
  const len = sql.length;

  while (i < len) {
    const ch = sql[i];
    const two = sql.slice(i, i + 2);
    let end = i;

    if (/\s/.test(ch)) {
      while (end < len && /\s/.test(sql[end])) end++;
      tokens.push({ type: "ws", value: sql.slice(i, end) });
    } else if (two === "--" || ch === "#") {
      while (end < len && sql[end] !== "\n") end++;
      tokens.push({ type: "comment", value: sql.slice(i, end) });
    } else if (two === "/*") {
      const close = sql.indexOf("*/", i + 2);
      end = close < 0 ? len : close + 2;
      tokens.push({ type: "comment", value: sql.slice(i, end) });
    } else if (ch === "'" || ch === '"' || ch === "`") {
      end = i + 1;
      while (end < len) {
        if (sql[end] === ch) {
          if (sql[end + 1] === ch) end += 2;
          else {
            end++;
            break;
          }
        } else if (sql[end] === "\\" && ch === "'") {
          end += 2;
        } else {
          end++;
        }
      }
      tokens.push({ type: ch === "'" ? "string" : "ident", value: sql.slice(i, end) });
    } else if (ch === "[") {
      const close = sql.indexOf("]", i);
      end = close < 0 ? len : close + 1;
      tokens.push({ type: "ident", value: sql.slice(i, end) });
    } else if (/\d/.test(ch) || (ch === "." && /\d/.test(sql[i + 1] ?? ""))) {
      while (end < len && /[\d.eE_xXa-fA-F]/.test(sql[end])) end++;
      tokens.push({ type: "number", value: sql.slice(i, end) });
    } else if (/[A-Za-z_\u00c0-\uffff]/.test(ch)) {
      while (end < len && /[\w$\u00c0-\uffff]/.test(sql[end])) end++;
      const word = sql.slice(i, end);
      let look = end;
      while (look < len && sql[look] === " ") look++;
      const kind: SqlTokenType = SQL_KEYWORDS.has(word.toLowerCase()) ? "keyword" : sql[look] === "(" ? "function" : "word";
      tokens.push({ type: kind, value: word });
    } else if ((ch === "$" || ch === ":" || ch === "@" || ch === "?") && /[\w?]/.test(sql[i + 1] ?? "")) {
      end = i + 1;
      while (end < len && /\w/.test(sql[end])) end++;
      tokens.push({ type: "param", value: sql.slice(i, end) });
    } else if (ch === "?") {
      tokens.push({ type: "param", value: "?" });
      end = i + 1;
    } else {
      tokens.push({ type: "punct", value: ch });
      end = i + 1;
    }
    i = end;
  }
  return tokens;
}

export const SQL_DIALECTS = [
  { value: "sql", label: "Standard SQL" },
  { value: "postgresql", label: "PostgreSQL" },
  { value: "mysql", label: "MySQL" },
  { value: "mariadb", label: "MariaDB" },
  { value: "sqlite", label: "SQLite" },
  { value: "transactsql", label: "SQL Server (T-SQL)" },
  { value: "plsql", label: "Oracle PL/SQL" },
  { value: "bigquery", label: "BigQuery" },
  { value: "snowflake", label: "Snowflake" },
  { value: "redshift", label: "Redshift" },
  { value: "spark", label: "Spark SQL" },
  { value: "duckdb", label: "DuckDB" },
  { value: "trino", label: "Trino / Presto" },
] as const;

export function minifySql(sql: string): string {
  const tokens = tokenizeSql(sql).filter((t) => t.type !== "comment");
  let out = "";
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.type === "ws") {
      const prev = out[out.length - 1];
      const next = tokens[i + 1]?.value[0];
      if (!prev || !next || prev === " " || /[(),;=<>+\-*/]/.test(prev) || /[(),;=<>+\-*/]/.test(next)) continue;
      out += " ";
    } else {
      out += tok.value;
    }
  }
  return out.trim();
}

const CLS_KEY = "text-[var(--syn-key)]";
const CLS_STR = "text-[var(--syn-string)]";
const CLS_NUM = "text-[var(--syn-number)]";
const CLS_KW = "text-[var(--syn-keyword)]";
const CLS_CMT = "text-muted italic";
const JSON_RE = /("(?:[^"\\\n]|\\.)*")(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(true|false|null)\b|([{}[\],])/g;
const YAML_RE = /^(\s*)(- )?([^:#\n]+?:)(?=\s|$)|(#.*)$/gm;

export function highlightJson(text: string): ReactNode {
  const out: ReactNode[] = [];
  let cursor = 0;
  let key = 0;
  for (const m of text.matchAll(JSON_RE)) {
    const idx = m.index!;
    if (idx > cursor) out.push(text.slice(cursor, idx));
    if (m[1]) {
      out.push(
        <span key={key++} className={m[2] ? CLS_KEY : CLS_STR}>
          {m[1]}
        </span>
      );
      if (m[2]) out.push(m[2]);
    } else if (m[3]) {
      out.push(
        <span key={key++} className={CLS_NUM}>
          {m[3]}
        </span>
      );
    } else if (m[4]) {
      out.push(
        <span key={key++} className={CLS_KW}>
          {m[4]}
        </span>
      );
    } else if (m[5]) {
      out.push(
        <span key={key++} className="text-muted">
          {m[5]}
        </span>
      );
    }
    cursor = idx + m[0].length;
  }
  if (cursor < text.length) out.push(text.slice(cursor));
  return out;
}

export function highlight(text: string, lang: "plain" | "json" | "sql" | "yaml" | "xml" = "plain"): ReactNode {
  if (text.length > 250000 || lang === "plain") return text;
  if (lang === "json") return highlightJson(text);
  if (lang === "sql") {
    return tokenizeSql(text).map((tok, i) => {
      switch (tok.type) {
        case "keyword":
          return (
            <span key={i} className={CLS_KW}>
              {tok.value}
            </span>
          );
        case "string":
          return (
            <span key={i} className={CLS_STR}>
              {tok.value}
            </span>
          );
        case "number":
        case "param":
          return (
            <span key={i} className={CLS_NUM}>
              {tok.value}
            </span>
          );
        case "comment":
          return (
            <span key={i} className={CLS_CMT}>
              {tok.value}
            </span>
          );
        case "function":
          return (
            <span key={i} className="text-[var(--blue)]">
              {tok.value}
            </span>
          );
        case "ident":
          return (
            <span key={i} className={CLS_KEY}>
              {tok.value}
            </span>
          );
        default:
          return tok.value;
      }
    });
  }
  if (lang === "yaml") {
    const out: ReactNode[] = [];
    let cursor = 0;
    let key = 0;
    for (const m of text.matchAll(YAML_RE)) {
      const idx = m.index!;
      if (idx > cursor) out.push(text.slice(cursor, idx));
      if (m[4]) {
        out.push(
          <span key={key++} className={CLS_CMT}>
            {m[4]}
          </span>
        );
      } else {
        out.push((m[1] ?? "") + (m[2] ?? ""));
        out.push(
          <span key={key++} className={CLS_KEY}>
            {m[3]}
          </span>
        );
      }
      cursor = idx + m[0].length;
    }
    if (cursor < text.length) out.push(text.slice(cursor));
    return out;
  }
  return text;
}
