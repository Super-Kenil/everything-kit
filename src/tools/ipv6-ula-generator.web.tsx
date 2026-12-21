"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { Notice } from "@/components/tool/kit/display";
import { Field, Input } from "@/components/tool/kit/inputs";
import { ToolPage } from "@/components/tool/kit/tool-page";

function isValidMac(raw: string): boolean {
  const clean = raw.trim().replace(/[.:-]/g, "");
  return /^[0-9a-fA-F]{12}$/.test(clean);
}

async function computeUla(mac: string, timestampMs: number) {
  const bytes = new TextEncoder().encode(`${timestampMs}${mac.trim()}`);
  const digest = await crypto.subtle.digest("SHA-1", bytes);
  const hashBytes = new Uint8Array(digest);
  let hex = "";
  for (const b of hashBytes) hex += b.toString(16).padStart(2, "0");
  const lower40 = hex.slice(30); // 10 hex digits = 40 bits
  const prefix = `fd${lower40.slice(0, 2)}:${lower40.slice(2, 6)}:${lower40.slice(6, 10)}`;
  return {
    ulaPrefix: `${prefix}::/48`,
    firstRoutable: `${prefix}:0::/64`,
    lastRoutable: `${prefix}:ffff::/64`,
    globalId: lower40,
  };
}

export default function Ipv6UlaGeneratorTool() {
  const [mac, setMac] = useState("20:37:06:12:34:56");
  const [stamp, setStamp] = useState(() => Date.now());
  const [result, setResult] = useState<{
    ulaPrefix: string;
    firstRoutable: string;
    lastRoutable: string;
    globalId: string;
  } | null>(null);

  const valid = isValidMac(mac);

  const regenerate = useCallback(() => {
    setStamp(Date.now());
  }, []);

  useEffect(() => {
    let active = true;
    if (!valid) {
      setResult(null);
      return;
    }
    void computeUla(mac, stamp).then((res) => {
      if (active) setResult(res);
    });
    return () => {
      active = false;
    };
  }, [mac, stamp, valid]);

  useToolStatus(
    !valid
      ? { text: "Enter a 12-hex MAC address (e.g. 20:37:06:12:34:56)", tone: "error" }
      : result
        ? `Generated RFC 4193 prefix ${result.ulaPrefix} via Web Crypto SHA-1`
        : "Computing IPv6 ULA…",
  );

  return (
    <ToolPage>
      <Notice tone="info" title="RFC 4193 IPv6 Unique Local Addresses">
        Derives a pseudo-random /48 IPv6 ULA prefix (<code>fd00::/8</code>) by hashing the timestamp and EUI/MAC address with SHA-1 and taking the lower 40 bits as the Global ID.
      </Notice>

      <section className="card flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="MAC address" className="min-w-[240px] flex-1" hint={valid ? undefined : "Expected 6 octets (e.g. 20:37:06:12:34:56)"}>
            {(id) => (
              <Input
                id={id}
                value={mac}
                onChange={(e) => setMac(e.target.value)}
                placeholder="20:37:06:12:34:56"
                aria-invalid={!valid}
                className="font-mono text-base"
              />
            )}
          </Field>
          <Button icon={RefreshCw} variant="primary" onClick={regenerate} disabled={!valid}>
            Regenerate
          </Button>
        </div>
      </section>

      {result && (
        <section className="card flex flex-col divide-y divide-border p-5">
          {[
            ["IPv6 ULA (/48)", result.ulaPrefix],
            ["First routable /64", result.firstRoutable],
            ["Last routable /64", result.lastRoutable],
            ["40-bit Global ID", result.globalId],
          ].map(([label, val]) => (
            <div key={label} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
              <span className="w-40 shrink-0 text-xs font-bold uppercase text-secondary">{label}</span>
              <code className="min-w-0 flex-1 font-mono text-sm font-bold break-all">{val}</code>
              <CopyButton iconOnly size="xs" text={val} label={`Copy ${label}`} />
            </div>
          ))}
        </section>
      )}
    </ToolPage>
  );
}
