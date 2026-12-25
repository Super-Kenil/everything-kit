"use client";

import { useMemo, useState } from "react";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { useTextHandoff } from "@/components/tool/kit/files";
import { Field } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { TransformLayout } from "@/components/tool/kit/transform";
import { convertHtmlToPug } from "@/lib/dev/transform/html-to-pug";

const SAMPLE_HTML = `<!DOCTYPE html>
<html lang="en">
  <head>
    <title>Everything Kit</title>
  </head>
  <body>
    <main id="app" class="container mx-auto">
      <!-- Hero section -->
      <h1 class="title">Hello Pug</h1>
      <p>Clean indentation without closing tags.</p>
      <a href="https://everything.sknl.dev" target="_blank">Open site</a>
      <input type="text" name="query" disabled>
    </main>
  </body>
</html>
`;

export default function HtmlToPugTool({
  initial,
}: {
  initial?: { files?: File[]; text?: string };
}) {
  const [indent, setIndent] = useState<"2" | "4">("2");
  const [fragment, setFragment] = useState(false);
  const [doubleQuotes, setDoubleQuotes] = useState(true);
  const [commas, setCommas] = useState(true);
  const [input, setInput] = useState(SAMPLE_HTML);

  useTextHandoff(initial, (text) => setInput(text));

  const result = useMemo(() => {
    if (!input.trim()) return { out: "", error: null as string | null };
    try {
      return {
        out: convertHtmlToPug(input, {
          indent: Number(indent),
          fragment,
          doubleQuotes,
          commas,
        }),
        error: null,
      };
    } catch (err) {
      return {
        out: "",
        error: err instanceof Error ? err.message : "Could not convert HTML",
      };
    }
  }, [input, indent, fragment, doubleQuotes, commas]);

  useToolStatus(
    result.error
      ? { text: result.error, tone: "error" }
      : input.trim()
        ? "Converted HTML → Pug on-device"
        : "Paste HTML to convert",
  );

  return (
    <TransformLayout
      input={input}
      setInput={setInput}
      output={result.out}
      inputLabel="HTML"
      outputLabel="Pug"
      outputMeta={
        result.error ? (
          <span className="text-danger">{result.error}</span>
        ) : result.out ? (
          <span className="text-success">✓ Converted</span>
        ) : undefined
      }
      downloadName="template.pug"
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
              ]}
            />
          </Field>
          <Checkbox label="Fragment" checked={fragment} onChange={setFragment} className="mb-1.5" />
          <Checkbox label="Double quotes" checked={doubleQuotes} onChange={setDoubleQuotes} className="mb-1.5" />
          <Checkbox label="Commas" checked={commas} onChange={setCommas} className="mb-1.5" />
        </>
      }
    />
  );
}
