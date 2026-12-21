"use client";

import { useMemo, useState } from "react";
import { CalcLayout, NumField, ResultCard, ResultGrid, num } from "@/components/tool/kit/calc";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { Field, Input } from "@/components/tool/kit/inputs";
import { Select } from "@/components/tool/kit/select";

function toLocalInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatDurationMs(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return "—";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  const totalSec = Math.floor(ms / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const parts: string[] = [];
  if (days) parts.push(`${days}d`);
  if (hours) parts.push(`${hours}h`);
  if (minutes) parts.push(`${minutes}m`);
  if (seconds || parts.length === 0) parts.push(`${seconds}s`);
  return parts.join(" ");
}

function formatRelative(targetMs: number, nowMs: number): string {
  const diffSec = Math.round((targetMs - nowMs) / 1000);
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  const abs = Math.abs(diffSec);
  if (abs < 60) return rtf.format(diffSec, "second");
  if (abs < 3600) return rtf.format(Math.round(diffSec / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), "hour");
  return rtf.format(Math.round(diffSec / 86400), "day");
}

const SPAN_UNITS = [
  { label: "Milliseconds", value: "1" },
  { label: "Seconds", value: "1000" },
  { label: "Minutes", value: "60000" },
  { label: "Hours", value: "3600000" },
  { label: "Days", value: "86400000" },
];

export default function EtaCalculatorTool() {
  const [totalUnits, setTotalUnits] = useState("186");
  const [unitsPerSpan, setUnitsPerSpan] = useState("3");
  const [spanValue, setSpanValue] = useState("5");
  const [spanUnitMs, setSpanUnitMs] = useState("60000");
  const [startedAt, setStartedAt] = useState(() => toLocalInputValue(new Date()));

  const calc = useMemo(() => {
    const total = num(totalUnits);
    const rateCount = num(unitsPerSpan);
    const span = num(spanValue);
    const mult = Number(spanUnitMs);
    const startDate = new Date(startedAt);

    if (
      !Number.isFinite(total) ||
      !Number.isFinite(rateCount) ||
      !Number.isFinite(span) ||
      total <= 0 ||
      rateCount <= 0 ||
      span <= 0 ||
      Number.isNaN(startDate.getTime())
    ) {
      return null;
    }

    const durationMs = (total / rateCount) * (span * mult);
    const endDate = new Date(startDate.getTime() + durationMs);
    const unitsPerHour = (rateCount / (span * mult)) * 3600000;

    return {
      durationMs,
      durationText: formatDurationMs(durationMs),
      endLocal: endDate.toLocaleString(),
      endIso: endDate.toISOString(),
      relative: formatRelative(endDate.getTime(), Date.now()),
      unitsPerHour,
    };
  }, [totalUnits, unitsPerSpan, spanValue, spanUnitMs, startedAt]);

  useToolStatus(calc ? `Total duration: ${calc.durationText} · ends ${calc.relative}` : "Enter positive values to estimate ETA");

  return (
    <CalcLayout
      inputs={
        <>
          <NumField
            label="Total elements / items to process"
            value={totalUnits}
            onChange={setTotalUnits}
            hint="e.g. 500 files, 186 records"
          />
          <Field label="Start time">
            {(id) => (
              <Input
                id={id}
                type="datetime-local"
                value={startedAt}
                onChange={(e) => setStartedAt(e.target.value)}
                className="font-mono"
              />
            )}
          </Field>
          <div className="grid gap-3 sm:grid-cols-3">
            <NumField
              label="Items processed"
              value={unitsPerSpan}
              onChange={setUnitsPerSpan}
            />
            <NumField
              label="Per time span"
              value={spanValue}
              onChange={setSpanValue}
            />
            <Field label="Time unit">
              {(id) => (
                <Select id={id} value={spanUnitMs} onChange={(e) => setSpanUnitMs(e.target.value)}>
                  {SPAN_UNITS.map((u) => (
                    <option key={u.value} value={u.value}>
                      {u.label}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </div>
          <p className="text-xs text-secondary">
            Example: if 3 items complete every 5 minutes, 186 items will take 5h 10m.
          </p>
        </>
      }
      results={
        <>
          <ResultCard
            primary
            label="Estimated completion time"
            value={calc ? calc.endLocal : "—"}
            sub={calc ? `Ends ${calc.relative}` : "Enter valid inputs"}
            copy={calc?.endLocal}
          />
          <ResultGrid>
            <ResultCard
              label="Total duration"
              value={calc ? calc.durationText : "—"}
              copy={calc?.durationText}
            />
            <ResultCard
              label="Throughput"
              value={calc ? `${calc.unitsPerHour.toFixed(2)} / hr` : "—"}
            />
          </ResultGrid>
        </>
      }
    />
  );
}
