"use client";

import * as React from "react";
import { Dices, Download, Plus, Trash2 } from "lucide-react";
import { Button, CopyButton, IconButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { CodeEditor } from "@/components/tool/kit/code-editor";
import { MiniTable } from "@/components/tool/kit/display";
import { Field, Input } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { NumberInput } from "@/components/tool/kit/number-input";
import { PanelSection } from "@/components/tool/kit/panel";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Select } from "@/components/tool/kit/select";
import { presetString } from "@/lib/design/helpers";
import { download } from "@/lib/files";
import {
  FIELD_KINDS,
  generateRows,
  rowsToCsv,
  rowsToTs,
  type MockFieldKind,
  type MockFieldSpec,
} from "@/lib/dev/mock";
import { toInserts } from "@/lib/dev/sql-gen";

type OutputFormat = "json" | "csv" | "sql" | "ts";

const DEFAULT_FIELDS: MockFieldSpec[] = [
  { id: "1", name: "id", kind: "uuid" },
  { id: "2", name: "full_name", kind: "fullName" },
  { id: "3", name: "email", kind: "email" },
  { id: "4", name: "role", kind: "enum", options: "admin, editor, viewer" },
  { id: "5", name: "created_at", kind: "datetime" },
];

const FORMAT_OPTIONS: { value: OutputFormat; label: string }[] = [
  { value: "json", label: "JSON" },
  { value: "csv", label: "CSV" },
  { value: "sql", label: "SQL" },
  { value: "ts", label: "TypeScript" },
];

export default function MockDataTool({ preset }: { preset?: Record<string, unknown> }) {
  const [fields, setFields] = React.useState<MockFieldSpec[]>(DEFAULT_FIELDS);
  const [count, setCount] = React.useState(25);
  const [seed, setSeed] = React.useState(42);
  const [format, setFormat] = React.useState<OutputFormat>(
    presetString(preset, "format", ["json", "csv", "sql", "ts"] as const) ?? "json",
  );
  const [tableName, setTableName] = React.useState("users");
  const [view, setView] = React.useState<"code" | "table">("code");
  const [flash, setFlash] = React.useState<string | null>(null);

  const specs = React.useMemo<MockFieldSpec[]>(
    () =>
      fields.map((f, idx) => ({
        ...f,
        id: f.id || String(idx + 1),
        name: f.name.trim() || `field_${idx + 1}`,
      })),
    [fields],
  );

  const rows = React.useMemo(() => {
    try {
      return generateRows(specs, Math.max(1, Math.min(5000, count)), seed);
    } catch {
      return [];
    }
  }, [specs, count, seed]);

  const columns = React.useMemo(() => specs.map((s) => s.name), [specs]);

  const output = React.useMemo(() => {
    if (!rows.length) return "";
    switch (format) {
      case "json":
        return JSON.stringify(rows, null, 2);
      case "csv":
        return rowsToCsv(rows, columns);
      case "sql": {
        const table = tableName.trim() || "mock_data";
        const stringRows = rows.map((r) =>
          columns.map((c) => {
            const v = r[c];
            return v == null ? "" : String(v);
          }),
        );
        return toInserts(columns, stringRows, {
          table,
          dialect: "postgres",
          batch: 500,
          createTable: true,
          emptyAsNull: true,
        });
      }
      case "ts":
        return rowsToTs(rows, specs);
    }
  }, [rows, format, columns, tableName, specs]);

  useToolStatus(flash ?? `${rows.length} rows · ${specs.length} columns · seed ${seed}`);

  const addField = () => {
    setFields((prev) => [
      ...prev,
      { id: String(Date.now()), name: `col_${prev.length + 1}`, kind: "word" },
    ]);
  };

  const updateField = (id: string, patch: Partial<MockFieldSpec>) => {
    setFields((prev) => prev.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  };

  const removeField = (id: string) => {
    setFields((prev) => (prev.length > 1 ? prev.filter((f) => f.id !== id) : prev));
  };

  const handleDownload = () => {
    const ext = format === "ts" ? "ts" : format;
    const mime =
      format === "json"
        ? "application/json"
        : format === "csv"
          ? "text/csv"
          : "text/plain";
    const blob = new Blob([output], { type: `${mime};charset=utf-8` });
    download(blob, `${tableName.trim() || "mock-data"}.${ext}`);
    setFlash(`Downloaded ${rows.length} rows as .${ext}`);
  };

  const reseed = () => {
    const next = Math.floor(Math.random() * 1_000_000) + 1;
    setFlash(null);
    setSeed(next);
  };

  const tableRows = React.useMemo(
    () =>
      rows.slice(0, 100).map((row) =>
        columns.map((col) => {
          const val = row[col];
          return val == null ? "" : String(val);
        }),
      ),
    [rows, columns],
  );

  return (
    <ToolLayout
      panel={
        <>
          <PanelSection title="Output">
            <Field label="Format">
              <SegmentedControl
                label="Output format"
                value={format}
                onChange={setFormat}
                options={FORMAT_OPTIONS}
              />
            </Field>
            <Field label="Row count">
              {(id) => (
                <NumberInput
                  id={id}
                  value={count}
                  onChange={setCount}
                  min={1}
                  max={5000}
                  step={5}
                />
              )}
            </Field>
            <Field label="Seed">
              {(id) => (
                <div className="flex items-center gap-1.5">
                  <NumberInput id={id} value={seed} onChange={setSeed} min={1} max={9999999} />
                  <IconButton label="Randomize seed" icon={Dices} onClick={reseed} />
                </div>
              )}
            </Field>
            {format === "sql" && (
              <Field label="Table name">
                {(id) => <Input id={id} value={tableName} onChange={(e) => setTableName(e.target.value)} />}
              </Field>
            )}
          </PanelSection>
          <PanelSection
            title="Schema fields"
            actions={
              <Button size="xs" icon={Plus} onClick={addField}>
                Add
              </Button>
            }
          >
            <div className="space-y-2">
              {fields.map((field) => (
                <div key={field.id} className="space-y-1.5 rounded-lg border border-border bg-subtle p-2">
                  <div className="grid grid-cols-[1fr_1fr_auto] items-center gap-1.5">
                    <Input
                      aria-label="Field name"
                      value={field.name}
                      placeholder="column"
                      onChange={(e) => updateField(field.id, { name: e.target.value })}
                    />
                    <Select
                      aria-label="Field type"
                      value={field.kind}
                      onChange={(e) => updateField(field.id, { kind: e.target.value as MockFieldKind })}
                    >
                      {FIELD_KINDS.map((k) => (
                        <option key={k.value} value={k.value}>
                          {k.label}
                        </option>
                      ))}
                    </Select>
                    <IconButton
                      label="Remove field"
                      icon={Trash2}
                      disabled={fields.length <= 1}
                      onClick={() => removeField(field.id)}
                    />
                  </div>
                  {(field.kind === "enum" || field.kind === "constant") && (
                    <Input
                      aria-label={field.kind === "enum" ? "Comma-separated values" : "Constant value"}
                      value={field.options ?? ""}
                      placeholder={field.kind === "enum" ? "admin, user, guest" : "Constant value"}
                      onChange={(e) => updateField(field.id, { options: e.target.value })}
                    />
                  )}
                </div>
              ))}
            </div>
          </PanelSection>
        </>
      }
    >
      <ToolActions>
        <Button icon={Dices} onClick={reseed}>
          Regenerate
        </Button>
        <CopyButton text={output} disabled={!output} />
        <Button
          variant="primary"
          icon={Download}
          disabled={!output}
          onClick={handleDownload}
        >
          Download
        </Button>
      </ToolActions>

      <div className="flex h-full min-h-0 flex-col gap-3 p-3 md:p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="text-xs font-medium text-secondary">
            {rows.length} rows · {specs.length} columns
          </div>
          <SegmentedControl
            label="View"
            value={view}
            onChange={setView}
            options={[
              { value: "code", label: "Code" },
              { value: "table", label: "Table preview" },
            ]}
          />
        </div>
        {view === "code" ? (
          <div className="min-h-0 flex-1">
            <CodeEditor
              value={output}
              readOnly
              language={format === "ts" ? "ts" : format}
            />
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-auto">
            <MiniTable
              caption="Mock data preview"
              columns={columns}
              rows={tableRows}
            />
          </div>
        )}
      </div>
    </ToolLayout>
  );
}
