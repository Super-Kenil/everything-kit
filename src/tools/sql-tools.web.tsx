"use client";

import { useMemo, useState } from "react";
import Papa from "papaparse";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { useTextHandoff } from "@/components/tool/kit/files";
import { Field, Input } from "@/components/tool/kit/inputs";
import { NumberInput } from "@/components/tool/kit/number-input";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Select } from "@/components/tool/kit/select";
import { TransformLayout } from "@/components/tool/kit/transform";
import { presetString } from "@/lib/design/helpers";
import { inClause, jsonToTable, toInserts, type SqlInsertDialect } from "@/lib/dev/sql-gen";

const DIALECTS: Array<{ value: SqlInsertDialect; label: string }> = [
  { value: "postgres", label: "PostgreSQL" },
  { value: "mysql", label: "MySQL / MariaDB" },
  { value: "sqlite", label: "SQLite" },
  { value: "sqlserver", label: "SQL Server" },
];

const SAMPLE_CSV =
  "id,name,email,signed_up,active\n1,Ada Lovelace,ada@example.com,2024-03-01,true\n2,Alan Turing,alan@example.com,2024-04-12,false\n3,Grace O'Hopper,grace@example.com,2024-05-20,true";
const SAMPLE_JSON =
  '[\n  { "id": 1, "name": "Ada Lovelace", "score": 9.5 },\n  { "id": 2, "name": "Alan Turing", "score": 8 }\n]';

export default function SqlToolsTool({
  initial,
  preset,
}: {
  initial?: { files?: File[]; text?: string };
  preset?: Record<string, unknown>;
}) {
  const mode = presetString(preset, "mode", ["insert", "in"] as const) ?? "insert";
  const [from, setFrom] = useState<"csv" | "json">(presetString(preset, "from", ["csv", "json"] as const) ?? "csv");
  const [input, setInput] = useState(
    mode === "in" ? "1042\n1043\n1050\n1043\n1099" : from === "json" ? SAMPLE_JSON : SAMPLE_CSV,
  );
  const [dialect, setDialect] = useState<SqlInsertDialect>("postgres");
  const [table, setTable] = useState("users");
  const [batch, setBatch] = useState(100);
  const [createTable, setCreateTable] = useState(true);
  const [emptyAsNull, setEmptyAsNull] = useState(true);
  const [column, setColumn] = useState("id");
  const [quote, setQuote] = useState<"auto" | "always" | "never">("auto");
  const [dedupe, setDedupe] = useState(true);

  useTextHandoff(initial, setInput);

  const result = useMemo<{ out: string; error: string | null; rows?: number }>(() => {
    if (!input.trim()) return { out: "", error: null };
    try {
      if (mode === "in") {
        const lines = input.split(/[\n,;\t]+/);
        return {
          out: inClause(lines, { column, quote, dedupe, perLine: 10, dialect }),
          error: null,
          rows: lines.filter((s) => s.trim()).length,
        };
      }
      if (from === "json") {
        const tbl = jsonToTable(JSON.parse(input));
        return {
          out: toInserts(tbl.columns, tbl.rows, { table, dialect, batch, createTable, emptyAsNull }),
          error: null,
          rows: tbl.rows.length,
        };
      }
      const parsed = Papa.parse<string[]>(input.trim(), { skipEmptyLines: true });
      if (parsed.data.length < 2) return { out: "", error: "Need a header row and at least one data row." };
      const [header, ...rows] = parsed.data;
      return {
        out: toInserts(header, rows, { table, dialect, batch, createTable, emptyAsNull }),
        error: null,
        rows: rows.length,
      };
    } catch (err) {
      return { out: "", error: err instanceof SyntaxError ? "Invalid JSON." : (err as Error).message };
    }
  }, [input, mode, from, dialect, table, batch, createTable, emptyAsNull, column, quote, dedupe]);

  useToolStatus(
    result.error
      ? { text: result.error, tone: "error" }
      : `${result.rows ?? 0} ${mode === "in" ? "values" : "rows"} → SQL`,
  );

  return (
    <TransformLayout
      input={input}
      setInput={setInput}
      output={result.out}
      inputLabel={mode === "in" ? "Values (one per line)" : from === "json" ? "JSON" : "CSV"}
      outputLabel="SQL"
      outputMeta={result.error ? <span className="text-danger">{result.error}</span> : undefined}
      downloadName={`${table || "query"}.sql`}
      options={
        <>
          <Field label="Dialect">
            {(id) => (
              <Select id={id} value={dialect} onChange={(e) => setDialect(e.target.value as SqlInsertDialect)}>
                {DIALECTS.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          {mode === "insert" ? (
            <>
              <SegmentedControl
                label="Input"
                size="xs"
                value={from}
                onChange={(next) => {
                  setFrom(next);
                  setInput(next === "json" ? SAMPLE_JSON : SAMPLE_CSV);
                }}
                options={[
                  { value: "csv", label: "CSV" },
                  { value: "json", label: "JSON" },
                ]}
              />
              <Field label="Table">
                {(id) => (
                  <Input id={id} value={table} onChange={(e) => setTable(e.target.value)} className="w-36 font-mono" />
                )}
              </Field>
              <Field label="Rows per INSERT">
                {(id) => <NumberInput id={id} value={batch} min={1} max={10000} onChange={setBatch} />}
              </Field>
              <Checkbox label="CREATE TABLE" checked={createTable} onChange={setCreateTable} />
              <Checkbox label="Empty → NULL" checked={emptyAsNull} onChange={setEmptyAsNull} />
            </>
          ) : (
            <>
              <Field label="Column">
                {(id) => (
                  <Input id={id} value={column} onChange={(e) => setColumn(e.target.value)} className="w-32 font-mono" />
                )}
              </Field>
              <SegmentedControl
                label="Quotes"
                size="xs"
                value={quote}
                onChange={setQuote}
                options={[
                  { value: "auto", label: "Auto" },
                  { value: "always", label: "'Always'" },
                  { value: "never", label: "Never" },
                ]}
              />
              <Checkbox label="Remove duplicates" checked={dedupe} onChange={setDedupe} />
            </>
          )}
        </>
      }
    />
  );
}
