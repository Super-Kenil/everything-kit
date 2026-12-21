"use client";

import { useMemo, useState } from "react";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { useTextHandoff } from "@/components/tool/kit/files";
import { Field, Input } from "@/components/tool/kit/inputs";
import { NumberInput } from "@/components/tool/kit/number-input";
import { TransformLayout } from "@/components/tool/kit/transform";

function obfuscate(
  input: string,
  opts: { keepFirst: number; keepLast: number; keepSpaces: boolean; replacement: string },
): string {
  const repl = opts.replacement || "*";
  const chars = Array.from(input);
  return chars
    .map((ch, idx) => {
      if (opts.keepSpaces && /\s/.test(ch)) return ch;
      if (idx < opts.keepFirst || idx >= chars.length - opts.keepLast) return ch;
      return repl;
    })
    .join("");
}

export default function StringObfuscatorTool({
  initial,
}: {
  initial?: { files?: File[]; text?: string };
}) {
  const [input, setInput] = useState("demo-api-token-1234567890");
  const [keepFirst, setKeepFirst] = useState(4);
  const [keepLast, setKeepLast] = useState(4);
  const [keepSpaces, setKeepSpaces] = useState(true);
  const [replacement, setReplacement] = useState("*");

  useTextHandoff(initial, setInput);

  const output = useMemo(
    () =>
      input
        .split(/\r?\n/)
        .map((line) =>
          obfuscate(line, {
            keepFirst: Math.max(0, keepFirst),
            keepLast: Math.max(0, keepLast),
            keepSpaces,
            replacement,
          }),
        )
        .join("\n"),
    [input, keepFirst, keepLast, keepSpaces, replacement],
  );

  useToolStatus(`Keeping first ${keepFirst} and last ${keepLast} characters per line`);

  return (
    <TransformLayout
      input={input}
      setInput={setInput}
      output={output}
      inputLabel="Original string(s)"
      outputLabel="Obfuscated output"
      downloadName="obfuscated.txt"
      options={
        <>
          <Field label="Keep first">
            {(id) => (
              <NumberInput
                id={id}
                value={keepFirst}
                min={0}
                max={200}
                onChange={setKeepFirst}
                className="w-24"
              />
            )}
          </Field>
          <Field label="Keep last">
            {(id) => (
              <NumberInput
                id={id}
                value={keepLast}
                min={0}
                max={200}
                onChange={setKeepLast}
                className="w-24"
              />
            )}
          </Field>
          <Field label="Mask character">
            {(id) => (
              <Input
                id={id}
                value={replacement}
                maxLength={2}
                onChange={(e) => setReplacement(e.target.value)}
                className="w-20 font-mono text-center"
              />
            )}
          </Field>
          <Checkbox label="Keep whitespace" checked={keepSpaces} onChange={setKeepSpaces} />
        </>
      }
    />
  );
}
