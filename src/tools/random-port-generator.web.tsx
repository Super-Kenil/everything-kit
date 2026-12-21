"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { ResultCard } from "@/components/tool/kit/calc";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { useHotkey } from "@/components/tool/kit/hooks";
import { Field } from "@/components/tool/kit/inputs";
import { NumberInput } from "@/components/tool/kit/number-input";
import { ToolPage } from "@/components/tool/kit/tool-page";

function randomIntInclusive(min: number, max: number): number {
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  const range = hi - lo + 1;
  const maxValid = Math.floor(0x100000000 / range) * range;
  const buf = new Uint32Array(1);
  while (true) {
    crypto.getRandomValues(buf);
    if (buf[0] < maxValid) return lo + (buf[0] % range);
  }
}

export default function RandomPortGeneratorTool() {
  const [minPort, setMinPort] = useState(1024);
  const [maxPort, setMaxPort] = useState(65535);
  const [count, setCount] = useState(5);
  const [ports, setPorts] = useState<number[]>([]);

  const generate = useCallback(() => {
    const lo = Math.max(1, Math.min(65535, Math.floor(minPort) || 1024));
    const hi = Math.max(1, Math.min(65535, Math.floor(maxPort) || 65535));
    const n = Math.max(1, Math.min(100, Math.floor(count) || 1));
    setPorts(Array.from({ length: n }, () => randomIntInclusive(lo, hi)));
  }, [minPort, maxPort, count]);

  useEffect(generate, [generate]);
  useHotkey("mod+enter", generate);

  const primary = ports[0];
  useToolStatus(
    primary !== undefined
      ? `Generated ${ports.length} random port${ports.length === 1 ? "" : "s"} (${Math.min(minPort, maxPort)}–${Math.max(minPort, maxPort)})`
      : "Generating ports",
  );

  return (
    <ToolPage>
      <div className="flex flex-wrap items-end gap-4">
        <Field label="Min port">
          {(id) => (
            <NumberInput
              id={id}
              value={minPort}
              min={1}
              max={65535}
              onChange={setMinPort}
              className="w-28"
            />
          )}
        </Field>
        <Field label="Max port">
          {(id) => (
            <NumberInput
              id={id}
              value={maxPort}
              min={1}
              max={65535}
              onChange={setMaxPort}
              className="w-28"
            />
          )}
        </Field>
        <Field label="Quantity">
          {(id) => (
            <NumberInput
              id={id}
              value={count}
              min={1}
              max={100}
              onChange={setCount}
              className="w-24"
            />
          )}
        </Field>
        <Button icon={RefreshCw} variant="primary" onClick={generate} shortcut="mod+enter" className="ml-auto">
          Refresh
        </Button>
      </div>

      <ResultCard
        primary
        label="Random TCP/UDP port"
        value={primary !== undefined ? String(primary) : "—"}
        copy={primary !== undefined ? String(primary) : undefined}
        sub={
          primary !== undefined
            ? primary < 1024
              ? "Well-known system port (0–1023)"
              : primary <= 49151
                ? "Registered port (1024–49151)"
                : "Dynamic / ephemeral port (49152–65535)"
            : undefined
        }
      />

      {ports.length > 1 && (
        <section className="card flex flex-col gap-3 p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="label">All generated ports</h2>
            <CopyButton size="xs" text={ports.join("\n")} label="Copy all" />
          </div>
          <div className="flex flex-wrap gap-2">
            {ports.map((p, idx) => (
              <div
                key={`${p}-${idx}`}
                className="flex items-center gap-1.5 rounded-md border border-border bg-field px-2.5 py-1 font-mono text-sm font-bold"
              >
                <span>{p}</span>
                <CopyButton iconOnly size="xs" text={String(p)} label={`Copy port ${p}`} />
              </div>
            ))}
          </div>
        </section>
      )}
    </ToolPage>
  );
}
