"use client";

import { useMemo, useState } from "react";
import { dump, JSON_SCHEMA, loadAll } from "js-yaml";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { useTextHandoff } from "@/components/tool/kit/files";
import { Field } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { TransformLayout } from "@/components/tool/kit/transform";
import { presetString } from "@/lib/design/helpers";

const SAMPLE_YAML = `# Service configuration
service:
  name: everything-kit
  replicas: 3
  ports: [80, 443]
  env:
    LOG_LEVEL: info
    FEATURES:
      - local-first
      - offline
`;

export default function YamlFormatterTool({
  initial,
  preset,
}: {
  initial?: { files?: File[]; text?: string };
  preset?: Record<string, unknown>;
}) {
  const [mode, setMode] = useState<"format" | "to-json" | "from-json">(
    presetString(preset, "mode", ["format", "to-json", "from-json"] as const) ?? "format",
  );
  const [input, setInput] = useState(SAMPLE_YAML);
  const [indent, setIndent] = useState<"2" | "4">("2");
  const [sortKeys, setSortKeys] = useState(false);

  useTextHandoff(initial, (text) => {
    setInput(text);
    if (/^\s*[{[]/.test(text)) setMode("from-json");
  });

  const result = useMemo(() => {
    if (!input.trim()) return { out: "", error: null as string | null, docs: 0 };
    try {
      const ind = Number(indent);
      if (mode === "from-json") {
        const parsed = JSON.parse(input);
        return {
          out: dump(parsed, { indent: ind, sortKeys, lineWidth: 100, noRefs: true }),
          error: null,
          docs: 1,
        };
      }
      const docs = loadAll(input, null, { schema: JSON_SCHEMA }) as unknown[];
      if (mode === "to-json") {
        const value = docs.length === 1 ? docs[0] : docs;
        return { out: JSON.stringify(value, null, ind), error: null, docs: docs.length };
      }
      return {
        out: docs.map((d) => dump(d, { indent: ind, sortKeys, lineWidth: 100, noRefs: true })).join("---\n"),
        error: null,
        docs: docs.length,
      };
    } catch (err) {
      const e = err as { mark?: { line: number; column: number }; reason?: string; message?: string };
      if (e.mark) {
        return {
          out: "",
          error: `Line ${e.mark.line + 1}, column ${e.mark.column + 1}: ${e.reason ?? e.message ?? "Invalid YAML"}`,
          docs: 0,
        };
      }
      return { out: "", error: (e.message ?? "Invalid input").replace(/^JSON\.parse: /, ""), docs: 0 };
    }
  }, [input, mode, indent, sortKeys]);

  useToolStatus(
    result.error
      ? { text: "Invalid input", tone: "error" }
      : result.docs
        ? `Valid · ${result.docs} document${result.docs === 1 ? "" : "s"}`
        : "Paste YAML",
  );

  return (
    <TransformLayout
      input={input}
      setInput={setInput}
      output={result.out}
      inputLabel={mode === "from-json" ? "JSON" : "YAML"}
      outputLabel={mode === "to-json" ? "JSON" : "YAML"}
      outputMeta={
        result.error ? (
          <span className="text-danger">{result.error}</span>
        ) : result.docs ? (
          <span className="text-success">✓ Valid</span>
        ) : undefined
      }
      downloadName={mode === "to-json" ? "data.json" : "data.yaml"}
      options={
        <>
          <SegmentedControl
            label="Mode"
            value={mode}
            onChange={setMode}
            options={[
              { value: "format", label: "Format YAML" },
              { value: "to-json", label: "YAML → JSON" },
              { value: "from-json", label: "JSON → YAML" },
            ]}
          />
          <Field label="Indent">
            <SegmentedControl
              label="Indent"
              size="xs"
              value={indent}
              onChange={setIndent}
              options={[
                { value: "2", label: "2" },
                { value: "4", label: "4" },
              ]}
            />
          </Field>
          {mode !== "to-json" && <Checkbox label="Sort keys" checked={sortKeys} onChange={setSortKeys} />}
        </>
      }
    />
  );
}
