"use client";

import { useMemo, useState } from "react";
import { CalcLayout, NumField, ResultCard, ResultGrid, fmt, num } from "@/components/tool/kit/calc";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { Field, Input } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { presetString, type ToolPreset } from "@/lib/design/helpers";
import { addDays, dateDiff } from "@/lib/utilities/helpers";

const toInput = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

const parseInput = (value: string) => {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null;
};

const longDate = (date: Date) =>
  date.toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" });

type Mode = "between" | "add";

export default function DateDifference({ preset }: { preset?: ToolPreset }) {
  const [mode, setMode] = useState<Mode>(presetString(preset, "mode", ["between", "add"] as const) ?? "between");
  const [start, setStart] = useState(() => toInput(new Date()));
  const [end, setEnd] = useState(() => toInput(addDays(new Date(), 100)));
  const [days, setDays] = useState("90");

  const diff = useMemo(() => {
    const a = parseInput(start);
    const b = parseInput(end);
    return a && b ? dateDiff(a, b) : null;
  }, [start, end]);

  const shifted = useMemo(() => {
    const a = parseInput(start);
    const count = num(days);
    return a && Number.isFinite(count) ? addDays(a, Math.round(count)) : null;
  }, [start, days]);

  useToolStatus(mode === "between" ? (diff ? `${diff.totalDays} days` : "Pick two dates") : shifted ? longDate(shifted) : "Pick a date");

  return (
    <CalcLayout
      inputs={
        <>
          <SegmentedControl
            label="Mode"
            value={mode}
            onChange={setMode}
            options={[
              { value: "between", label: "Days between" },
              { value: "add", label: "Add / subtract days" },
            ]}
          />
          <Field label={mode === "between" ? "Start date" : "Date"}>
            {(id) => <Input id={id} type="date" value={start} onChange={(e) => setStart(e.target.value)} className="h-10 font-mono" />}
          </Field>
          {mode === "between" ? (
            <Field label="End date">
              {(id) => <Input id={id} type="date" value={end} onChange={(e) => setEnd(e.target.value)} className="h-10 font-mono" />}
            </Field>
          ) : (
            <NumField label="Days to add" value={days} onChange={setDays} hint="Use a negative number to go back in time." />
          )}
        </>
      }
      results={
        mode === "between" ? (
          <>
            <ResultCard
              primary
              label="Difference"
              value={diff ? `${diff.years ? `${diff.years}y ` : ""}${diff.months ? `${diff.months}m ` : ""}${diff.days}d` : "-"}
              sub={diff && diff.sign < 0 ? "End date is before start date" : undefined}
            />
            <ResultGrid>
              <ResultCard label="Total days" value={diff ? fmt(diff.totalDays, 0) : "-"} copy={diff ? String(diff.totalDays) : undefined} />
              <ResultCard label="Weeks" value={diff ? fmt(diff.weeks, 2) : "-"} />
              <ResultCard label="Business days" value={diff ? fmt(diff.business, 0) : "-"} sub="Mon–Fri, excluding the end date; holidays not counted" />
              <ResultCard label="Hours" value={diff ? fmt(24 * diff.totalDays, 0) : "-"} />
            </ResultGrid>
          </>
        ) : (
          <ResultCard primary label="Resulting date" value={shifted ? toInput(shifted) : "-"} sub={shifted ? longDate(shifted) : undefined} copy={shifted ? toInput(shifted) : undefined} />
        )
      }
    />
  );
}
