"use client";

import { useMemo, useState } from "react";
import { ArrowRight } from "lucide-react";
import { CopyButton } from "@/components/tool/kit/buttons";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { useTextHandoff } from "@/components/tool/kit/files";
import { Field, Textarea } from "@/components/tool/kit/inputs";
import { ToolPage } from "@/components/tool/kit/tool-page";

function toNumeronym(word: string): string {
  const chars = Array.from(word.trim());
  if (chars.length <= 3) return chars.join("");
  return `${chars[0]}${chars.length - 2}${chars[chars.length - 1]}`;
}

export default function NumeronymGeneratorTool({
  initial,
}: {
  initial?: { files?: File[]; text?: string };
}) {
  const [input, setInput] = useState("internationalization\nlocalization\naccessibility\nkubernetes");

  useTextHandoff(initial, setInput);

  const results = useMemo(
    () =>
      input
        .split(/\r?\n/)
        .map((w) => w.trim())
        .filter(Boolean)
        .map((word) => ({ word, numeronym: toNumeronym(word) })),
    [input],
  );

  const outputText = results.map((r) => r.numeronym).join("\n");

  useToolStatus(`${results.length} numeronym${results.length === 1 ? "" : "s"} generated`);

  return (
    <ToolPage>
      <section className="card flex flex-col gap-4 p-5">
        <Field label="Words (one per line)" hint="e.g. internationalization → i18n">
          {(id) => (
            <Textarea
              id={id}
              rows={4}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Enter words to convert into numeronyms…"
            />
          )}
        </Field>
      </section>

      <section className="card flex flex-col gap-3 p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="label">Numeronyms</h2>
          <CopyButton text={outputText} label="Copy all" disabled={!outputText} />
        </div>

        {results.length === 0 ? (
          <p className="text-sm text-muted">Enter at least one word above.</p>
        ) : (
          <ul className="divide-y divide-border">
            {results.map((item, idx) => (
              <li key={`${item.word}-${idx}`} className="flex items-center gap-3 py-2">
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-secondary">
                  {item.word}
                </span>
                <ArrowRight className="size-4 shrink-0 text-muted" />
                <code className="rounded-md border border-border bg-secondary px-2.5 py-0.5 font-mono text-base font-semibold">
                  {item.numeronym}
                </code>
                <CopyButton iconOnly size="xs" text={item.numeronym} label={`Copy ${item.numeronym}`} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </ToolPage>
  );
}
