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
import { presetString, type ToolPreset } from "@/lib/design/helpers";
import { downloadText } from "@/lib/files/helpers";
import { randomString } from "@/lib/utilities/generators";

const NANO_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-";

function bytesToUuid(bytes: Uint8Array): string {
  let hex = "";
  for (const b of bytes) hex += b.toString(16).padStart(2, "0");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function makeUuidV4(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  return bytesToUuid(b);
}

function makeUuidV7(ms = Date.now()): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  let ts = BigInt(ms);
  for (let i = 5; i >= 0; i--) {
    b[i] = Number(ts & 0xffn);
    ts >>= 8n;
  }
  b[6] = (b[6] & 0x0f) | 0x70;
  b[8] = (b[8] & 0x3f) | 0x80;
  return bytesToUuid(b);
}

function inspectUuid(raw: string) {
  const normalized = raw.trim().toLowerCase().replace(/^urn:uuid:/, "").replace(/[{}]/g, "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(normalized)) {
    return { valid: false as const, version: null, variant: null, timestamp: null };
  }
  if (normalized === "00000000-0000-0000-0000-000000000000") {
    return { valid: true as const, version: 0, variant: "nil", timestamp: null };
  }
  const version = parseInt(normalized[14], 16);
  const variantNibble = parseInt(normalized[19], 16);
  let timestamp: Date | null = null;
  const hex = normalized.replace(/-/g, "");
  if (version === 7) {
    timestamp = new Date(parseInt(hex.slice(0, 12), 16));
  } else if (version === 1) {
    const ticks = BigInt("0x" + hex.slice(13, 16) + hex.slice(8, 12) + hex.slice(0, 8));
    timestamp = new Date(Number((ticks - 0x1b21dd213814000n) / 10000n));
  }
  const variant =
    variantNibble >= 8 && variantNibble <= 11
      ? "RFC 9562"
      : variantNibble < 8
        ? "NCS (legacy)"
        : variantNibble <= 13
          ? "Microsoft"
          : "Reserved";
  return { valid: true as const, version, variant, timestamp };
}

export default function UuidGeneratorTool({ preset }: { preset?: ToolPreset }) {
  const [kind, setKind] = useState<"4" | "7" | "nano">(() => {
    const k = presetString(preset, "kind");
    return k === "nanoid" ? "nano" : k === "7" ? "7" : "4";
  });
  const [nanoLen, setNanoLen] = useState(21);
  const [count, setCount] = useState(10);
  const [uppercase, setUppercase] = useState(false);
  const [hyphens, setHyphens] = useState(true);
  const [braces, setBraces] = useState(false);
  const [ids, setIds] = useState<string[]>([]);
  const [inspectInput, setInspectInput] = useState("");

  const generate = useCallback(() => {
    const n = Math.min(10_000, Math.max(1, Math.floor(count) || 1));
    const list: string[] = [];
    for (let i = 0; i < n; i++) {
      list.push(
        kind === "nano" ? randomString(nanoLen, NANO_ALPHABET) : kind === "4" ? makeUuidV4() : makeUuidV7(),
      );
    }
    setIds(list);
  }, [count, kind, nanoLen]);

  useEffect(generate, [generate]);
  useHotkey("mod+enter", generate);

  const output = useMemo(() => {
    if (kind === "nano") return ids.join("\n");
    return ids
      .map((val) => {
        let s = hyphens ? val : val.replace(/-/g, "");
        if (uppercase) s = s.toUpperCase();
        if (braces) s = `{${s}}`;
        return s;
      })
      .join("\n");
  }, [ids, uppercase, hyphens, braces, kind]);

  const parsed = inspectInput.trim() ? inspectUuid(inspectInput) : null;

  useToolStatus(
    `${ids.length.toLocaleString()} ${kind === "nano" ? "Nano IDs" : `UUID v${kind}`} generated with the browser's cryptographic RNG`,
  );

  return (
    <ToolPage>
      <ToolActions>
        <CopyButton text={output} label="Copy all" />
        <Button
          variant="primary"
          icon={Download}
          onClick={() => downloadText(`${output}\n`, kind === "nano" ? "nanoids.txt" : `uuids-v${kind}.txt`)}
        >
          Export
        </Button>
      </ToolActions>

      <div className="flex flex-wrap items-end gap-4">
        <Field label="Version">
          <SegmentedControl
            label="UUID version"
            value={kind}
            onChange={setKind}
            options={[
              { value: "4", label: "v4 · random" },
              { value: "7", label: "v7 · time-ordered" },
              { value: "nano", label: "Nano ID" },
            ]}
          />
        </Field>
        {kind === "nano" && (
          <Field label="Length">
            {(id) => <NumberInput id={id} value={nanoLen} min={4} max={64} onChange={setNanoLen} className="w-20" />}
          </Field>
        )}
        <Field label="How many">
          {(id) => <NumberInput id={id} value={count} min={1} max={10_000} onChange={setCount} className="w-24" />}
        </Field>
        {kind !== "nano" && (
          <>
            <Switch label="Uppercase" checked={uppercase} onChange={setUppercase} />
            <Switch label="Hyphens" checked={hyphens} onChange={setHyphens} />
            <Switch label="Braces" checked={braces} onChange={setBraces} />
          </>
        )}
        <Button icon={RefreshCw} onClick={generate} shortcut="mod+enter" className="ml-auto">
          Regenerate
        </Button>
      </div>

      <Pane
        title={kind === "nano" ? "Nano IDs" : "UUIDs"}
        meta={`${ids.length.toLocaleString()} × ${kind === "nano" ? `${nanoLen} chars` : `v${kind}`}`}
      >
        <PlainTextArea
          label={kind === "nano" ? "Generated Nano IDs" : "Generated UUIDs"}
          value={output}
          readOnly
          className="min-h-[320px]"
        />
      </Pane>

      <section className="card-flat p-3">
        <h2 className="mb-2 text-2xs font-medium tracking-wider text-muted uppercase">Inspect a UUID</h2>
        <Input
          aria-label="UUID to inspect"
          placeholder="Paste a UUID"
          value={inspectInput}
          onChange={(e) => setInspectInput(e.target.value)}
          className="font-mono"
        />
        {parsed && (
          <dl className="mt-2">
            <KeyValue k="Valid" v={parsed.valid ? "Yes" : "No: expected 8-4-4-4-12 hex digits"} />
            {parsed.valid && (
              <>
                <KeyValue k="Version" v={parsed.version === 0 ? "Nil UUID" : `v${parsed.version}`} />
                <KeyValue k="Variant" v={parsed.variant} />
                {parsed.timestamp && (
                  <KeyValue
                    k="Timestamp"
                    v={`${parsed.timestamp.toISOString()} (${parsed.timestamp.toLocaleString()})`}
                  />
                )}
              </>
            )}
          </dl>
        )}
      </section>
    </ToolPage>
  );
}
