"use client";

import { useState } from "react";
import { ArrowLeftRight, Download } from "lucide-react";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { useTextHandoff } from "@/components/tool/kit/files";
import { useAsync, useDebounced } from "@/components/tool/kit/hooks";
import { Field } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { PanelSection } from "@/components/tool/kit/panel";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Switch } from "@/components/tool/kit/switch";
import { Pane, PlainTextArea } from "@/components/tool/kit/transform";
import { jsonWorker } from "@/lib/data/json-worker";
import { presetString } from "@/lib/design/helpers";
import { baseName } from "@/lib/files";
import { classifyText } from "@/lib/files/detect";
import { downloadText } from "@/lib/files/helpers";

type Direction = "json-to-csv" | "csv-to-json";

export default function JsonCsvTool({
  initial,
  preset,
}: {
  initial?: { files?: File[]; text?: string };
  preset?: Record<string, unknown>;
}) {
  const [input, setInput] = useState("");
  const [name, setName] = useState("data");
  const [direction, setDirection] = useState<Direction>(
    presetString(preset, "direction", ["json-to-csv", "csv-to-json"] as const) ?? "json-to-csv",
  );
  const [delimiter, setDelimiter] = useState(presetString(preset, "delimiter") ?? ",");
  const [inferTypes, setInferTypes] = useState(true);
  const [nest, setNest] = useState(true);

  const acceptText = (text: string, file?: File) => {
    setInput(text);
    if (file) setName(baseName(file.name));
    const kind = classifyText(text.slice(0, 2000), file?.name.split(".").pop()?.toLowerCase());
    setDirection(kind === "json" ? "json-to-csv" : "csv-to-json");
  };
  useTextHandoff(initial, acceptText);

  const debounced = useDebounced(input, 200);
  const result = useAsync(
    debounced.trim()
      ? async (signal) => {
          if (direction === "json-to-csv") {
            const res = (await jsonWorker.call("csv", { text: debounced, delimiter }, { signal })) as
              | { ok: true; text: string }
              | { ok: false; error: { line: number; column: number; message: string } };
            return res.ok
              ? { text: res.text, info: `${res.text.split("\n").length - 1} rows`, error: null as string | null }
              : {
                  text: "",
                  info: "",
                  error: `Invalid JSON at line ${res.error.line}, column ${res.error.column}: ${res.error.message}`,
                };
          }
          const res = (await jsonWorker.call(
            "fromCsv",
            { text: debounced, delimiter: delimiter === "," ? "" : delimiter, inferTypes, nest },
            { signal },
          )) as { text: string; rows: number; errors: string[] };
          return {
            text: res.text,
            info: `${res.rows} records`,
            error: res.errors.length ? res.errors.join(" · ") : null,
          };
        }
      : null,
    [debounced, direction, delimiter, inferTypes, nest],
  );

  const done = result.status === "done" ? result.value : null;
  const errText =
    result.status === "error"
      ? result.error instanceof Error
        ? result.error.message
        : String(result.error)
      : done?.error ?? null;

  useToolStatus(errText ? { text: errText, tone: "error" } : done?.info ? `${done.info} · converted on-device` : "Paste JSON or CSV");

  const outExt = direction === "json-to-csv" ? (delimiter === "\t" ? "tsv" : "csv") : "json";

  return (
    <ToolLayout
      panelTitle="Options"
      panel={
        <PanelSection title="Conversion">
          <Field label="Direction">
            <SegmentedControl
              label="Direction"
              value={direction}
              onChange={setDirection}
              options={[
                { value: "json-to-csv", label: "JSON → CSV" },
                { value: "csv-to-json", label: "CSV → JSON" },
              ]}
            />
          </Field>
          <Field label="Delimiter">
            <SegmentedControl
              label="Delimiter"
              value={delimiter}
              onChange={setDelimiter}
              options={[
                { value: ",", label: "Comma" },
                { value: ";", label: "Semicolon" },
                { value: "\t", label: "Tab" },
                { value: "|", label: "Pipe" },
              ]}
            />
          </Field>
          {direction === "csv-to-json" ? (
            <>
              <Switch label="Detect numbers, booleans and nulls" checked={inferTypes} onChange={setInferTypes} />
              <Switch label="Nest dotted headers (a.b → {a:{b}})" checked={nest} onChange={setNest} />
            </>
          ) : (
            <p className="text-xs text-muted">
              Nested objects are flattened to dot-notation columns. Arrays of values are joined with “; ”.
            </p>
          )}
        </PanelSection>
      }
    >
      <ToolActions>
        <Button
          size="sm"
          variant="ghost"
          icon={ArrowLeftRight}
          onClick={() => {
            if (done?.text) setInput(done.text);
            setDirection(direction === "json-to-csv" ? "csv-to-json" : "json-to-csv");
          }}
        >
          Swap
        </Button>
        <CopyButton text={done?.text ?? ""} disabled={!done?.text} />
        <Button
          variant="primary"
          icon={Download}
          disabled={!done?.text}
          onClick={() => done?.text && downloadText(done.text, `${name}.${outExt}`)}
        >
          Export
        </Button>
      </ToolActions>
      <div className="grid h-full min-h-0 gap-3 p-3 max-md:grid-rows-2 md:grid-cols-2">
        <Pane
          title={direction === "json-to-csv" ? "JSON" : "CSV"}
          meta={input ? `${input.length.toLocaleString()} chars` : undefined}
          onOpenFile={acceptText}
          onClear={() => setInput("")}
        >
          <PlainTextArea
            label="Input"
            value={input}
            onChange={setInput}
            wrap={false}
            onDropText={acceptText}
            placeholder={direction === "json-to-csv" ? '[{"name": "Ada", "age": 36}]' : "name,age\nAda,36"}
          />
        </Pane>
        <Pane title={direction === "json-to-csv" ? "CSV" : "JSON"} meta={done?.info}>
          {errText && <p className="border-b border-danger/20 bg-danger-muted px-3 py-1.5 text-xs text-danger">{errText}</p>}
          <PlainTextArea
            label="Output"
            value={done?.text ?? ""}
            readOnly
            wrap={false}
            placeholder="Output appears here"
          />
        </Pane>
      </div>
    </ToolLayout>
  );
}
