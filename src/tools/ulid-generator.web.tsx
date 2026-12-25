"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { KeyValue } from "@/components/tool/kit/display";
import { useHotkey } from "@/components/tool/kit/hooks";
import { Field, Input } from "@/components/tool/kit/inputs";
import { NumberInput } from "@/components/tool/kit/number-input";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Switch } from "@/components/tool/kit/switch";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { Pane, PlainTextArea } from "@/components/tool/kit/transform";
import { downloadText } from "@/lib/files/helpers";

const ENCODING = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const ENCODING_MAP = Object.fromEntries([...ENCODING].map((ch, i) => [ch, i]));
const TIME_LEN = 10;
const RANDOM_LEN = 16;

function encodeTime(now: number, len = TIME_LEN): string {
  let t = Math.max(0, Math.floor(now));
  let str = "";
  for (let i = len; i > 0; i--) {
    const mod = t % 32;
    str = ENCODING[mod] + str;
    t = (t - mod) / 32;
  }
  return str;
}

function encodeRandom(len = RANDOM_LEN): string {
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  let str = "";
  for (let i = 0; i < len; i++) {
    str += ENCODING[bytes[i] & 31];
  }
  return str;
}

function incrementBase32(str: string): string {
  const chars = str.split("");
  for (let i = chars.length - 1; i >= 0; i--) {
    const idx = ENCODING_MAP[chars[i]];
    if (idx < 31) {
      chars[i] = ENCODING[idx + 1];
      return chars.join("");
    }
    chars[i] = ENCODING[0];
  }
  return encodeRandom(str.length);
}

function generateUlids(count: number, monotonic: boolean): string[] {
  const list: string[] = [];
  let lastTime = -1;
  let lastRand = "";
  for (let i = 0; i < count; i++) {
    const now = Date.now();
    if (monotonic && now <= lastTime) {
      lastRand = incrementBase32(lastRand);
      list.push(encodeTime(lastTime) + lastRand);
    } else {
      lastTime = now;
      lastRand = encodeRandom();
      list.push(encodeTime(now) + lastRand);
    }
  }
  return list;
}

function inspectUlid(raw: string) {
  const clean = raw.trim().toUpperCase();
  if (clean.length !== 26 || ![...clean].every((c) => c in ENCODING_MAP)) {
    return { valid: false as const };
  }
  if (ENCODING_MAP[clean[0]] > 7) {
    return { valid: false as const };
  }
  let ms = 0;
  for (let i = 0; i < TIME_LEN; i++) {
    ms = ms * 32 + ENCODING_MAP[clean[i]];
  }
  return {
    valid: true as const,
    ulid: clean,
    timestamp: new Date(ms),
    unixMs: ms,
    randomness: clean.slice(TIME_LEN),
  };
}

export default function UlidGeneratorTool() {
  const [count, setCount] = useState(5);
  const [format, setFormat] = useState<"raw" | "json">("raw");
  const [monotonic, setMonotonic] = useState(true);
  const [lowercase, setLowercase] = useState(false);
  const [ulids, setUlids] = useState<string[]>([]);
  const [inspectInput, setInspectInput] = useState("");

  const generate = useCallback(() => {
    const n = Math.min(1000, Math.max(1, Math.floor(count) || 1));
    setUlids(generateUlids(n, monotonic));
  }, [count, monotonic]);

  useEffect(generate, [generate]);
  useHotkey("mod+enter", generate);

  const output = useMemo(() => {
    const formatted = lowercase ? ulids.map((u) => u.toLowerCase()) : ulids;
    return format === "json" ? JSON.stringify(formatted, null, 2) : formatted.join("\n");
  }, [ulids, format, lowercase]);

  const parsed = inspectInput.trim() ? inspectUlid(inspectInput) : null;

  useToolStatus(`${ulids.length} ULID${ulids.length === 1 ? "" : "s"} generated on-device with Web Crypto`);

  return (
    <ToolPage>
      <ToolActions>
        <CopyButton text={output} label="Copy all" />
        <Button
          variant="primary"
          icon={Download}
          onClick={() => downloadText(`${output}\n`, format === "json" ? "ulids.json" : "ulids.txt")}
        >
          Export
        </Button>
      </ToolActions>

      <div className="flex flex-wrap items-end gap-4">
        <Field label="Quantity">
          {(id) => <NumberInput id={id} value={count} min={1} max={1000} onChange={setCount} className="w-24" />}
        </Field>
        <Field label="Format">
          <SegmentedControl
            label="Output format"
            value={format}
            onChange={setFormat}
            options={[
              { value: "raw", label: "Raw lines" },
              { value: "json", label: "JSON array" },
            ]}
          />
        </Field>
        <Switch label="Monotonic" checked={monotonic} onChange={setMonotonic} />
        <Switch label="Lowercase" checked={lowercase} onChange={setLowercase} />
        <Button icon={RefreshCw} onClick={generate} shortcut="mod+enter" className="ml-auto">
          Regenerate
        </Button>
      </div>

      <Pane title="Generated ULIDs" meta={`${ulids.length} × 26 chars`}>
        <PlainTextArea
          label="Generated ULIDs"
          value={output}
          readOnly
          className="min-h-[260px]"
        />
      </Pane>

      <section className="card-flat p-4">
        <h2 className="mb-2 text-2xs font-bold tracking-wider text-muted uppercase">Inspect a ULID</h2>
        <Input
          aria-label="ULID to inspect"
          placeholder="Paste a 26-character ULID (e.g. 01ARZ3NDEKTSV4RRFFQ69G5FAV)…"
          value={inspectInput}
          onChange={(e) => setInspectInput(e.target.value)}
          className="font-mono"
        />
        {parsed && (
          <dl className="mt-3">
            <KeyValue k="Valid" v={parsed.valid ? "Yes (Crockford Base32)" : "No: expected 26 Crockford Base32 chars"} />
            {parsed.valid && (
              <>
                <KeyValue k="Canonical" v={parsed.ulid} mono />
                <KeyValue k="Timestamp (ISO)" v={parsed.timestamp.toISOString()} mono />
                <KeyValue k="Timestamp (Local)" v={parsed.timestamp.toLocaleString()} />
                <KeyValue k="Unix ms" v={String(parsed.unixMs)} mono />
                <KeyValue k="Random component" v={parsed.randomness} mono />
              </>
            )}
          </dl>
        )}
      </section>
    </ToolPage>
  );
}
