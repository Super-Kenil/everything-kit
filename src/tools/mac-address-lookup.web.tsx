"use client";

import { useEffect, useMemo, useState } from "react";
import { CopyButton } from "@/components/tool/kit/buttons";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { Badge, KeyValue, Notice } from "@/components/tool/kit/display";
import { Field, Input } from "@/components/tool/kit/inputs";
import { ToolPage } from "@/components/tool/kit/tool-page";

function normalizeMac(raw: string): { hex: string; oui: string; formatted: string } | null {
  const clean = raw.trim().replace(/[.:-\s]/g, "").toUpperCase();
  if (!/^[0-9A-F]{6,12}$/.test(clean)) return null;
  const pairs = clean.match(/.{1,2}/g) ?? [];
  return {
    hex: clean,
    oui: clean.slice(0, 6),
    formatted: pairs.join(":"),
  };
}

export default function MacAddressLookupTool() {
  const [mac, setMac] = useState("20:37:06:12:34:56");
  const [db, setDb] = useState<Record<string, string> | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    import("oui-data")
      .then((mod) => {
        if (!active) return;
        setDb(((mod as { default?: Record<string, string> }).default ?? mod) as Record<string, string>);
      })
      .catch((err) => {
        if (active) setLoadError(err instanceof Error ? err.message : "Failed to load OUI database.");
      });
    return () => {
      active = false;
    };
  }, []);

  const parsed = useMemo(() => normalizeMac(mac), [mac]);
  const vendorText = parsed && db ? db[parsed.oui] : undefined;

  const firstOctet = parsed ? parseInt(parsed.hex.slice(0, 2), 16) : null;
  const isMulticast = firstOctet !== null ? (firstOctet & 0x01) !== 0 : null;
  const isLocallyAdministered = firstOctet !== null ? (firstOctet & 0x02) !== 0 : null;

  useToolStatus(
    loadError
      ? { text: loadError, tone: "error" }
      : !db
        ? { text: "Loading local IEEE OUI database…", tone: "busy" }
        : !parsed
          ? { text: "Enter a valid MAC address or 6-hex OUI prefix", tone: "error" }
          : vendorText
            ? `Vendor found on-device for OUI ${parsed.oui}`
            : `No OUI vendor found for ${parsed.oui}`,
  );

  return (
    <ToolPage>
      <section className="card flex flex-col gap-4 p-5">
        <Field
          label="MAC address or OUI prefix"
          hint="Supports :, -, . or no separators (e.g. 20:37:06:12:34:56, 2037.0612.3456, 20-37-06)"
        >
          {(id) => (
            <Input
              id={id}
              value={mac}
              onChange={(e) => setMac(e.target.value)}
              placeholder="20:37:06:12:34:56"
              aria-invalid={mac.trim() !== "" && !parsed}
              className="font-mono text-base"
            />
          )}
        </Field>

        {parsed && (
          <div className="flex flex-wrap gap-2">
            <Badge tone="default">OUI: {parsed.oui}</Badge>
            <Badge tone={isMulticast ? "warning" : "success"}>
              {isMulticast ? "Multicast" : "Unicast"}
            </Badge>
            <Badge tone={isLocallyAdministered ? "accent" : "default"}>
              {isLocallyAdministered ? "Locally administered (LAA)" : "Universally administered (UAA)"}
            </Badge>
          </div>
        )}
      </section>

      {loadError && (
        <Notice tone="error" title="Database load error">
          {loadError}
        </Notice>
      )}

      <section className="card flex flex-col gap-3 p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="label">Vendor information</h2>
          <CopyButton text={vendorText ?? ""} label="Copy vendor info" disabled={!vendorText} />
        </div>

        {!db ? (
          <p className="text-sm text-secondary">Loading local IEEE OUI database…</p>
        ) : !parsed ? (
          <p className="text-sm font-semibold text-danger">Enter at least 6 hexadecimal characters (e.g. 20:37:06:12:34:56).</p>
        ) : vendorText ? (
          <div className="rounded-md border border-border bg-field p-4">
            {vendorText.split("\n").map((line, idx) => (
              <div key={idx} className={idx === 0 ? "text-base font-black" : "text-sm text-secondary"}>
                {line}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-secondary italic">
            Unknown vendor for OUI {parsed.oui}. Locally administered or unassigned addresses do not appear in the IEEE OUI registry.
          </p>
        )}

        {parsed && (
          <dl className="mt-1">
            <KeyValue k="Normalized" v={parsed.formatted} mono />
            <KeyValue k="OUI prefix" v={parsed.oui} mono />
          </dl>
        )}
      </section>
    </ToolPage>
  );
}
