"use client";

import { useMemo, useState } from "react";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { useTextHandoff } from "@/components/tool/kit/files";
import { Field } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { TransformLayout } from "@/components/tool/kit/transform";
import { convertCssToTailwind } from "@/lib/dev/transform/css-to-tailwind";

const SAMPLE_CSS = `.card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px 24px;
  border-radius: 12px;
  background-color: #ffffff;
  color: #111827;
  font-size: 14px;
  font-weight: 600;
  border: 1px solid #e5e7eb;
}

.card:hover {
  background-color: #f9fafb;
  cursor: pointer;
}

@media (min-width: 768px) {
  .card {
    flex-direction: row;
    padding: 24px;
  }
}
`;

export default function CssToTailwindTool({
  initial,
}: {
  initial?: { files?: File[]; text?: string };
}) {
  const [outputFormat, setOutputFormat] = useState<"rules" | "classes" | "jsx">("rules");
  const [remBase, setRemBase] = useState<"16" | "10">("16");
  const [input, setInput] = useState(SAMPLE_CSS);

  useTextHandoff(initial, (text) => setInput(text));

  const result = useMemo(() => {
    if (!input.trim()) return { output: "", classes: [] as string[], unmapped: [] as string[] };
    return convertCssToTailwind(input, { outputFormat, remBase: Number(remBase) });
  }, [input, outputFormat, remBase]);

  useToolStatus(
    input.trim()
      ? `${result.classes.length} utility class${result.classes.length === 1 ? "" : "es"}${result.unmapped.length ? ` · ${result.unmapped.length} unmapped` : ""}`
      : "Paste CSS to translate to Tailwind classes",
  );

  return (
    <TransformLayout
      input={input}
      setInput={setInput}
      output={result.output}
      inputLabel="CSS"
      outputLabel="Tailwind CSS"
      outputMeta={
        result.classes.length ? (
          <span className="text-success">✓ {result.classes.length} classes</span>
        ) : undefined
      }
      downloadName={outputFormat === "rules" ? "styles.css" : "classes.txt"}
      options={
        <>
          <Field label="Output">
            <SegmentedControl
              label="Output format"
              value={outputFormat}
              onChange={setOutputFormat}
              options={[
                { value: "rules", label: "@apply rules" },
                { value: "classes", label: "Classes" },
                { value: "jsx", label: "JSX className" },
              ]}
            />
          </Field>
          <Field label="rem base">
            <SegmentedControl
              label="Root font size"
              size="xs"
              value={remBase}
              onChange={setRemBase}
              options={[
                { value: "16", label: "16px" },
                { value: "10", label: "10px" },
              ]}
            />
          </Field>
        </>
      }
    />
  );
}
