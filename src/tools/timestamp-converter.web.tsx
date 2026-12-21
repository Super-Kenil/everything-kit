"use client";

import { useEffect, useMemo, useState } from "react";
import { Clock, Plus, X } from "lucide-react";
import { Button, CopyButton, IconButton } from "@/components/tool/kit/buttons";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { Field, Input } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Select } from "@/components/tool/kit/select";
import { ToolPage } from "@/components/tool/kit/tool-page";
import {
  dayOfYear,
  formatInZone,
  isoWeek,
  parseTimeInput,
  relativeFrom,
  rfc2822,
  zoneOffset,
  zonedToUtc,
  type TimestampUnit,
} from "@/lib/utilities/time";

const FALLBACK_ZONES = [
  "UTC",
  "America/Los_Angeles",
  "America/New_York",
  "Europe/London",
  "Europe/Berlin",
  "Asia/Kolkata",
  "Asia/Tokyo",
  "Australia/Sydney",
];

function allTimeZones(): string[] {
  const supported = (Intl as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf;
  return supported ? supported("timeZone") : FALLBACK_ZONES;
}

function OutputRow({ label, value }: { label: string; value: string }) {
  return (
    <li className="flex items-center gap-3 px-3 py-2">
      <span className="w-40 shrink-0 text-xs text-muted">{label}</span>
      <code className="min-w-0 flex-1 truncate font-mono text-sm text-primary">{value}</code>
      <CopyButton iconOnly size="xs" label={`Copy ${label}`} text={value} />
    </li>
  );
}

export default function TimestampConverterTool() {
  const [input, setInput] = useState(() => String(Math.floor(Date.now() / 1000)));
  const [unit, setUnit] = useState<"auto" | TimestampUnit>("auto");
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [zones, setZones] = useState(() => [
    ...new Set([Intl.DateTimeFormat().resolvedOptions().timeZone, ...FALLBACK_ZONES.slice(0, 5)]),
  ]);
  const [pickedZone, setPickedZone] = useState("");
  const allZones = useMemo(allTimeZones, []);
  const [builder, setBuilder] = useState(() => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    return {
      local: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`,
      zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    };
  });

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const parsed = parseTimeInput(input, unit === "auto" ? undefined : unit);
  const date = parsed?.date ?? null;

  useToolStatus(
    parsed ? `Interpreted as ${parsed.interpretation}` : { text: "Unrecognized date or timestamp", tone: "error" },
  );

  const builtDate = useMemo(() => {
    const m = builder.local.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/);
    if (!m) return null;
    try {
      return zonedToUtc(+m[1], +m[2], +m[3], +m[4], +m[5], +(m[6] ?? 0), builder.zone);
    } catch {
      return null;
    }
  }, [builder]);

  return (
    <ToolPage>
      <section className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            aria-label="Timestamp or date"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            className="h-9 min-w-[240px] flex-1 font-mono text-md"
            placeholder="1700000000, 2026-01-01T00:00:00Z, or now"
          />
          <SegmentedControl
            label="Unit"
            value={unit}
            onChange={setUnit}
            options={[
              { value: "auto", label: "Auto" },
              { value: "s", label: "s" },
              { value: "ms", label: "ms" },
              { value: "us", label: "µs" },
              { value: "ns", label: "ns" },
            ]}
          />
          <Button icon={Clock} onClick={() => setInput(String(Math.floor(Date.now() / 1000)))}>
            Now
          </Button>
        </div>
        <p className="text-xs text-muted">
          Current Unix time: <span className="font-mono text-secondary tabular-nums">{Math.floor(nowMs / 1000)}</span>
        </p>
      </section>

      {date ? (
        <ul className="divide-y divide-subtle card-flat">
          <OutputRow label="Unix seconds" value={String(Math.floor(date.getTime() / 1000))} />
          <OutputRow label="Unix milliseconds" value={String(date.getTime())} />
          <OutputRow label="ISO 8601 (UTC)" value={date.toISOString()} />
          <OutputRow
            label="Local time"
            value={date.toLocaleString(undefined, { dateStyle: "full", timeStyle: "long" })}
          />
          <OutputRow label="RFC 2822" value={rfc2822(date)} />
          <OutputRow label="Relative" value={relativeFrom(date, nowMs)} />
          <OutputRow label="Day of year · ISO week" value={`Day ${dayOfYear(date)} · Week ${isoWeek(date)}`} />
        </ul>
      ) : (
        <p className="rounded-lg border border-danger/25 bg-danger-muted p-3 text-sm text-danger">
          Couldn’t read that as a date. Try a Unix timestamp (seconds or milliseconds) or an ISO date like 2026-04-01T09:30:00Z.
        </p>
      )}

      {date && (
        <section>
          <h2 className="mb-2 text-2xs font-medium tracking-wider text-muted uppercase">Time zones</h2>
          <ul className="divide-y divide-subtle rounded-[var(--r-lg)] border border-border">
            {zones.map((z) => (
              <li key={z} className="flex items-center gap-3 px-3 py-2">
                <span className="w-44 shrink-0 truncate text-sm text-secondary">{z.replace(/_/g, " ")}</span>
                <span className="w-24 shrink-0 font-mono text-2xs text-muted">{zoneOffset(date, z)}</span>
                <span className="min-w-0 flex-1 truncate text-sm text-primary">{formatInZone(date, z)}</span>
                <IconButton
                  icon={X}
                  label={`Remove ${z}`}
                  size="xs"
                  onClick={() => setZones((curr) => curr.filter((x) => x !== z))}
                />
              </li>
            ))}
          </ul>
          <div className="mt-2 flex items-center gap-2">
            <Select
              aria-label="Add time zone"
              value={pickedZone}
              onChange={(e) => setPickedZone(e.target.value)}
              className="w-72"
            >
              <option value="">Add a time zone…</option>
              {allZones.map((z) => (
                <option value={z} key={z}>
                  {z}
                </option>
              ))}
            </Select>
            <Button
              icon={Plus}
              disabled={!pickedZone}
              onClick={() => {
                setZones((curr) => [...new Set([...curr, pickedZone])]);
                setPickedZone("");
              }}
            >
              Add
            </Button>
          </div>
        </section>
      )}

      <section className="card-flat p-3">
        <h2 className="mb-2 text-2xs font-medium tracking-wider text-muted uppercase">Date → timestamp</h2>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Date & time">
            {(id) => (
              <Input
                id={id}
                type="datetime-local"
                step={1}
                value={builder.local}
                onChange={(e) => setBuilder({ ...builder, local: e.target.value })}
                className="w-60"
              />
            )}
          </Field>
          <Field label="In time zone">
            {(id) => (
              <Select
                id={id}
                value={builder.zone}
                onChange={(e) => setBuilder({ ...builder, zone: e.target.value })}
                className="w-64"
              >
                {allZones.map((z) => (
                  <option value={z} key={z}>
                    {z}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
        {builtDate && (
          <ul className="mt-3 divide-y divide-subtle rounded-md border border-subtle">
            <OutputRow label="Unix seconds" value={String(Math.floor(builtDate.getTime() / 1000))} />
            <OutputRow label="Unix milliseconds" value={String(builtDate.getTime())} />
            <OutputRow label="ISO 8601 (UTC)" value={builtDate.toISOString()} />
          </ul>
        )}
      </section>
    </ToolPage>
  );
}
