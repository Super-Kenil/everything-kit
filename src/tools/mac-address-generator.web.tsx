"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { useHotkey } from "@/components/tool/kit/hooks";
import { Field, Input } from "@/components/tool/kit/inputs";
import { NumberInput } from "@/components/tool/kit/number-input";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Switch } from "@/components/tool/kit/switch";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { Pane, PlainTextArea } from "@/components/tool/kit/transform";
import { downloadText } from "@/lib/files/helpers";

function parsePrefixOctets(raw: string): { octets: string[]; valid: boolean } {
  const clean = raw.trim();
  if (!clean) return { octets: [], valid: true };
  if (/[^0-9a-fA-F.:-]/.test(clean)) return { octets: [], valid: false };
  const hexOnly = clean.replace(/[.:-]/g, "");
  if (!/^[0-9a-fA-F]*$/.test(hexOnly) || hexOnly.length > 12 || hexOnly.length % 2 !== 0) {
    return { octets: [], valid: false };
  }
  const octets = hexOnly.match(/.{2}/g) ?? [];
  return { octets, valid: true };
}

function formatMacBytes(bytes: number[], sep: string, upper: boolean): string {
  const hexBytes = bytes.map((b) => {
    const h = b.toString(16).padStart(2, "0");
    return upper ? h.toUpperCase() : h.toLowerCase();
  });
  if (sep === ".") {
    return `${hexBytes[0]}${hexBytes[1]}.${hexBytes[2]}${hexBytes[3]}.${hexBytes[4]}${hexBytes[5]}`;
  }
  return hexBytes.join(sep);
}

export default function MacAddressGeneratorTool() {
  const [count, setCount] = useState(5);
  const [prefix, setPrefix] = useState("64:16:7F");
  const [separator, setSeparator] = useState(":");
  const [uppercase, setUppercase] = useState(true);
  const [unicastLocal, setUnicastLocal] = useState(false);
  const [macs, setMacs] = useState<string[]>([]);

  const parsedPrefix = useMemo(() => parsePrefixOctets(prefix), [prefix]);

  const generate = useCallback(() => {
    if (!parsedPrefix.valid) {
      setMacs([]);
      return;
    }
    const n = Math.min(500, Math.max(1, Math.floor(count) || 1));
    const list: string[] = [];
    for (let i = 0; i < n; i++) {
      const rand = crypto.getRandomValues(new Uint8Array(6));
      const bytes = Array.from({ length: 6 }, (_, idx) =>
        idx < parsedPrefix.octets.length ? parseInt(parsedPrefix.octets[idx], 16) : rand[idx],
      );
      if (unicastLocal && parsedPrefix.octets.length === 0) {
        bytes[0] = (bytes[0] & 0xfe) | 0x02;
      }
      list.push(formatMacBytes(bytes, separator, uppercase));
    }
    setMacs(list);
  }, [parsedPrefix, count, separator, uppercase, unicastLocal]);

  useEffect(generate, [generate]);
  useHotkey("mod+enter", generate);

  const output = macs.join("\n");

  useToolStatus(
    !parsedPrefix.valid
      ? { text: "Prefix must be 0–6 hex byte pairs (e.g. 64:16:7F)", tone: "error" }
      : `${macs.length} MAC address${macs.length === 1 ? "" : "es"} generated with Web Crypto`,
  );

  return (
    <ToolPage>
      <ToolActions>
        <CopyButton text={output} label="Copy all" disabled={!output} />
        <Button
          variant="primary"
          icon={Download}
          disabled={!output}
          onClick={() => downloadText(`${output}\n`, "mac-addresses.txt")}
        >
          Export
        </Button>
      </ToolActions>

      <section className="card grid gap-4 p-5 md:grid-cols-2">
        <Field label="Quantity">
          {(id) => (
            <NumberInput
              id={id}
              value={count}
              min={1}
              max={500}
              onChange={setCount}
              className="w-28"
            />
          )}
        </Field>

        <Field
          label="MAC address prefix (optional)"
          hint={!parsedPrefix.valid ? "Enter 0–6 hex octets like 64:16:7F" : "Leave empty for fully random addresses"}
        >
          {(id) => (
            <Input
              id={id}
              value={prefix}
              onChange={(e) => setPrefix(e.target.value)}
              placeholder="64:16:7F"
              aria-invalid={!parsedPrefix.valid}
              className="font-mono"
            />
          )}
        </Field>

        <Field label="Separator">
          <SegmentedControl
            label="Separator"
            value={separator}
            onChange={setSeparator}
            options={[
              { value: ":", label: ":" },
              { value: "-", label: "-" },
              { value: ".", label: "." },
              { value: "", label: "None" },
            ]}
          />
        </Field>

        <div className="flex flex-wrap items-center gap-4 pt-2">
          <Switch label="Uppercase" checked={uppercase} onChange={setUppercase} />
          <Switch
            label="Unicast LAA"
            checked={unicastLocal}
            onChange={setUnicastLocal}
          />
          <Button icon={RefreshCw} onClick={generate} shortcut="mod+enter" className="ml-auto">
            Refresh
          </Button>
        </div>
      </section>

      <Pane
        title="Generated MAC addresses"
        meta={`${macs.length} addresses`}
        actions={<CopyButton iconOnly size="xs" text={output} disabled={!output} label="Copy all" />}
      >
        <PlainTextArea
          label="Generated MAC addresses"
          value={output}
          readOnly
          className="min-h-[260px]"
        />
      </Pane>
    </ToolPage>
  );
}
