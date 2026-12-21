"use client";

import * as React from "react";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { CodeEditor } from "@/components/tool/kit/code-editor";
import { ErrorNotice, MiniTable, Notice } from "@/components/tool/kit/display";
import { useTextHandoff } from "@/components/tool/kit/files";
import { Field, Input } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { PanelSection } from "@/components/tool/kit/panel";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { presetString } from "@/lib/design/helpers";
import { createWorkerClient } from "@/lib/workers/client";
import type { RegexRunResult } from "@/lib/dev/regex";

export function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

let regexWorkerInstance: ReturnType<typeof createWorkerClient> | null = null;
function getRegexWorker() {
  if (!regexWorkerInstance) {
    regexWorkerInstance = createWorkerClient(
      () =>
        new Worker(new URL("../lib/dev/regex.worker.web.ts", import.meta.url), {
          type: "module",
        }),
    );
  }
  return regexWorkerInstance;
}

const FLAG_DEFS = [
  { flag: "g", label: "Global (g)" },
  { flag: "i", label: "Ignore case (i)" },
  { flag: "m", label: "Multiline (m)" },
  { flag: "s", label: "DotAll (s)" },
  { flag: "u", label: "Unicode (u)" },
];

export default function RegexToolsTool({
  initial,
  preset,
}: {
  initial?: { files?: File[]; text?: string };
  preset?: Record<string, unknown>;
}) {
  const [pattern, setPattern] = React.useState(
    String.raw`\b(?<user>[a-z0-9._%+-]+)@(?<domain>[a-z0-9.-]+\.[a-z]{2,})\b`,
  );
  const [flags, setFlags] = React.useState("gi");
  const [input, setInput] = React.useState(
    "Reach out to support@example.com or sales-team@everything-kit.dev for updates.\nBackup: admin@localhost.localdomain",
  );
  const [mode, setMode] = React.useState<"match" | "replace">(
    presetString(preset, "mode", ["match", "replace"] as const) ?? "match",
  );
  const [replacement, setReplacement] = React.useState("$<user> at $<domain>");
  const [result, setResult] = React.useState<RegexRunResult | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [escapeText, setEscapeText] = React.useState("");
  const [escapedNotice, setEscapedNotice] = React.useState<string | null>(null);

  useTextHandoff(initial, setInput);

  React.useEffect(() => {
    if (!pattern) {
      setResult(null);
      setError(null);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const res = await getRegexWorker().call<RegexRunResult>(
          "run",
          {
            pattern,
            flags,
            input,
            maxMatches: 100_000,
          },
          { signal: controller.signal, hardCancel: true, timeoutMs: 1500 },
        );
        if (!controller.signal.aborted) {
          setResult(res);
          setError(null);
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        const msg =
          typeof err === "object" && err && "message" in err
            ? String((err as { message?: string }).message)
            : String(err);
        setError(msg);
        setResult(null);
      }
    }, 60);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [pattern, flags, input]);

  useToolStatus(
    error
      ? { text: "Invalid regex", tone: "error" }
      : escapedNotice
        ? escapedNotice
        : result
          ? `${result.matches.length} matches in ${result.elapsedMs.toFixed(1)} ms`
          : "Enter a pattern",
  );

  const replacedOutput = React.useMemo(() => {
    if (mode !== "replace" || !pattern || error) return "";
    try {
      const re = new RegExp(pattern, flags);
      return input.replace(re, replacement);
    } catch {
      return "";
    }
  }, [mode, pattern, flags, input, replacement, error]);

  const toggleFlag = (f: string) => {
    setFlags((prev) => (prev.includes(f) ? prev.replace(f, "") : prev + f));
  };

  const matchRows = React.useMemo(() => {
    const list = result?.matches ?? [];
    return list.slice(0, 200).map((m, idx) => [
      String(idx + 1),
      `${m.index}..${m.end}`,
      m.text,
      m.groups.length ? m.groups.map((g) => g ?? "").join(", ") : "—",
    ]);
  }, [result]);

  return (
    <ToolLayout
      panel={
        <>
          <PanelSection title="Flags">
            <div className="space-y-2">
              {FLAG_DEFS.map((item) => (
                <Checkbox
                  key={item.flag}
                  label={item.label}
                  checked={flags.includes(item.flag)}
                  onChange={() => toggleFlag(item.flag)}
                />
              ))}
            </div>
          </PanelSection>
          <PanelSection title="Escape regex string">
            <Field label="Literal text">
              {(id) => (
                <Input
                  id={id}
                  value={escapeText}
                  placeholder="example.com/v1?a=1"
                  onChange={(e) => {
                    setEscapedNotice(null);
                    setEscapeText(e.target.value);
                  }}
                />
              )}
            </Field>
            {escapeText && (
              <div className="mt-2 flex items-center gap-1.5">
                <Input readOnly aria-label="Escaped pattern" value={escapeRegex(escapeText)} />
                <Button
                  size="sm"
                  onClick={() => {
                    setPattern(escapeRegex(escapeText));
                    setEscapedNotice("Pattern updated with escaped literal");
                  }}
                >
                  Use
                </Button>
              </div>
            )}
          </PanelSection>
        </>
      }
    >
      <ToolActions>
        <SegmentedControl
          label="Regex mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: "match", label: "Match" },
            { value: "replace", label: "Replace" },
          ]}
        />
        <CopyButton
          text={mode === "replace" ? replacedOutput : pattern}
          label={mode === "replace" ? "Copy output" : "Copy pattern"}
        />
      </ToolActions>

      <div className="flex h-full min-h-0 flex-col gap-3 p-3 md:p-4">
        <div className="grid gap-2 md:grid-cols-[1fr_140px]">
          <Field label="Regular expression">
            {(id) => (
              <Input
                id={id}
                value={pattern}
                onChange={(e) => setPattern(e.target.value)}
                placeholder="Enter regex pattern..."
                className="font-mono"
              />
            )}
          </Field>
          <Field label="Flags">
            {(id) => (
              <Input
                id={id}
                value={flags}
                onChange={(e) => setFlags(e.target.value)}
                className="font-mono"
              />
            )}
          </Field>
        </div>

        {mode === "replace" && (
          <Field label="Replacement pattern">
            {(id) => (
              <Input
                id={id}
                value={replacement}
                onChange={(e) => setReplacement(e.target.value)}
                placeholder="Replacement string ($1, $<name>...)"
                className="font-mono"
              />
            )}
          </Field>
        )}

        {error && <ErrorNotice error={{ title: "Invalid regular expression", reason: error }} compact />}
        {result?.truncated && (
          <Notice tone="warning" title="Match limit reached">
            Showing the first 100,000 matches.
          </Notice>
        )}

        <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-2">
          <Field label="Test string">
            <CodeEditor value={input} onChange={setInput} language="plain" />
          </Field>
          {mode === "replace" ? (
            <Field label="Replaced output">
              <CodeEditor value={replacedOutput} readOnly language="plain" />
            </Field>
          ) : (
            <Field label={`Matches (${result?.matches.length ?? 0})`}>
              <div className="h-full overflow-auto">
                <MiniTable
                  caption="Regex matches"
                  columns={["#", "Range", "Match", "Groups"]}
                  rows={matchRows}
                />
              </div>
            </Field>
          )}
        </div>
      </div>
    </ToolLayout>
  );
}
