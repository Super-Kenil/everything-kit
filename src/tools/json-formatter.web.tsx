"use client";

import { useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronRight, FileUp, Minimize2, Sparkles, WandSparkles } from "lucide-react";
import { CopyButton, DownloadButton, Section, Seg, Toggle, Toolbar, Workspace } from "@/components/tool/kit";
import { Button as ShadcnButton } from "@/components/ui/button";
import { FileInput, FileInputTrigger } from "@/components/ui/file-input";
import { Textarea } from "@/components/ui/textarea";
import { useIncomingFiles } from "@/lib/use-files";
import { baseName, download } from "@/lib/files";
import { formatBytes } from "@/lib/store";

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };

const SAMPLE = `{"name":"Everything Kit","local":true,"version":1.4,"tools":["json","pdf","images"],"tags":null}`;

const sortKeys = (v: Json): Json => {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === "object") return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys((v as Record<string, Json>)[k])]));
  return v;
};

const locate = (text: string, msg: string) => {
  const m = msg.match(/position (\d+)/);
  const lc = msg.match(/line (\d+) column (\d+)/);
  if (lc) return { line: +lc[1], col: +lc[2] };
  if (!m) return null;
  const pos = +m[1];
  const before = text.slice(0, pos).split("\n");
  return { line: before.length, col: before[before.length - 1].length + 1 };
};

const stats = (v: Json) => {
  let keys = 0;
  let depth = 0;
  const walk = (x: Json, d: number) => {
    depth = Math.max(depth, d);
    if (Array.isArray(x)) x.forEach((y) => walk(y, d + 1));
    else if (x && typeof x === "object") Object.entries(x).forEach(([, y]) => (keys++, walk(y, d + 1)));
  };
  walk(v, 0);
  return { keys, depth };
};

function Node({ k, v, depth }: { k?: string; v: Json; depth: number }) {
  const [open, setOpen] = useState(depth < 2);
  const isObj = v !== null && typeof v === "object";
  const key = k !== undefined && <span className="text-[var(--syn-key)]">{JSON.stringify(k)}</span>;
  if (!isObj) {
    const color = typeof v === "string" ? "var(--syn-string)" : typeof v === "number" ? "var(--syn-number)" : "var(--syn-keyword)";
    return (
      <div className="pl-5">
        {key}
        {key && ": "}
        <span style={{ color }}>{JSON.stringify(v)}</span>
      </div>
    );
  }
  const entries = Array.isArray(v) ? v.map((x, i) => [String(i), x] as const) : Object.entries(v);
  return (
    <div className={depth ? "pl-5" : ""}>
      <ShadcnButton
        type="button"
        variant="ghost"
        size="xs"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="-ml-5 h-auto justify-start p-0 font-mono text-[13px] font-normal hover:bg-transparent hover:underline"
      >
        {open ? <ChevronDown className="size-4" aria-hidden="true" /> : <ChevronRight className="size-4" aria-hidden="true" />}
        <span className="ml-1">
          {key}
          {key && ": "}
          <span className="text-muted">
            {Array.isArray(v) ? `[${entries.length}]` : `{${entries.length}}`}
          </span>
        </span>
      </ShadcnButton>
      {open && entries.map(([kk, vv]) => <Node key={kk} k={Array.isArray(v) ? undefined : kk} v={vv} depth={depth + 1} />)}
    </div>
  );
}

export default function JsonFormatter() {
  const [text, setText] = useState("");
  const [name, setName] = useState("data.json");
  const [tab, setTab] = useState<"raw" | "tree">("raw");
  const [indent, setIndent] = useState<"2" | "4" | "tab">("2");
  const [sort, setSort] = useState(false);
  const [lines, setLines] = useState(false);
  const gutter = useRef<HTMLDivElement>(null);

  useIncomingFiles(async (files) => {
    const f = files[0];
    setName(f.name);
    setText(await f.text());
  });

  const parsed = useMemo(() => {
    if (!text.trim()) return { ok: false as const, empty: true as const };
    try {
      if (lines) {
        const vals = text.split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l) as Json);
        return { ok: true as const, value: vals as Json };
      }
      return { ok: true as const, value: JSON.parse(text) as Json };
    } catch (e) {
      const msg = (e as Error).message;
      return { ok: false as const, error: msg, at: locate(text, msg) };
    }
  }, [text, lines]);

  const ind = indent === "tab" ? "\t" : Number(indent);
  const format = (min: boolean) => {
    if (!parsed.ok) return;
    const v = sort ? sortKeys(parsed.value) : parsed.value;
    if (lines && Array.isArray(v)) setText(v.map((x) => JSON.stringify(x, null, min ? undefined : ind)).join("\n"));
    else setText(JSON.stringify(v, null, min ? undefined : ind));
  };

  const lineCount = text.split("\n").length;
  const info = parsed.ok ? stats(parsed.value) : null;
  const errLine = !parsed.ok && "at" in parsed ? parsed.at?.line : undefined;

  return (
    <Workspace
      tone={parsed.ok ? "ok" : "empty" in parsed ? "ok" : "error"}
      status={parsed.ok ? `Valid JSON · ${formatBytes(new Blob([text]).size)} · ${lineCount} lines` : "empty" in parsed ? "Paste, type or open JSON" : `Invalid JSON${parsed.at ? ` at line ${parsed.at.line}, column ${parsed.at.col}` : ""}`}
      side={
        <>
          <Section title="Document">
            {parsed.ok && info ? (
              <dl className="grid grid-cols-2 gap-2 text-[12.5px]">
                <dt className="text-muted">Type</dt>
                <dd className="font-bold">{Array.isArray(parsed.value) ? "Array" : parsed.value === null ? "null" : typeof parsed.value}</dd>
                <dt className="text-muted">Keys</dt>
                <dd className="font-bold">{info.keys}</dd>
                <dt className="text-muted">Depth</dt>
                <dd className="font-bold">{info.depth}</dd>
                <dt className="text-muted">Size</dt>
                <dd className="font-bold">{formatBytes(new Blob([text]).size)}</dd>
              </dl>
            ) : "error" in parsed ? (
              <p className="rounded-md border border-destructive/40 bg-[var(--danger-soft)] p-2.5 font-mono text-[12px] text-danger">{parsed.error}</p>
            ) : (
              <p className="text-[13px] text-muted">No document yet.</p>
            )}
          </Section>
          <Section title="Formatting">
            <div className="text-[12.5px] font-bold">Indentation</div>
            <Seg value={indent} onChange={setIndent} options={[["2", "2 spaces"], ["4", "4 spaces"], ["tab", "Tab"]] as const} />
            <Toggle label="Sort keys alphabetically" checked={sort} onChange={setSort} />
            <Toggle label="JSON Lines (one value per line)" checked={lines} onChange={setLines} />
            <div className="grid grid-cols-2 gap-2">
              <ShadcnButton size="sm" disabled={!parsed.ok} onClick={() => format(false)}>
                <WandSparkles className="size-4" aria-hidden="true" /> Beautify
              </ShadcnButton>
              <ShadcnButton variant="outline" size="sm" disabled={!parsed.ok} onClick={() => format(true)}>
                <Minimize2 className="size-4" aria-hidden="true" /> Minify
              </ShadcnButton>
            </div>
          </Section>
          <Section title="Export">
            <div className="flex flex-wrap gap-2">
              <CopyButton text={text} disabled={!text} />
              <DownloadButton primary={false} disabled={!text} onClick={() => download(new Blob([text], { type: "application/json" }), `${baseName(name)}.json`)} />
            </div>
          </Section>
        </>
      }
    >
      <Toolbar>
        <Seg full={false} value={tab} onChange={setTab} options={[["raw", "Raw"], ["tree", "Tree"]] as const} />
        <FileInput
          accept=".json,.jsonl,application/json,text/plain"
          value={[]}
          onValueChange={async (files) => {
            const f = files[0];
            if (f) {
              setName(f.name);
              setText(await f.text());
            }
          }}
        >
          <FileInputTrigger render={<ShadcnButton variant="outline" size="sm" className="ml-auto" />}>
            <FileUp className="size-3.5" aria-hidden="true" /> Open
          </FileInputTrigger>
        </FileInput>
        <ShadcnButton variant="outline" size="sm" onClick={() => setText(JSON.stringify(JSON.parse(SAMPLE), null, 2))}>
          <Sparkles className="size-3.5" aria-hidden="true" /> Sample
        </ShadcnButton>
      </Toolbar>
      {tab === "raw" ? (
        <div className="flex h-[calc(100dvh-56px-34px-50px)] min-h-[380px]">
          <div ref={gutter} aria-hidden="true" className="w-12 shrink-0 overflow-hidden border-r-2 border-line-soft bg-paper-2 py-4 pr-2 text-right font-mono text-[13px] leading-[1.625] text-ink-4 select-none">
            {Array.from({ length: lineCount }, (_, i) => (
              <div key={i} className={errLine === i + 1 ? "bg-[var(--danger-soft)] font-bold text-danger" : ""}>
                {i + 1}
              </div>
            ))}
          </div>
          <Textarea
            aria-label="JSON input"
            value={text}
            onValueChange={setText}
            onScroll={(e) => gutter.current && (gutter.current.scrollTop = e.currentTarget.scrollTop)}
            placeholder="Paste JSON here, drop a .json file, or press Ctrl+O"
            spellCheck={false}
            wrap="off"
            className="scroll-thin h-full min-h-0 min-w-0 flex-1 resize-none rounded-none border-0 bg-field p-4 font-mono text-[13px] leading-[1.625] shadow-none placeholder:text-ink-4 focus-visible:ring-0"
          />
        </div>
      ) : (
        <div className="scroll-thin h-[calc(100dvh-56px-34px-50px)] min-h-[380px] overflow-auto bg-field p-4 pl-8 font-mono text-[13px] leading-relaxed">
          {parsed.ok ? <Node v={parsed.value} depth={0} /> : <p className="font-sans text-muted">Enter valid JSON to explore it as a tree.</p>}
        </div>
      )}
    </Workspace>
  );
}
