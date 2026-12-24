"use client";

import { useMemo, useState } from "react";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { useTextHandoff } from "@/components/tool/kit/files";
import { Field } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { TransformLayout } from "@/components/tool/kit/transform";
import { convertJsToJson } from "@/lib/dev/transform/js-to-json";

const SAMPLE_JS = `export default {
  // Unquoted keys, single quotes, trailing commas
  app: 'Everything Kit',
  version: 2,
  flags: {
    offline: true,
    port: 0x0bbb,
    retries: 1_000,
    note: \`Runs safely without eval()\`,
  },
  optionalField: undefined,
  items: [1, 2, 3,],
};
`;

export default function JavascriptToJsonTool({
  initial,
}: {
  initial?: { files?: File[]; text?: string };
}) {
  const [indent, setIndent] = useState<"2" | "4" | "0">("2");
  const [undefinedMode, setUndefinedMode] = useState<"omit" | "null">("omit");
  const [nonFiniteMode, setNonFiniteMode] = useState<"null" | "string">("null");
  const [input, setInput] = useState(SAMPLE_JS);

  useTextHandoff(initial, (text) => setInput(text));

  const result = useMemo(() => {
    if (!input.trim()) return { out: "", error: null as string | null };
    try {
      return {
        out: convertJsToJson(input, {
          indent: Number(indent),
          undefinedMode,
          nonFiniteMode,
        }),
        error: null,
      };
    } catch (err) {
      return {
        out: "",
        error: err instanceof Error ? err.message : "Could not parse JavaScript literal",
      };
    }
  }, [input, indent, undefinedMode, nonFiniteMode]);

  useToolStatus(
    result.error
      ? { text: result.error, tone: "error" }
      : input.trim()
        ? "Parsed JS literal safely (no eval) → JSON"
        : "Paste a JS object or array literal",
  );

  return (
    <TransformLayout
      input={input}
      setInput={setInput}
      output={result.out}
      inputLabel="JavaScript"
      outputLabel="JSON"
      outputMeta={
        result.error ? (
          <span className="text-danger">{result.error}</span>
        ) : result.out ? (
          <span className="text-success">✓ Valid JSON</span>
        ) : undefined
      }
      downloadName="converted.json"
      options={
        <>
          <Field label="Indent">
            <SegmentedControl
              label="Indent"
              size="xs"
              value={indent}
              onChange={setIndent}
              options={[
                { value: "2", label: "2" },
                { value: "4", label: "4" },
                { value: "0", label: "Min" },
              ]}
            />
          </Field>

          <Field label="undefined">
            <SegmentedControl
              label="Undefined handling"
              size="xs"
              value={undefinedMode}
              onChange={setUndefinedMode}
              options={[
                { value: "omit", label: "Omit" },
                { value: "null", label: "null" },
              ]}
            />
          </Field>

          <Field label="NaN / Infinity">
            <SegmentedControl
              label="Non-finite number handling"
              size="xs"
              value={nonFiniteMode}
              onChange={setNonFiniteMode}
              options={[
                { value: "null", label: "null" },
                { value: "string", label: "String" },
              ]}
            />
          </Field>
        </>
      }
    />
  );
}
