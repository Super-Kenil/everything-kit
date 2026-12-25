"use client";

import { Fragment, useMemo, useState } from "react";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { MiniTable } from "@/components/tool/kit/display";
import { useTextHandoff } from "@/components/tool/kit/files";
import { Field } from "@/components/tool/kit/inputs";
import { NumberInput } from "@/components/tool/kit/number-input";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { TransformLayout } from "@/components/tool/kit/transform";
import { presetString, type ToolPreset } from "@/lib/text/helpers";

const STOP_WORDS = new Set(
  "a an and are as at be but by for from has have he her his i in is it its of on or our she so that the their them they this to was we were will with you your".split(" "),
);

function tokenizeWords(text: string): string[] {
  return (
    text
      .toLowerCase()
      .match(/[\p{L}\p{N}'’]+/gu)
      ?.map((w) => w.replace(/^['’]+|['’]+$/g, ""))
      .filter(Boolean) ?? []
  );
}

function repeatedWords(text: string, opts: { ignoreStopWords: boolean; minLength: number; minCount: number }) {
  const counts = new Map<string, number>();
  for (const w of tokenizeWords(text)) {
    if (w.length < opts.minLength || (opts.ignoreStopWords && STOP_WORDS.has(w))) continue;
    counts.set(w, (counts.get(w) ?? 0) + 1);
  }
  return [...counts]
    .filter(([, count]) => count >= opts.minCount)
    .map(([phrase, count]) => ({ phrase, count }))
    .sort((a, b) => b.count - a.count || a.phrase.localeCompare(b.phrase));
}

function repeatedPhrases(text: string, opts: { minWords: number; maxWords: number; minCount: number }) {
  const words = tokenizeWords(text);
  const counts = new Map<string, number>();
  for (let n = opts.minWords; n <= opts.maxWords; n++) {
    for (let i = 0; i + n <= words.length; i++) {
      const slice = words.slice(i, i + n);
      if (slice.every((w) => STOP_WORDS.has(w))) continue;
      const phrase = slice.join(" ");
      counts.set(phrase, (counts.get(phrase) ?? 0) + 1);
    }
  }
  const all = [...counts]
    .filter(([, count]) => count >= opts.minCount)
    .map(([phrase, count]) => ({ phrase, count }))
    .sort((a, b) => b.phrase.split(" ").length - a.phrase.split(" ").length);

  const deduped: { phrase: string; count: number }[] = [];
  for (const item of all) {
    if (!deduped.some((longer) => longer.count === item.count && ` ${longer.phrase} `.includes(` ${item.phrase} `))) {
      deduped.push(item);
    }
  }
  return deduped.sort((a, b) => b.count - a.count || b.phrase.length - a.phrase.length);
}

const SAMPLE = `Our product helps teams work faster. Our product is simple to use, and our product is private by design.
Teams love that it is fast. It is fast because everything runs on-device. Everything runs on-device, so that your files never leave the device.`;

export default function TextRepeatsTool({ preset }: { preset?: ToolPreset }) {
  const [mode, setMode] = useState<"words" | "phrases">(() => presetString(preset, "mode", ["words", "phrases"] as const) ?? "words");
  const [text, setText] = useState(SAMPLE);
  const [ignoreStop, setIgnoreStop] = useState(true);
  const [minLen, setMinLen] = useState(3);
  const [minWords, setMinWords] = useState(2);

  useTextHandoff((t) => setText(t));

  const items = useMemo(
    () =>
      mode === "words"
        ? repeatedWords(text, { ignoreStopWords: ignoreStop, minLength: minLen, minCount: 2 })
        : repeatedPhrases(text, { minWords, maxWords: 8, minCount: 2 }),
    [text, mode, ignoreStop, minLen, minWords],
  );

  const doubles = useMemo(
    () => [...text.matchAll(/\b([\p{L}]+)\s+\1\b/giu)].map((m) => ({ word: m[1], index: m.index })),
    [text],
  );

  useToolStatus(
    `${items.length} repeated ${mode}${doubles.length ? ` · ${doubles.length} doubled word${doubles.length === 1 ? "" : "s"} (“${doubles[0].word} ${doubles[0].word}”)` : ""}`,
  );

  return (
    <TransformLayout
      input={text}
      setInput={setText}
      output={items.map((x) => `${x.count}\t${x.phrase}`).join("\n")}
      inputLabel="Text"
      outputLabel={mode === "words" ? "Repeated words" : "Repeated phrases"}
      mono={false}
      outputNode={
        <div className="min-h-0 flex-1 overflow-auto p-2">
          {doubles.length > 0 && (
            <p className="mb-2 rounded-md border border-warning/30 bg-[var(--warning-soft)] p-2.5 text-sm font-medium text-foreground">
              Doubled: {doubles.map((d) => `“${d.word} ${d.word}”`).join(", ")}
            </p>
          )}
          <MiniTable
            caption={mode === "words" ? "Words" : "Phrases"}
            className="shadow-none"
            maxHeight={9999}
            columns={["Count", mode === "words" ? "Word" : "Phrase"]}
            numeric={[0]}
            rows={items.slice(0, 500).map((x) => [String(x.count), x.phrase])}
          />
        </div>
      }
      options={
        <Fragment>
          <SegmentedControl
            label="Find"
            value={mode}
            onChange={setMode}
            options={[
              { value: "words", label: "Words" },
              { value: "phrases", label: "Phrases" },
            ]}
          />
          {mode === "words" ? (
            <Fragment>
              <Checkbox label="Ignore common words (the, and, of…)" checked={ignoreStop} onChange={setIgnoreStop} />
              <Field label="Min length">{(id) => <NumberInput id={id} value={minLen} min={1} max={20} onChange={setMinLen} />}</Field>
            </Fragment>
          ) : (
            <Field label="Min words">{(id) => <NumberInput id={id} value={minWords} min={2} max={8} onChange={setMinWords} />}</Field>
          )}
        </Fragment>
      }
    />
  );
}
