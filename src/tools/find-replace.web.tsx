"use client";

import { Fragment, useMemo, useState } from "react";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { useTextHandoff } from "@/components/tool/kit/files";
import { Field, Input } from "@/components/tool/kit/inputs";
import { TransformLayout } from "@/components/tool/kit/transform";
import { findReplace } from "@/lib/text/ops";

export default function FindReplaceTool() {
  const [input, setInput] = useState("The quick brown fox jumps over the lazy dog.\nThe dog sleeps.\nOrder #1042 shipped on 2024-03-09.");
  const [query, setQuery] = useState("dog");
  const [replacement, setReplacement] = useState("cat");
  const [regex, setRegex] = useState(false);
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [wholeWord, setWholeWord] = useState(true);

  useTextHandoff((t) => setInput(t));

  const res = useMemo(() => {
    try {
      return { ...findReplace(input, query, replacement, { regex, caseSensitive, wholeWord }), error: null as string | null };
    } catch (e) {
      return { text: input, count: 0, error: (e as Error).message.replace(/^Invalid regular expression: /, "") };
    }
  }, [input, query, replacement, regex, caseSensitive, wholeWord]);

  useToolStatus(res.error ? { text: "Invalid pattern", tone: "error" } : `${res.count} replacement${res.count === 1 ? "" : "s"}`);

  return (
    <TransformLayout
      input={input}
      setInput={setInput}
      output={res.text}
      outputMeta={res.error ? undefined : `${res.count} replaced`}
      mono={false}
      downloadName="replaced.txt"
      options={
        <Fragment>
          <Field label="Find" className="min-w-[200px] flex-1">
            {(id) => (
              <Input
                id={id}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="font-mono"
                aria-invalid={!!res.error}
                placeholder={regex ? "Regular expression" : "Text"}
              />
            )}
          </Field>
          <Field label="Replace with" className="min-w-[200px] flex-1" hint={regex ? "Use $1, $<name> or $& for groups" : undefined}>
            {(id) => <Input id={id} value={replacement} onChange={(e) => setReplacement(e.target.value)} className="font-mono" />}
          </Field>
          <div className="flex flex-wrap gap-x-4 gap-y-1 pb-1.5">
            <Checkbox label="Regex" checked={regex} onChange={setRegex} />
            <Checkbox label="Match case" checked={caseSensitive} onChange={setCaseSensitive} />
            <Checkbox label="Whole words" checked={wholeWord} onChange={setWholeWord} />
          </div>
          {res.error && <span className="text-xs font-semibold text-danger">{res.error}</span>}
        </Fragment>
      }
    />
  );
}
