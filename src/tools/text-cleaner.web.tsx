"use client";

import { Fragment, useMemo, useState } from "react";
import { ArrowUp, Download, Shuffle } from "lucide-react";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { useTextHandoff } from "@/components/tool/kit/files";
import { useDebounced } from "@/components/tool/kit/hooks";
import { ToolLayout } from "@/components/tool/kit/layout";
import { PanelSection } from "@/components/tool/kit/panel";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Switch } from "@/components/tool/kit/switch";
import { Pane, PlainTextArea } from "@/components/tool/kit/transform";
import { Radio, RadioGroup } from "@/components/ui/radio-group";
import { downloadText, presetString, type ToolPreset } from "@/lib/text/helpers";

type CleanOpId =
  | "trimLines"
  | "collapseSpaces"
  | "removeEmptyLines"
  | "dedupeLines"
  | "dedupeLinesInsensitive"
  | "removeLineNumbers"
  | "sortAsc"
  | "sortDesc"
  | "sortNatural"
  | "sortLength"
  | "reverseLines"
  | "shuffleLines"
  | "removeUrls"
  | "removeEmails"
  | "stripHtml"
  | "smartQuotesToStraight";

type ExtractKind = "urls" | "emails" | "hashtags" | "mentions" | "numbers" | "phones";

const CLEAN_OPS: { id: CleanOpId; label: string; group: string }[] = [
  { id: "trimLines", label: "Trim whitespace on each line", group: "Whitespace" },
  { id: "collapseSpaces", label: "Remove extra spaces", group: "Whitespace" },
  { id: "removeEmptyLines", label: "Remove empty lines", group: "Lines" },
  { id: "dedupeLines", label: "Remove duplicate lines", group: "Lines" },
  { id: "dedupeLinesInsensitive", label: "Remove duplicates (ignore case)", group: "Lines" },
  { id: "removeLineNumbers", label: "Remove leading line numbers", group: "Lines" },
  { id: "sortAsc", label: "Sort A → Z", group: "Order" },
  { id: "sortDesc", label: "Sort Z → A", group: "Order" },
  { id: "sortNatural", label: "Sort naturally (2 before 10)", group: "Order" },
  { id: "sortLength", label: "Sort by length", group: "Order" },
  { id: "reverseLines", label: "Reverse line order", group: "Order" },
  { id: "shuffleLines", label: "Shuffle lines", group: "Order" },
  { id: "removeUrls", label: "Remove URLs", group: "Content" },
  { id: "removeEmails", label: "Remove email addresses", group: "Content" },
  { id: "stripHtml", label: "Strip HTML tags", group: "Content" },
  { id: "smartQuotesToStraight", label: "Smart quotes → straight quotes", group: "Content" },
];

const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>"'`)\]]+[^\s<>"'`)\].,;:!?]/gi;
const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const NAT_COLLATOR = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
const ALPHA_COLLATOR = new Intl.Collator(undefined, { sensitivity: "base" });

const perLine = (fn: (lines: string[]) => string[]) => (text: string) => fn(text.split(/\r?\n/)).join("\n");

function dedupeBy(lines: string[], keyFn: (s: string) => string): string[] {
  const seen = new Set<string>();
  return lines.filter((line) => {
    const k = keyFn(line);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

const TRANSFORMS: Record<CleanOpId, (text: string) => string> = {
  trimLines: perLine((lines) => lines.map((l) => l.trim())),
  collapseSpaces: (text) =>
    text
      .replace(/[^\S\r\n]+/g, " ")
      .replace(/ +$/gm, "")
      .replace(/^ +/gm, (s) => (s.length > 1 ? "" : s)),
  removeEmptyLines: perLine((lines) => lines.filter((l) => l.trim() !== "")),
  dedupeLines: perLine((lines) => dedupeBy(lines, (l) => l)),
  dedupeLinesInsensitive: perLine((lines) => dedupeBy(lines, (l) => l.toLowerCase().trim())),
  removeLineNumbers: perLine((lines) => lines.map((l) => l.replace(/^\s*\d+[.):\]]?\s+/, ""))),
  sortAsc: perLine((lines) => [...lines].sort(ALPHA_COLLATOR.compare)),
  sortDesc: perLine((lines) => [...lines].sort((a, b) => ALPHA_COLLATOR.compare(b, a))),
  sortNatural: perLine((lines) => [...lines].sort(NAT_COLLATOR.compare)),
  sortLength: perLine((lines) => [...lines].sort((a, b) => a.length - b.length || ALPHA_COLLATOR.compare(a, b))),
  reverseLines: perLine((lines) => [...lines].reverse()),
  shuffleLines: perLine((lines) => {
    const copy = [...lines];
    const rand = new Uint32Array(copy.length);
    crypto.getRandomValues(rand);
    for (let i = copy.length - 1; i > 0; i--) {
      const j = rand[i] % (i + 1);
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }),
  removeUrls: (text) => text.replace(URL_RE, ""),
  removeEmails: (text) => text.replace(EMAIL_RE, ""),
  stripHtml: (text) =>
    text
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'"),
  smartQuotesToStraight: (text) =>
    text
      .replace(/[\u2018\u2019\u201A\u2032]/g, "'")
      .replace(/[\u201C\u201D\u201E\u2033]/g, '"')
      .replace(/\u2026/g, "...")
      .replace(/[\u2013\u2014]/g, "-"),
};

const EXTRACTORS: { id: ExtractKind; label: string; re: RegExp }[] = [
  { id: "urls", label: "URLs", re: URL_RE },
  { id: "emails", label: "Emails", re: EMAIL_RE },
  { id: "hashtags", label: "Hashtags", re: /(?<![\w#])#[\p{L}\p{N}_]+/gu },
  { id: "mentions", label: "Mentions", re: /(?<![\w@])@[A-Za-z0-9_](?:[A-Za-z0-9_.]*[A-Za-z0-9_])?(?![\w@.]*\.[A-Za-z]{2,})/g },
  { id: "numbers", label: "Numbers", re: /-?\b\d{1,3}(?:[,\s]\d{3})*(?:\.\d+)?\b|-?\b\d+(?:\.\d+)?\b/g },
  { id: "phones", label: "Phone numbers", re: /\+?\d[\d\s().-]{7,}\d/g },
];

const GROUPS = ["Whitespace", "Lines", "Order", "Content"];
const ORDER_MUTEX: CleanOpId[] = ["sortAsc", "sortDesc", "sortNatural", "sortLength", "shuffleLines"];

function extractMatches(text: string, kind: ExtractKind, uniqueOnly = true): string[] {
  const re = EXTRACTORS.find((e) => e.id === kind)!.re;
  const raw = [...text.matchAll(new RegExp(re.source, re.flags))].map((m) => m[0].trim());
  const list = uniqueOnly ? [...new Set(raw)] : raw;
  if (kind === "mentions") {
    const emailDomains = new Set(extractMatches(text, "emails", false).map((e) => "@" + e.split("@")[1]));
    return list.filter((m) => !emailDomains.has(m));
  }
  return list;
}

export default function TextCleanerTool({ preset }: { preset?: ToolPreset }) {
  const initialOps = presetString(preset, "ops");
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<"clean" | "extract">(() => presetString(preset, "mode", ["clean", "extract"] as const) ?? "clean");
  const [ops, setOps] = useState<Set<CleanOpId>>(() => new Set((initialOps ? initialOps.split(",") : ["trimLines", "removeEmptyLines", "dedupeLines"]) as CleanOpId[]));
  const [extractKind, setExtractKind] = useState<ExtractKind>(() => presetString(preset, "kind", ["urls", "emails", "hashtags", "mentions", "numbers", "phones"] as const) ?? "urls");
  const [uniqueOnly, setUniqueOnly] = useState(true);
  const [shuffleTick, setShuffleTick] = useState(0);

  useTextHandoff((t) => setInput(t));

  const debounced = useDebounced(input, input.length > 100000 ? 250 : 50);

  const output = useMemo(() => {
    void shuffleTick;
    if (mode === "clean") {
      let res = debounced;
      for (const op of CLEAN_OPS) {
        if (ops.has(op.id)) res = TRANSFORMS[op.id](res);
      }
      return res;
    }
    return extractMatches(debounced, extractKind, uniqueOnly).join("\n");
  }, [debounced, ops, mode, extractKind, uniqueOnly, shuffleTick]);

  const inLines = debounced ? debounced.split("\n").length : 0;
  const outLines = output ? output.split("\n").length : 0;

  useToolStatus(
    mode === "clean"
      ? `${inLines.toLocaleString()} → ${outLines.toLocaleString()} lines`
      : `${outLines.toLocaleString()} ${EXTRACTORS.find((e) => e.id === extractKind)!.label.toLowerCase()} found`,
  );

  const panel = (
    <Fragment>
      <PanelSection>
        <SegmentedControl
          label="Mode"
          value={mode}
          onChange={setMode}
          className="w-full"
          options={[
            { value: "clean", label: "Clean" },
            { value: "extract", label: "Extract" },
          ]}
        />
      </PanelSection>
      {mode === "clean" ? (
        GROUPS.map((group) => (
          <PanelSection title={group} key={group}>
            {CLEAN_OPS.filter((op) => op.group === group).map((op) => (
              <Checkbox
                key={op.id}
                label={op.label}
                checked={ops.has(op.id)}
                onChange={(checked) =>
                  setOps((prev) => {
                    const next = new Set(prev);
                    if (checked && ORDER_MUTEX.includes(op.id)) ORDER_MUTEX.forEach((o) => next.delete(o));
                    if (checked) next.add(op.id);
                    else next.delete(op.id);
                    return next;
                  })
                }
              />
            ))}
            {group === "Order" && ops.has("shuffleLines") && (
              <Button size="xs" icon={Shuffle} onClick={() => setShuffleTick((t) => t + 1)}>
                Shuffle again
              </Button>
            )}
          </PanelSection>
        ))
      ) : (
        <PanelSection title="Extract">
          <RadioGroup
            aria-label="What to extract"
            className="flex flex-col gap-1.5"
            value={extractKind}
            onValueChange={(next) => {
              if (next) setExtractKind(next as ExtractKind);
            }}
          >
            {EXTRACTORS.map((ext) => (
              <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground" key={ext.id}>
                <Radio value={ext.id} />
                <span>{ext.label}</span>
              </label>
            ))}
          </RadioGroup>
          <Switch label="Unique only" checked={uniqueOnly} onChange={setUniqueOnly} />
        </PanelSection>
      )}
    </Fragment>
  );

  return (
    <ToolLayout panel={panel} panelTitle="Operations">
      <ToolActions>
        <Button size="sm" variant="ghost" icon={ArrowUp} disabled={!output} onClick={() => setInput(output)} tooltip="Replace input with the result">
          Apply
        </Button>
        <CopyButton text={output} disabled={!output} />
        <Button variant="primary" icon={Download} disabled={!output} onClick={() => downloadText(output + "\n", mode === "clean" ? "cleaned.txt" : `${extractKind}.txt`)}>
          Export
        </Button>
      </ToolActions>
      <div className="grid h-full min-h-0 gap-3 p-3 max-md:grid-rows-2 md:grid-cols-2">
        <Pane title="Input" meta={`${inLines.toLocaleString()} lines`} onOpenFile={(t) => setInput(t)} onClear={() => setInput("")}>
          <PlainTextArea label="Input text" value={input} onChange={setInput} wrap={false} onDropText={(t) => setInput(t)} placeholder="Paste text, a list, or a log file" />
        </Pane>
        <Pane title={mode === "clean" ? "Result" : "Extracted"} meta={`${outLines.toLocaleString()} lines`}>
          <PlainTextArea label="Result" value={output} readOnly wrap={false} />
        </Pane>
      </div>
    </ToolLayout>
  );
}
