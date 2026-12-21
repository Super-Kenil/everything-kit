"use client";

import { useState } from "react";
import type { KeywordCase, SqlLanguage } from "sql-formatter";
import { AlignLeft, Download, Minimize2 } from "lucide-react";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { CodeEditor } from "@/components/tool/kit/code-editor";
import { useTextHandoff } from "@/components/tool/kit/files";
import { useAsync, useDebounced } from "@/components/tool/kit/hooks";
import { Field } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { NumberInput } from "@/components/tool/kit/number-input";
import { PanelSection } from "@/components/tool/kit/panel";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Select } from "@/components/tool/kit/select";
import { Switch } from "@/components/tool/kit/switch";
import { Pane } from "@/components/tool/kit/transform";
import { Button as ShadcnButton } from "@/components/ui/button";
import { presetString } from "@/lib/design/helpers";
import { minifySql, SQL_DIALECTS } from "@/lib/dev/sql";
import { downloadText } from "@/lib/files/helpers";

const SAMPLE_SQL =
  "select u.id, u.name, count(o.id) as orders, sum(o.total) as revenue from users u left join orders o on o.user_id = u.id and o.status = 'paid' where u.created_at >= '2026-01-01' and u.country in ('US','CA') group by u.id, u.name having count(o.id) > 2 order by revenue desc limit 50;";

export default function SqlFormatterTool({
  initial,
  preset,
}: {
  initial?: { files?: File[]; text?: string };
  preset?: Record<string, unknown>;
}) {
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<"format" | "minify">(
    presetString(preset, "mode", ["format", "minify"] as const) ?? "format",
  );
  const [dialect, setDialect] = useState<SqlLanguage>("sql");
  const [keywordCase, setKeywordCase] = useState<KeywordCase>("upper");
  const [tabWidth, setTabWidth] = useState(2);
  const [useTabs, setUseTabs] = useState(false);
  const [denseOps, setDenseOps] = useState(false);

  useTextHandoff(initial, (text) => setInput(text));

  const debounced = useDebounced(input, 200);
  const job = useAsync(
    debounced.trim()
      ? async () => {
          if (mode === "minify") return minifySql(debounced);
          const { format } = await import("sql-formatter");
          return format(debounced, {
            language: dialect,
            keywordCase,
            tabWidth,
            useTabs,
            denseOperators: denseOps,
            linesBetweenQueries: 1,
          });
        }
      : null,
    [debounced, mode, dialect, keywordCase, tabWidth, useTabs, denseOps],
  );

  const output = job.status === "done" ? job.value : job.status === "loading" ? (job.prev ?? "") : "";
  const errLine = job.status === "error" ? String((job.error as Error)?.message ?? job.error).split("\n")[0] : null;

  useToolStatus(
    errLine
      ? { text: `Could not parse SQL: ${errLine}`, tone: "error" }
      : output
        ? `${mode === "format" ? "Formatted" : "Minified"} · ${output.length.toLocaleString()} chars`
        : "Paste SQL to format",
  );

  return (
    <ToolLayout
      panelTitle="Options"
      panel={
        <PanelSection title="Formatting">
          <Field label="Mode">
            <SegmentedControl
              label="Mode"
              value={mode}
              onChange={setMode}
              options={[
                {
                  value: "format",
                  label: (
                    <span className="flex items-center gap-1">
                      <AlignLeft className="size-3" />
                      Format
                    </span>
                  ),
                },
                {
                  value: "minify",
                  label: (
                    <span className="flex items-center gap-1">
                      <Minimize2 className="size-3" />
                      Minify
                    </span>
                  ),
                },
              ]}
            />
          </Field>
          <Field label="Dialect">
            {(id) => (
              <Select
                id={id}
                value={dialect}
                onChange={(e) => setDialect(e.target.value as SqlLanguage)}
                disabled={mode === "minify"}
              >
                {SQL_DIALECTS.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Keyword case">
            <SegmentedControl
              label="Keyword case"
              value={keywordCase}
              onChange={setKeywordCase}
              options={[
                { value: "upper", label: "UPPER" },
                { value: "lower", label: "lower" },
                { value: "preserve", label: "Preserve" },
              ]}
            />
          </Field>
          <Field label="Indent width">
            {(id) => <NumberInput id={id} value={tabWidth} min={1} max={8} onChange={setTabWidth} disabled={useTabs} />}
          </Field>
          <Switch label="Indent with tabs" checked={useTabs} onChange={setUseTabs} />
          <Switch label="Dense operators (a=b)" checked={denseOps} onChange={setDenseOps} />
        </PanelSection>
      }
    >
      <ToolActions>
        <CopyButton text={output} disabled={!output} />
        <Button
          variant="primary"
          icon={Download}
          disabled={!output}
          onClick={() => downloadText(`${output}\n`, mode === "minify" ? "query.min.sql" : "query.sql", "application/sql")}
        >
          Export
        </Button>
      </ToolActions>
      <div className="grid h-full min-h-0 gap-3 p-3 max-md:grid-rows-2 md:grid-cols-2">
        <Pane
          title="Input"
          onOpenFile={(text) => setInput(text)}
          accept=".sql,text/plain"
          onClear={() => setInput("")}
          actions={
            input ? undefined : (
              <ShadcnButton
                type="button"
                variant="link"
                size="xs"
                className="mr-1 h-auto p-0 text-2xs text-primary"
                onClick={() => setInput(SAMPLE_SQL)}
              >
                Sample
              </ShadcnButton>
            )
          }
        >
          <CodeEditor
            label="SQL input"
            value={input}
            onChange={setInput}
            language="sql"
            className="min-h-0 flex-1"
            placeholder="Paste SQL here"
          />
        </Pane>
        <Pane title="Output">
          {errLine && (
            <p role="alert" className="border-b border-danger/20 bg-danger-muted px-3 py-2 text-xs text-danger">
              {errLine}. Check the dialect setting or the syntax near the reported position.
            </p>
          )}
          <CodeEditor
            label="Formatted SQL"
            value={output}
            readOnly
            language="sql"
            className="min-h-0 flex-1"
            placeholder="Formatted SQL appears here"
          />
        </Pane>
      </div>
    </ToolLayout>
  );
}
