"use client";

import { useMemo, useState } from "react";
import Papa from "papaparse";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { useTextHandoff } from "@/components/tool/kit/files";
import { Field } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Select } from "@/components/tool/kit/select";
import { TransformLayout } from "@/components/tool/kit/transform";
import { cn } from "@/lib/utils";
import { presetString } from "@/lib/design/helpers";

const DELIMITERS = [
  { value: ",", label: "Comma ," },
  { value: "\t", label: "Tab ⇥" },
  { value: ";", label: "Semicolon ;" },
  { value: "|", label: "Pipe |" },
];

const DELIM_NAMES: Record<string, string> = {
  ",": "Comma",
  "\t": "Tab",
  ";": "Semicolon",
  "|": "Pipe",
};

interface ValidationIssue {
  line: number;
  message: string;
  severity: "error" | "warning";
}

function validateCsv(text: string, delimiter = "") {
  const parsed = Papa.parse<string[]>(text, { delimiter, skipEmptyLines: "greedy" });
  const issues: ValidationIssue[] = [];
  for (const err of parsed.errors.slice(0, 200)) {
    issues.push({ line: (err.row ?? 0) + 1, message: err.message, severity: "error" });
  }
  const [header = [], ...rows] = parsed.data;
  const colCount = header.length;
  header.forEach((cell, idx) => {
    if (!cell.trim()) issues.push({ line: 1, message: `Column ${idx + 1} has an empty header`, severity: "warning" });
    if (cell !== cell.trim()) {
      issues.push({ line: 1, message: `Header “${cell}” has leading/trailing spaces`, severity: "warning" });
    }
  });
  const counts = new Map<string, number>();
  header.forEach((cell) => {
    const key = cell.trim().toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  });
  for (const [k, n] of counts) {
    if (n > 1 && k) issues.push({ line: 1, message: `Header “${k}” appears ${n} times`, severity: "error" });
  }
  let wrongLen = 0;
  rows.forEach((row, idx) => {
    if (row.length !== colCount && wrongLen++ < 100) {
      issues.push({
        line: idx + 2,
        message: `Row has ${row.length} fields, header has ${colCount}`,
        severity: "error",
      });
    }
  });
  if (wrongLen > 100) {
    issues.push({
      line: 0,
      message: `…and ${wrongLen - 100} more rows with the wrong number of fields`,
      severity: "error",
    });
  }
  return {
    rows: rows.length,
    columns: colCount,
    delimiter: parsed.meta.delimiter,
    issues,
    header,
  };
}

export default function CsvConvertTool({
  initial,
  preset,
}: {
  initial?: { files?: File[]; text?: string };
  preset?: Record<string, unknown>;
}) {
  const mode = presetString(preset, "mode", ["convert", "validate"] as const) ?? "convert";
  const fromTsv = presetString(preset, "from") === "tsv";
  const [input, setInput] = useState(
    fromTsv
      ? "name\tcity\tscore\nAda Lovelace\tLondon\t98\nAlan Turing\tWilmslow\t95"
      : 'name,city,score\n"Lovelace, Ada",London,98\nAlan Turing,Wilmslow,95\n  Grace Hopper ,New York,97\nLinus,Helsinki',
  );
  const [inDelim, setInDelim] = useState(fromTsv ? "\t" : "");
  const [outDelim, setOutDelim] = useState(presetString(preset, "to") === "tsv" ? "\t" : ",");
  const [quote, setQuote] = useState<"minimal" | "all">("minimal");
  const [trim, setTrim] = useState(true);
  const [crlf, setCrlf] = useState(false);

  useTextHandoff(initial, setInput);

  const report = useMemo(() => validateCsv(input, inDelim), [input, inDelim]);

  const output = useMemo(() => {
    if (mode === "validate") {
      return report.issues.map((item) => `${item.line ? `Line ${item.line}: ` : ""}${item.message}`).join("\n");
    }
    const newline = crlf ? "\r\n" : "\n";
    let rows = Papa.parse<string[]>(input, { delimiter: inDelim, skipEmptyLines: "greedy" }).data;
    if (trim) rows = rows.map((row) => row.map((cell) => cell.trim()));
    if (outDelim === "\t" && quote === "minimal") {
      return rows.map((row) => row.map((cell) => cell.replace(/[\t\r\n]+/g, " ")).join("\t")).join(newline);
    }
    return Papa.unparse(rows, { delimiter: outDelim, quotes: quote === "all", newline });
  }, [mode, input, inDelim, outDelim, quote, trim, crlf, report]);

  const errorCount = report.issues.filter((i) => i.severity === "error").length;
  const delimLabel = DELIM_NAMES[report.delimiter] ?? JSON.stringify(report.delimiter);

  useToolStatus(
    errorCount
      ? { text: `${errorCount} problem${errorCount === 1 ? "" : "s"} · ${report.rows} rows × ${report.columns} columns`, tone: "error" }
      : `${report.rows} rows × ${report.columns} columns · ${delimLabel}-separated${
          report.issues.length ? ` · ${report.issues.length} warning(s)` : " · valid"
        }`,
  );

  return (
    <TransformLayout
      input={input}
      setInput={setInput}
      output={output}
      inputLabel="Input"
      outputLabel={mode === "validate" ? "Problems" : "Output"}
      downloadName={outDelim === "\t" ? "data.tsv" : "data.csv"}
      outputNode={
        mode === "validate" && (
          <div className="min-h-0 flex-1 overflow-auto p-3">
            {report.issues.length === 0 ? (
              <p className="rounded-md border border-success/30 bg-success-muted p-3 text-sm font-semibold text-success">
                ✓ Valid: {report.rows} rows, {report.columns} columns, {delimLabel.toLowerCase()}-separated
              </p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {report.issues.map((issue, idx) => (
                  <li
                    key={idx}
                    className={cn(
                      "rounded-md border px-2.5 py-1.5 text-sm",
                      issue.severity === "error" ? "border-destructive/40 bg-danger-muted font-semibold text-destructive" : "border-border",
                    )}
                  >
                    {issue.line > 0 && <span className="mr-2 font-mono text-xs">Line {issue.line}</span>}
                    {issue.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )
      }
      options={
        <>
          <Field label="Input delimiter">
            {(id) => (
              <Select id={id} value={inDelim} onChange={(e) => setInDelim(e.target.value)}>
                <option value="">Detect ({delimLabel})</option>
                {DELIMITERS.map((d) => (
                  <option key={d.label} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          {mode === "convert" && (
            <>
              <Field label="Output delimiter">
                {(id) => (
                  <Select id={id} value={outDelim} onChange={(e) => setOutDelim(e.target.value)}>
                    {DELIMITERS.map((d) => (
                      <option key={d.label} value={d.value}>
                        {d.label}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <SegmentedControl
                label="Quotes"
                size="xs"
                value={quote}
                onChange={setQuote}
                options={[
                  { value: "minimal", label: "When needed" },
                  { value: "all", label: "Always" },
                ]}
              />
              <Checkbox label="Trim cells" checked={trim} onChange={setTrim} />
              <Checkbox label="Windows line endings" checked={crlf} onChange={setCrlf} />
            </>
          )}
        </>
      }
    />
  );
}
