"use client";

import { useMemo, useState } from "react";
import { Shuffle } from "lucide-react";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { Field, Textarea } from "@/components/tool/kit/inputs";
import { NumberInput } from "@/components/tool/kit/number-input";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { ToolPage } from "@/components/tool/kit/tool-page";

type Unit = "paragraphs" | "sentences" | "words";

const WORDS = [
  "lorem",
  "ipsum",
  "dolor",
  "sit",
  "amet",
  "consectetur",
  "adipiscing",
  "elit",
  "sed",
  "do",
  "eiusmod",
  "tempor",
  "incididunt",
  "ut",
  "labore",
  "et",
  "dolore",
  "magna",
  "aliqua",
  "enim",
  "ad",
  "minim",
  "veniam",
  "quis",
  "nostrud",
  "exercitation",
  "ullamco",
  "laboris",
  "nisi",
  "aliquip",
  "ex",
  "ea",
  "commodo",
  "consequat",
  "duis",
  "aute",
  "irure",
  "in",
  "reprehenderit",
  "voluptate",
  "velit",
  "esse",
  "cillum",
  "eu",
  "fugiat",
  "nulla",
  "pariatur",
  "excepteur",
  "sint",
  "occaecat",
  "cupidatat",
  "non",
  "proident",
  "sunt",
  "culpa",
  "qui",
  "officia",
  "deserunt",
  "mollit",
  "anim",
  "id",
  "est",
  "laborum",
  "curabitur",
  "pretium",
  "tincidunt",
  "lacus",
  "nunc",
  "pharetra",
];

const OPENING = "Lorem ipsum dolor sit amet, consectetur adipiscing elit.";

function generateLorem(opts: {
  unit: Unit;
  count: number;
  startClassic: boolean;
  wrapTags: boolean;
  seed: number;
}): string {
  let state = (opts.seed || 1) >>> 0;
  const nextInt = (max: number) => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state % max;
  };
  const nextWord = () => WORDS[nextInt(WORDS.length)];
  const makeSentence = (minW = 7, maxW = 14) => {
    const len = minW + nextInt(maxW - minW + 1);
    const list = Array.from({ length: len }, (_, idx) => nextWord());
    list[0] = list[0][0].toUpperCase() + list[0].slice(1);
    if (len > 9) {
      const comma = 3 + nextInt(len - 6);
      list[comma] += ",";
    }
    return `${list.join(" ")}.`;
  };

  const n = Math.max(1, opts.count);

  if (opts.unit === "words") {
    const base = opts.startClassic ? OPENING.replace(/[.,]/g, "").split(/\s+/) : [];
    const list: string[] = [];
    for (let i = 0; i < n; i++) {
      list.push(i < base.length ? base[i] : nextWord());
    }
    return list.join(" ");
  }

  if (opts.unit === "sentences") {
    const list: string[] = [];
    for (let i = 0; i < n; i++) {
      list.push(i === 0 && opts.startClassic ? OPENING : makeSentence());
    }
    return list.join(" ");
  }

  const paragraphs: string[] = [];
  for (let p = 0; p < n; p++) {
    const sc = 3 + nextInt(3);
    const sents: string[] = [];
    for (let s = 0; s < sc; s++) {
      sents.push(p === 0 && s === 0 && opts.startClassic ? OPENING : makeSentence());
    }
    const body = sents.join(" ");
    paragraphs.push(opts.wrapTags ? `<p>${body}</p>` : body);
  }
  return paragraphs.join("\n\n");
}

export default function LoremIpsumGenerator() {
  const [unit, setUnit] = useState<Unit>("paragraphs");
  const [count, setCount] = useState(3);
  const [startClassic, setStartClassic] = useState(true);
  const [wrapTags, setWrapTags] = useState(false);
  const [seed, setSeed] = useState(42);

  const maxCount = unit === "words" ? 1000 : 50;
  const clampedCount = Math.max(1, Math.min(maxCount, Math.round(count)));

  const text = useMemo(
    () =>
      generateLorem({
        unit,
        count: clampedCount,
        startClassic,
        wrapTags,
        seed,
      }),
    [unit, clampedCount, startClassic, wrapTags, seed]
  );

  const wordCount = useMemo(
    () => (text.trim() ? text.trim().split(/\s+/).length : 0),
    [text]
  );

  useToolStatus(`${wordCount} words · ${text.length} characters`);

  return (
    <>
      <ToolActions>
        <Button
          icon={Shuffle}
          onClick={() => setSeed((s) => (Math.imul(0x41c64e6d, s) + 12345) >>> 0)}
        >
          Shuffle
        </Button>
        <CopyButton variant="primary" text={text} label="Copy text" />
      </ToolActions>

      <ToolPage>
        <section className="card flex flex-wrap items-end gap-4 p-5">
          <Field label="Unit">
            <SegmentedControl
              label="Output unit"
              value={unit}
              onChange={(next) => {
                setUnit(next);
                if (next !== "words" && count > 50) setCount(5);
              }}
              options={[
                { value: "paragraphs", label: "Paragraphs" },
                { value: "sentences", label: "Sentences" },
                { value: "words", label: "Words" },
              ]}
            />
          </Field>

          <Field label="Count" className="w-28">
            <NumberInput
              value={clampedCount}
              min={1}
              max={maxCount}
              onChange={(v) => setCount(Math.max(1, Math.min(maxCount, Math.round(v))))}
            />
          </Field>

          <div className="flex flex-wrap items-center gap-4 pb-1.5">
            <Checkbox
              checked={startClassic}
              onChange={setStartClassic}
              label="Start with “Lorem ipsum…”"
            />
            {unit === "paragraphs" && (
              <Checkbox checked={wrapTags} onChange={setWrapTags} label="Wrap in <p> tags" />
            )}
          </div>
        </section>

        <section className="card flex flex-col gap-3 p-5">
          <div className="flex items-center justify-between">
            <span className="label">Generated copy</span>
            <CopyButton size="xs" text={text} label="Copy" />
          </div>
          <Textarea
            readOnly
            rows={14}
            value={text}
            aria-label="Generated Lorem Ipsum text"
            className="text-[14px] leading-relaxed"
          />
        </section>
      </ToolPage>
    </>
  );
}
