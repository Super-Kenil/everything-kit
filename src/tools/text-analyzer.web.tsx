"use client";

import { Fragment, useMemo, useState } from "react";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { Stat } from "@/components/tool/kit/display";
import { useTextHandoff } from "@/components/tool/kit/files";
import { useDebounced } from "@/components/tool/kit/hooks";
import { Field } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { NumberInput } from "@/components/tool/kit/number-input";
import { PanelSection } from "@/components/tool/kit/panel";
import { Pane, PlainTextArea } from "@/components/tool/kit/transform";
import { analyzeText, formatMinutes } from "@/lib/text/analyze";
import { formatNumber, presetString, type ToolPreset } from "@/lib/text/helpers";

export default function TextAnalyzerTool({ preset }: { preset?: ToolPreset }) {
  const focus = presetString(preset, "focus");
  const [text, setText] = useState("");
  const [wpm, setWpm] = useState(238);

  useTextHandoff((t) => setText(t));

  const debounced = useDebounced(text, text.length > 200000 ? 300 : 60);
  const stats = useMemo(() => analyzeText(debounced, { wpm: Math.max(50, wpm) }), [debounced, wpm]);

  useToolStatus(
    focus === "characters"
      ? `${formatNumber(stats.characters)} characters (${formatNumber(stats.charactersNoSpaces)} without spaces) · ${formatNumber(stats.bytes)} bytes`
      : focus === "time"
        ? `Reading: ${formatMinutes(stats.readingTimeMin)} (${wpm} wpm) · Speaking: ${formatMinutes(stats.speakingTimeMin)}`
        : `${formatNumber(stats.words)} words · ${formatNumber(stats.characters)} characters`,
  );

  const maxFreq = stats.topWords[0]?.[1] ?? 1;

  const panel = (
    <Fragment>
      <PanelSection title="Counts">
        <div className="grid grid-cols-2 gap-x-3 gap-y-4">
          <Stat label="Words" value={formatNumber(stats.words)} />
          <Stat label="Characters" value={formatNumber(stats.characters)} sub={`${formatNumber(stats.charactersNoSpaces)} without spaces`} />
          <Stat label="Sentences" value={formatNumber(stats.sentences)} />
          <Stat label="Paragraphs" value={formatNumber(stats.paragraphs)} />
          <Stat label="Lines" value={formatNumber(stats.lines)} />
          <Stat label="Unique words" value={formatNumber(stats.uniqueWords)} />
          <Stat label="Bytes (UTF-8)" value={formatNumber(stats.bytes)} />
        </div>
      </PanelSection>
      <PanelSection title="Readability">
        <div className="grid grid-cols-2 gap-x-3 gap-y-4">
          <Stat label="Reading time" value={formatMinutes(stats.readingTimeMin)} />
          <Stat label="Speaking time" value={formatMinutes(stats.speakingTimeMin)} />
          <Stat label="Avg sentence" value={`${stats.avgSentenceWords.toFixed(1)} words`} />
          <Stat label="Avg word" value={`${stats.avgWordLength.toFixed(1)} chars`} />
        </div>
        <Stat label="Longest word" value={<span className="font-mono text-sm break-all">{stats.longestWord || "-"}</span>} />
        <Field label="Reading speed (words per minute)">{(id) => <NumberInput id={id} value={wpm} min={50} max={1000} onChange={setWpm} />}</Field>
      </PanelSection>
      <PanelSection title="Most frequent words">
        {stats.topWords.length === 0 ? (
          <p className="text-xs text-muted">Common words like “the” and “and” are excluded.</p>
        ) : (
          <ol className="flex flex-col gap-1">
            {stats.topWords.map(([word, count]) => (
              <li className="flex items-center gap-2 text-xs" key={word}>
                <span className="w-24 truncate text-primary">{word}</span>
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-hover">
                  <span className="block h-full rounded-full bg-primary/70" style={{ width: `${(count / maxFreq) * 100}%` }} />
                </span>
                <span className="w-6 text-right text-muted tabular-nums">{count}</span>
              </li>
            ))}
          </ol>
        )}
      </PanelSection>
    </Fragment>
  );

  return (
    <ToolLayout panel={panel} panelTitle="Statistics" panelWidth={300}>
      <div className="flex h-full p-3">
        <Pane title="Text" className="flex-1" onOpenFile={(t) => setText(t)} onClear={() => setText("")}>
          <PlainTextArea
            label="Text to analyze"
            value={text}
            onChange={setText}
            className="font-sans text-[14px]"
            placeholder="Paste or type text to analyze. Statistics update as you type."
            onDropText={(t) => setText(t)}
          />
        </Pane>
      </div>
    </ToolLayout>
  );
}
