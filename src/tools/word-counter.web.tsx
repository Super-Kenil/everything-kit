"use client";

import { useMemo, useState } from "react";
import { CopyButton, Section, Stat, Workspace } from "@/components/tool/kit";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useIncomingFiles } from "@/lib/use-files";

const STOP = new Set("the a an and or but of to in on at for with is are was were be been it this that as by from you your i we they he she not have has had do does did will would can could".split(" "));

export default function WordCounter() {
  const [text, setText] = useState("");
  useIncomingFiles(async (f) => setText(await f[0].text()));

  const s = useMemo(() => {
    const words = text.match(/[\p{L}\p{N}'’-]+/gu) ?? [];
    const sentences = text.split(/[.!?]+(?:\s|$)/).filter((x) => x.trim()).length;
    const paragraphs = text.split(/\n\s*\n/).filter((x) => x.trim()).length;
    const freq = new Map<string, number>();
    for (const w of words) {
      const k = w.toLowerCase();
      if (k.length < 3 || STOP.has(k)) continue;
      freq.set(k, (freq.get(k) ?? 0) + 1);
    }
    return {
      words: words.length,
      chars: [...text].length,
      noSpace: [...text.replace(/\s/g, "")].length,
      bytes: new TextEncoder().encode(text).length,
      sentences,
      paragraphs,
      lines: text ? text.split("\n").length : 0,
      read: Math.max(0, Math.ceil(words.length / 238)),
      speak: Math.max(0, Math.ceil(words.length / 150)),
      avg: words.length ? (words.reduce((a, w) => a + w.length, 0) / words.length).toFixed(1) : "0",
      top: [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10),
    };
  }, [text]);

  return (
    <Workspace
      status={`${s.words} words · ${s.chars} characters`}
      side={
        <>
          <Section title="Time">
            <div className="grid grid-cols-2 gap-2">
              <Stat label="Reading" value={`${s.read} min`} />
              <Stat label="Speaking" value={`${s.speak} min`} />
            </div>
          </Section>
          <Section title="Details">
            <dl className="grid grid-cols-2 gap-y-1.5 text-[13px]">
              <dt className="text-muted">Sentences</dt>
              <dd className="text-right font-bold">{s.sentences}</dd>
              <dt className="text-muted">Paragraphs</dt>
              <dd className="text-right font-bold">{s.paragraphs}</dd>
              <dt className="text-muted">Lines</dt>
              <dd className="text-right font-bold">{s.lines}</dd>
              <dt className="text-muted">No spaces</dt>
              <dd className="text-right font-bold">{s.noSpace}</dd>
              <dt className="text-muted">Bytes (UTF-8)</dt>
              <dd className="text-right font-bold">{s.bytes}</dd>
              <dt className="text-muted">Avg word length</dt>
              <dd className="text-right font-bold">{s.avg}</dd>
            </dl>
          </Section>
          <Section title="Top keywords">
            {s.top.length ? (
              <ul className="flex flex-col gap-1.5">
                {s.top.map(([w, n]) => (
                  <li key={w} className="flex items-center gap-2 text-[12.5px]">
                    <span className="w-24 truncate font-bold">{w}</span>
                    <span className="h-2.5 flex-1 overflow-hidden rounded-full border border-border bg-muted">
                      <span className="block h-full bg-cat" style={{ width: `${(n / s.top[0][1]) * 100}%` }} />
                    </span>
                    <span className="w-6 text-right font-mono">{n}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[13px] text-muted">Start typing to see keyword density.</p>
            )}
          </Section>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3 border-b border-border bg-background p-4 sm:grid-cols-4">
        <Stat big label="Words" value={s.words} />
        <Stat big label="Characters" value={s.chars} />
        <Stat big label="Sentences" value={s.sentences} />
        <Stat big label="Paragraphs" value={s.paragraphs} />
      </div>
      <div className="relative">
        <Textarea
          aria-label="Text"
          value={text}
          onValueChange={setText}
          placeholder="Type or paste your text here…"
          className="scroll-thin h-[calc(100dvh-56px-34px-110px)] min-h-[360px] w-full resize-none rounded-none border-0 bg-field p-5 text-[15px] leading-relaxed shadow-none placeholder:text-ink-4 focus-visible:ring-0 dark:bg-field md:text-[15px]"
        />
        <div className="absolute right-3 bottom-3 flex gap-2">
          <CopyButton text={text} disabled={!text} />
          <Button variant="outline" size="sm" onClick={() => setText("")} disabled={!text}>
            Clear
          </Button>
        </div>
      </div>
    </Workspace>
  );
}
