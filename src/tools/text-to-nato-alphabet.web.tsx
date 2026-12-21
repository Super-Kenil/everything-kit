"use client";

import { useMemo, useState } from "react";
import { CopyButton } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { useTextHandoff } from "@/components/tool/kit/files";
import { Field, Textarea } from "@/components/tool/kit/inputs";
import { ToolPage } from "@/components/tool/kit/tool-page";

const NATO_LETTERS: Record<string, string> = {
  A: "Alpha",
  B: "Bravo",
  C: "Charlie",
  D: "Delta",
  E: "Echo",
  F: "Foxtrot",
  G: "Golf",
  H: "Hotel",
  I: "India",
  J: "Juliet",
  K: "Kilo",
  L: "Lima",
  M: "Mike",
  N: "November",
  O: "Oscar",
  P: "Papa",
  Q: "Quebec",
  R: "Romeo",
  S: "Sierra",
  T: "Tango",
  U: "Uniform",
  V: "Victor",
  W: "Whiskey",
  X: "X-ray",
  Y: "Yankee",
  Z: "Zulu",
};

const NATO_DIGITS: Record<string, string> = {
  0: "Zero",
  1: "One",
  2: "Two",
  3: "Three",
  4: "Four",
  5: "Five",
  6: "Six",
  7: "Seven",
  8: "Eight",
  9: "Nine",
};

export default function TextToNatoAlphabetTool({
  initial,
}: {
  initial?: { files?: File[]; text?: string };
}) {
  const [input, setInput] = useState("Everything Kit 42");
  const [includeDigits, setIncludeDigits] = useState(true);

  useTextHandoff(initial, setInput);

  const natoText = useMemo(() => {
    if (!input) return "";
    return Array.from(input)
      .map((ch) => {
        const upper = ch.toUpperCase();
        if (upper in NATO_LETTERS) return NATO_LETTERS[upper];
        if (includeDigits && ch in NATO_DIGITS) return NATO_DIGITS[ch];
        return ch;
      })
      .join(" ")
      .replace(/\s{2,}/g, "   ")
      .trim();
  }, [input, includeDigits]);

  useToolStatus(
    input
      ? `${input.length} character${input.length === 1 ? "" : "s"} converted to NATO phonetic words`
      : "Enter text to spell in NATO phonetic alphabet",
  );

  return (
    <ToolPage>
      <section className="card flex flex-col gap-4 p-5">
        <Field label="Text to convert">
          {(id) => (
            <Textarea
              id={id}
              rows={3}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Type text to spell out using the NATO phonetic alphabet…"
            />
          )}
        </Field>
        <Checkbox
          label="Spell digits (0–9) as Zero–Nine"
          checked={includeDigits}
          onChange={setIncludeDigits}
        />
      </section>

      <section className="card flex flex-col gap-3 p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="label">NATO phonetic output</h2>
          <CopyButton text={natoText} label="Copy NATO string" disabled={!natoText} />
        </div>
        <div className="min-h-[72px] rounded-md border border-border bg-field p-4 font-mono text-sm leading-relaxed font-semibold break-words">
          {natoText || <span className="text-muted">NATO phonetic output appears here.</span>}
        </div>
      </section>

      <section className="card p-5">
        <h2 className="label mb-3">NATO alphabet reference</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-6">
          {Object.entries(NATO_LETTERS).map(([letter, word]) => (
            <div key={letter} className="flex items-center justify-between rounded-md border border-border bg-field px-2.5 py-1.5 text-xs">
              <span className="font-mono font-black">{letter}</span>
              <span className="font-semibold text-secondary">{word}</span>
            </div>
          ))}
        </div>
      </section>
    </ToolPage>
  );
}
