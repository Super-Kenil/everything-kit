"use client";

import { Fragment, useMemo, useRef, useState } from "react";
import { CopyButton, Tooltip } from "@/components/tool/kit/buttons";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { useTextHandoff } from "@/components/tool/kit/files";
import { useAsync, useDebounced } from "@/components/tool/kit/hooks";
import { Input } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { PanelSection } from "@/components/tool/kit/panel";
import { Switch } from "@/components/tool/kit/switch";
import { Pane, PlainTextArea } from "@/components/tool/kit/transform";
import { cn } from "@/lib/utils";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import { Toggle, ToggleGroup } from "@/components/ui/toggle";
import { presetFlag, type ToolPreset } from "@/lib/design/helpers";
import {
  REGEX_CHEATSHEET,
  REGEX_FLAGS,
  captureGroupNames,
  type RegexMatchItem,
  type RegexRunResult,
} from "@/lib/dev/regex";
import { createWorkerClient } from "@/lib/workers/client";

let regexWorker: ReturnType<typeof createWorkerClient> | null = null;
function getRegexWorker() {
  regexWorker ??= createWorkerClient(
    () => new Worker(new URL("../lib/dev/regex.worker.web.ts", import.meta.url), { type: "module", name: "regex" }),
  );
  return regexWorker;
}

const SAMPLE_TEXT = `Contact: ada@example.com, grace.hopper@navy.mil
Orders: #1042 on 2026-03-14, #1043 on 2026-04-02
Visit https://example.org/docs?id=7 for details.`;

const MATCH_BG = ["bg-[#B8A7FF]/70", "bg-[#FFD84D]/80"];
const TEXT_CLS = "font-mono text-[12.5px] leading-[22px] whitespace-pre-wrap break-words";

function HighlightedText({ text, matches }: { text: string; matches: RegexMatchItem[] }) {
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  matches.forEach((m, idx) => {
    if (m.index > cursor) parts.push(text.slice(cursor, m.index));
    if (m.end > m.index) {
      parts.push(
        <mark key={idx} className={cn("rounded-[2px] text-transparent", MATCH_BG[idx % 2])}>
          {text.slice(m.index, m.end)}
        </mark>,
      );
    }
    cursor = Math.max(cursor, m.end);
  });
  parts.push(text.slice(cursor));
  return <Fragment>{parts}</Fragment>;
}

export const REGEX_LIBRARY = [
  { name: "Email address", pattern: "[\\w.+-]+@[\\w-]+\\.[\\w.-]+", flags: "g", sample: "Write to ada@example.com or grace.hopper+news@navy.mil" },
  { name: "URL", pattern: "https?:\\/\\/[^\\s/$.?#].[^\\s]*", flags: "gi", sample: "Docs at https://example.com/docs?page=2 and http://localhost:3000" },
  {
    name: "Phone (international)",
    pattern: "\\+?\\d{1,3}[\\s.-]?\\(?\\d{2,4}\\)?[\\s.-]?\\d{3,4}[\\s.-]?\\d{3,4}",
    flags: "g",
    sample: "Call +1 (415) 555-0132 or +44 20 7946 0958",
  },
  { name: "ISO date (YYYY-MM-DD)", pattern: "\\b(\\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01])\\b", flags: "g", sample: "Released 2024-03-09, patched 2024-12-31" },
  { name: "Time (24h HH:MM)", pattern: "\\b([01]\\d|2[0-3]):([0-5]\\d)\\b", flags: "g", sample: "Standup at 09:30, deploy at 17:45" },
  {
    name: "IPv4 address",
    pattern: "\\b(?:(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)\\.){3}(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)\\b",
    flags: "g",
    sample: "Hosts 192.168.1.10 and 10.0.0.255, not 999.1.1.1",
  },
  { name: "Hex color", pattern: "#(?:[0-9a-fA-F]{3}){1,2}\\b", flags: "g", sample: "Brand #4D6FFF, ink #111, error #FF6B5E" },
  { name: "UUID", pattern: "\\b[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\\b", flags: "gi", sample: "id: 3f2b8c1e-7d4a-4f6b-9c2e-1a5b7d9e0f12" },
  { name: "Slug", pattern: "^[a-z0-9]+(?:-[a-z0-9]+)*$", flags: "gm", sample: "my-first-post\nNot A Slug\nlocal-first-2025" },
  { name: "Strong password", pattern: "^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^\\w\\s]).{12,}$", flags: "gm", sample: "weakpass\nC0rrect-Horse-Battery!" },
  { name: "Hashtag", pattern: "(?<![\\w#])#[\\p{L}\\p{N}_]+", flags: "gu", sample: "Shipping #localfirst and #WebAssembly today" },
  { name: "Duplicate words", pattern: "\\b(\\w+)\\s+\\1\\b", flags: "gi", sample: "This is is a test of the the editor" },
  { name: "Trailing whitespace", pattern: "[ \\t]+$", flags: "gm", sample: "line one   \nline two\t\nclean line" },
  { name: "HTML tag", pattern: "<\\/?([a-z][a-z0-9]*)\\b[^>]*>", flags: "gi", sample: '<p class="note">Hello <b>world</b></p>' },
  { name: "Semantic version", pattern: "\\bv?(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)(?:-([\\w.-]+))?\\b", flags: "g", sample: "Upgrade from v1.4.2 to 2.0.0-beta.3" },
  { name: "Credit card (digits)", pattern: "\\b(?:\\d[ -]?){13,16}\\b", flags: "g", sample: "Card 4242 4242 4242 4242 expires 12/29" },
];

export default function RegexTesterTool({
  initial,
  preset,
}: {
  initial?: { files?: File[]; text?: string };
  preset?: ToolPreset;
}) {
  const showLibrary = presetFlag(preset, "library");
  const [pattern, setPattern] = useState("([\\w.]+)@([\\w.]+\\.\\w+)");
  const [flags, setFlags] = useState("g");
  const [input, setInput] = useState(SAMPLE_TEXT);
  const [replaceMode, setReplaceMode] = useState(false);
  const [replacement, setReplacement] = useState("<$1 at $2>");
  const backdropRef = useRef<HTMLDivElement | null>(null);

  useTextHandoff(initial, (text) => setInput(text));

  const debPattern = useDebounced(pattern, 120);
  const debInput = useDebounced(input, 120);
  const debReplace = useDebounced(replacement, 120);

  const task = useAsync<RegexRunResult>(
    debPattern
      ? (signal) =>
          getRegexWorker().call<RegexRunResult>(
            "run",
            { pattern: debPattern, flags, input: debInput, replacement: replaceMode ? debReplace : false },
            { signal, hardCancel: true, timeoutMs: 1500 },
          )
      : null,
    [debPattern, flags, debInput, replaceMode, debReplace],
  );

  const runData = task.status === "done" ? task.value : task.status === "loading" ? task.prev : undefined;
  const errObj = task.status === "error" ? (task.error as { code?: string; message?: string }) : null;
  const errorMessage = errObj
    ? errObj.code === "timeout"
      ? "The pattern took too long to run and was stopped. It may cause catastrophic backtracking, try making quantifiers more specific."
      : errObj.message ?? "Invalid regular expression."
    : null;

  const matches = useMemo(() => (errorMessage ? [] : (runData?.matches ?? [])), [runData, errorMessage]);
  const groupNames = useMemo(() => captureGroupNames(debPattern), [debPattern]);

  useToolStatus(
    errorMessage
      ? { text: errorMessage.split(".")[0], tone: "error" }
      : runData
        ? `${matches.length}${runData.truncated ? "+" : ""} match${matches.length === 1 ? "" : "es"} · ${runData.elapsedMs.toFixed(1)} ms`
        : "Enter a pattern",
  );

  const panel = (
    <>
      <PanelSection title={`Matches (${matches.length}${runData?.truncated ? "+" : ""})`}>
        {matches.length === 0 && (
          <p className="text-xs text-muted">{errorMessage ? "Fix the pattern to see matches." : "No matches."}</p>
        )}
        <ol className="flex flex-col gap-1.5">
          {matches.slice(0, 200).map((m, idx) => (
            <li key={idx} className="rounded-md border border-subtle bg-elevated p-2 font-mono text-2xs">
              <div className="mb-1 flex items-center justify-between text-muted">
                <span>Match {idx + 1}</span>
                <span>
                  {m.index}–{m.end}
                </span>
              </div>
              <div className="break-all text-primary">{m.text || <span className="text-muted">(empty)</span>}</div>
              {m.groups.length > 0 && (
                <dl className="mt-1.5 flex flex-col gap-0.5 border-t border-subtle pt-1.5">
                  {m.groups.map((grp, gIdx) => {
                    const name = groupNames[gIdx];
                    return (
                      <div key={gIdx} className="flex gap-2">
                        <dt className="shrink-0 text-muted">{name ? `<${name}>` : `$${gIdx + 1}`}</dt>
                        <dd className="break-all text-[var(--syn-string)]">
                          {grp ?? <span className="text-disabled">undefined</span>}
                        </dd>
                      </div>
                    );
                  })}
                </dl>
              )}
            </li>
          ))}
        </ol>
        {matches.length > 200 && <p className="text-xs text-muted">Showing the first 200 matches.</p>}
      </PanelSection>

      <PanelSection title="Pattern library" collapsible defaultOpen={showLibrary}>
        <ul className="flex flex-col gap-1">
          {REGEX_LIBRARY.map((item) => (
            <li key={item.name}>
              <ShadcnButton
                type="button"
                variant="ghost"
                className="h-auto w-full flex-col items-start gap-0.5 rounded-md px-2 py-1.5 text-left font-normal"
                onClick={() => {
                  setPattern(item.pattern);
                  setFlags(item.flags);
                  setInput(item.sample);
                  setReplaceMode(false);
                }}
              >
                <span className="block w-full text-xs font-bold">{item.name}</span>
                <code className="block w-full truncate font-mono text-2xs text-secondary">
                  /{item.pattern}/{item.flags}
                </code>
              </ShadcnButton>
            </li>
          ))}
        </ul>
      </PanelSection>

      <PanelSection title="Cheatsheet" collapsible defaultOpen={false}>
        <dl className="flex flex-col gap-1">
          {REGEX_CHEATSHEET.map(([sym, desc]) => (
            <div key={sym} className="flex gap-3 text-2xs">
              <dt className="w-24 shrink-0 font-mono text-primary">{sym}</dt>
              <dd className="text-muted">{desc}</dd>
            </div>
          ))}
        </dl>
      </PanelSection>
    </>
  );

  return (
    <ToolLayout panel={panel} panelTitle="Matches" panelWidth={300}>
      <div className="flex h-full min-h-0 flex-col gap-3 p-3">
        <div className="flex flex-col gap-1.5">
          <div
            className={cn(
              "flex items-center rounded-md border bg-inset font-mono text-sm",
              errorMessage ? "border-destructive/50" : "border-input focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50",
            )}
          >
            <span className="pl-3 text-muted select-none">/</span>
            <ShadcnInput
              aria-label="Regular expression"
              value={pattern}
              onValueChange={setPattern}
              spellCheck={false}
              className="h-9 min-w-0 flex-1 border-0 bg-transparent px-1 text-primary shadow-none focus-visible:ring-0 dark:bg-transparent"
              placeholder="pattern"
            />
            <span className="text-muted select-none">/</span>
            <ToggleGroup
              multiple
              aria-label="Flags"
              className="gap-0.5 px-2"
              value={flags.split("")}
              onValueChange={(next) => setFlags(next.join(""))}
            >
              {REGEX_FLAGS.map((f) => (
                <Tooltip key={f.flag} label={`${f.name}: ${f.description}`}>
                  <Toggle
                    value={f.flag}
                    aria-label={`${f.name} flag`}
                    size="xs"
                    className="h-6 min-w-5 rounded-sm px-1 text-xs data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
                  >
                    {f.flag}
                  </Toggle>
                </Tooltip>
              ))}
            </ToggleGroup>
            <CopyButton text={`/${pattern}/${flags}`} iconOnly label="Copy regex literal" size="xs" />
          </div>
          {errorMessage && (
            <p role="alert" className="text-xs text-danger">
              {errorMessage}
            </p>
          )}
          <div className="flex items-center gap-3">
            <Switch label="Replace" checked={replaceMode} onChange={setReplaceMode} />
            {replaceMode && (
              <Input
                aria-label="Replacement"
                value={replacement}
                onChange={(e) => setReplacement(e.target.value)}
                className="flex-1 font-mono"
                placeholder="Replacement, e.g. $1 or $<name>"
              />
            )}
          </div>
        </div>

        <div className={cn("grid min-h-0 flex-1 gap-3", replaceMode && "md:grid-cols-2 max-md:grid-rows-2")}>
          <Pane title="Test string" meta={`${input.length.toLocaleString()} chars`} onOpenFile={(t) => setInput(t)} onClear={() => setInput("")}>
            <div className="relative min-h-0 flex-1 overflow-hidden bg-inset">
              <div
                ref={backdropRef}
                aria-hidden
                className={cn(TEXT_CLS, "pointer-events-none absolute inset-0 overflow-hidden px-3 py-2.5 text-transparent")}
              >
                <HighlightedText text={input} matches={matches} />
                {"\n"}
              </div>
              <ShadcnTextarea
                aria-label="Test string"
                value={input}
                onValueChange={setInput}
                onScroll={(e) => {
                  if (backdropRef.current) backdropRef.current.scrollTop = e.currentTarget.scrollTop;
                }}
                spellCheck={false}
                className={cn(TEXT_CLS, "absolute inset-0 size-full min-h-0 resize-none rounded-none border-0 bg-transparent px-3 py-2.5 text-primary shadow-none focus-visible:ring-0 dark:bg-transparent")}
              />
            </div>
          </Pane>
          {replaceMode && (
            <Pane
              title="Result"
              actions={<CopyButton text={runData?.replaced ?? ""} iconOnly size="xs" label="Copy result" />}
            >
              <PlainTextArea label="Replacement result" value={runData?.replaced ?? ""} readOnly />
            </Pane>
          )}
        </div>
      </div>
    </ToolLayout>
  );
}
