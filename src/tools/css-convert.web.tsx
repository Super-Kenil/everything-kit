"use client";

import { useMemo, useState } from "react";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { useTextHandoff } from "@/components/tool/kit/files";
import { Field } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { TransformLayout } from "@/components/tool/kit/transform";
import { presetString, type ToolPreset } from "@/lib/design/helpers";
import { convertCss, type CssConvertMode } from "@/lib/dev/transform/css-convert";

const SAMPLE_CSS = `.card {
  display: flex;
  flex-direction: column;
  padding: 16px 24px;
  border-radius: 12px;
  background-color: #ffffff;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);
  line-height: 1.5;
  z-index: 10;
  --accent: #2563eb;
}

@media (max-width: 640px) {
  .card {
    padding: 12px;
  }
}
`;

const MODES: readonly CssConvertMode[] = ["js-objects", "template-literal"];

export default function CssConvertTool({
  initial,
  preset,
}: {
  initial?: { files?: File[]; text?: string };
  preset?: ToolPreset;
}) {
  const initialMode = presetString(preset, "mode", MODES) ?? "js-objects";
  const [mode, setMode] = useState<CssConvertMode>(initialMode);
  const [quotes, setQuotes] = useState<"double" | "single">("single");
  const [indent, setIndent] = useState<"2" | "4">("2");
  const [wrapExport, setWrapExport] = useState(true);
  const [input, setInput] = useState(SAMPLE_CSS);

  useTextHandoff(initial, (text) => setInput(text));

  const result = useMemo(() => {
    if (!input.trim()) return { out: "", error: null as string | null };
    try {
      return {
        out: convertCss(input, mode, { quotes, indent: Number(indent), wrapExport }),
        error: null,
      };
    } catch (err) {
      return {
        out: "",
        error: err instanceof Error ? err.message : "Could not parse CSS",
      };
    }
  }, [input, mode, quotes, indent, wrapExport]);

  useToolStatus(
    result.error
      ? { text: result.error, tone: "error" }
      : input.trim()
        ? `Converted CSS → ${mode === "js-objects" ? "JS Object" : "Template Literal"} · on-device`
        : "Paste CSS to convert",
  );

  return (
    <TransformLayout
      input={input}
      setInput={setInput}
      output={result.out}
      inputLabel="CSS"
      outputLabel={mode === "js-objects" ? "JS Objects" : "Template Literal"}
      outputMeta={
        result.error ? (
          <span className="text-danger">{result.error}</span>
        ) : result.out ? (
          <span className="text-success">✓ Converted</span>
        ) : undefined
      }
      downloadName="styles.js"
      options={
        <>
          <Field label="Target">
            <SegmentedControl
              label="Target format"
              value={mode}
              onChange={setMode}
              options={[
                { value: "js-objects", label: "JS Objects" },
                { value: "template-literal", label: "Template Literal" },
              ]}
            />
          </Field>

          {mode === "js-objects" && (
            <>
              <Field label="Quotes">
                <SegmentedControl
                  label="Quote style"
                  size="xs"
                  value={quotes}
                  onChange={setQuotes}
                  options={[
                    { value: "single", label: "Single" },
                    { value: "double", label: "Double" },
                  ]}
                />
              </Field>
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
              <Checkbox
                label="export const styles"
                checked={wrapExport}
                onChange={setWrapExport}
                className="mb-1.5"
              />
            </>
          )}
        </>
      }
    />
  );
}
