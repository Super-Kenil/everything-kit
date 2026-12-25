"use client";

import { useMemo, useState } from "react";
import { CopyButton } from "@/components/tool/kit/buttons";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { Input } from "@/components/tool/kit/inputs";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const WEEKDAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MACROS: Record<string, string> = {
  "@yearly": "0 0 1 1 *",
  "@annually": "0 0 1 1 *",
  "@monthly": "0 0 1 * *",
  "@weekly": "0 0 * * 0",
  "@daily": "0 0 * * *",
  "@midnight": "0 0 * * *",
  "@hourly": "0 * * * *",
};

class CronError extends Error {}

interface CronField {
  name: string;
  min: number;
  max: number;
  values: Set<number>;
  any: boolean;
}

function parseField(raw: string, name: string, min: number, max: number, aliases?: string[]): CronField {
  const values = new Set<number>();
  const parseAtom = (token: string) => {
    const upper = token.toUpperCase();
    if (aliases) {
      const idx = aliases.indexOf(upper);
      if (idx >= 0) return idx + min;
    }
    if (!/^\d+$/.test(token)) throw new CronError(`“${token}” isn't valid in the ${name} field`);
    let val = Number(token);
    if (name === "day of week" && val === 7) val = 0;
    if (val < min || val > max) throw new CronError(`${name} must be between ${min} and ${max} (got ${token})`);
    return val;
  };

  for (const part of raw.split(",")) {
    if (!part) throw new CronError(`Empty value in the ${name} field`);
    const [base, stepStr] = part.split("/");
    const step = stepStr === undefined ? 1 : Number(stepStr);
    if (!Number.isInteger(step) || step < 1) throw new CronError(`Invalid step “/${stepStr}” in the ${name} field`);

    let lo: number;
    let hi: number;
    if (base === "*" || base === "?") {
      lo = min;
      hi = max;
    } else if (base.includes("-")) {
      const [a, b] = base.split("-");
      lo = parseAtom(a);
      hi = parseAtom(b);
      if (lo > hi) throw new CronError(`Range ${base} goes backwards in the ${name} field`);
    } else {
      lo = parseAtom(base);
      hi = stepStr !== undefined ? max : lo;
    }
    for (let v = lo; v <= hi; v += step) {
      values.add(name === "day of week" && v === 7 ? 0 : v);
    }
  }
  return { name, min, max, values, any: raw === "*" || raw === "?" };
}

const pad2 = (n: number) => String(n).padStart(2, "0");

function joinList<T>(items: T[], formatItem: (item: T) => string): string {
  return items.length <= 1
    ? items.map(formatItem).join("")
    : `${items.slice(0, -1).map(formatItem).join(", ")} and ${formatItem(items[items.length - 1])}`;
}

function uniformStep(field: CronField): number | null {
  const vals = [...field.values].sort((a, b) => a - b);
  if (vals.length < 2 || vals[0] !== field.min) return null;
  const diff = vals[1] - vals[0];
  for (let i = 1; i < vals.length; i++) {
    if (vals[i] - vals[i - 1] !== diff) return null;
  }
  return vals[vals.length - 1] + diff > field.max ? diff : null;
}

function parseCron(expr: string) {
  let clean = expr.trim().replace(/\s+/g, " ");
  if (!clean) throw new CronError("Enter a cron expression, e.g. */15 * * * *");
  if (clean.startsWith("@")) {
    const mapped = MACROS[clean.toLowerCase()];
    if (!mapped) throw new CronError(`Unknown macro ${clean}`);
    clean = mapped;
  }
  const fields = clean.split(" ");
  if (fields.length !== 5 && fields.length !== 6) {
    throw new CronError(`Expected 5 fields (minute hour day month weekday), got ${fields.length}`);
  }
  const secStr = fields.length === 6 ? fields.shift()! : null;
  const [minStr, hrStr, domStr, monStr, dowStr] = fields;
  return {
    seconds: secStr ? parseField(secStr, "second", 0, 59) : null,
    minute: parseField(minStr, "minute", 0, 59),
    hour: parseField(hrStr, "hour", 0, 23),
    dom: parseField(domStr, "day of month", 1, 31),
    month: parseField(monStr, "month", 1, 12, MONTHS),
    dow: parseField(dowStr, "day of week", 0, 7, WEEKDAYS),
  };
}

function describeCron(spec: ReturnType<typeof parseCron>): string {
  const mins = [...spec.minute.values].sort((a, b) => a - b);
  const hrs = [...spec.hour.values].sort((a, b) => a - b);
  const minStep = uniformStep(spec.minute);
  const hrStep = uniformStep(spec.hour);

  let headline: string;
  if (spec.minute.any && spec.hour.any) headline = "Every minute";
  else if (minStep && spec.hour.any) headline = `Every ${minStep} minutes`;
  else if (minStep) headline = `Every ${minStep} minutes during hour${hrs.length > 1 ? "s" : ""} ${joinList(hrs, pad2)}`;
  else if (spec.hour.any) {
    headline = mins.length === 1 ? `At minute ${mins[0]} of every hour` : `At minutes ${joinList(mins, String)} of every hour`;
  } else if (hrStep && mins.length === 1) headline = `At minute ${mins[0]}, every ${hrStep} hours`;
  else if (hrs.length * mins.length <= 6) {
    headline = `At ${joinList(
      hrs.flatMap((h) => mins.map((m) => 60 * h + m)),
      (totalMin) => `${pad2(Math.floor(totalMin / 60))}:${pad2(totalMin % 60)}`,
    )}`;
  } else {
    headline = `At minute${mins.length > 1 ? "s" : ""} ${joinList(mins, String)} past hour${hrs.length > 1 ? "s" : ""} ${joinList(hrs, String)}`;
  }

  if (spec.seconds && !spec.seconds.any) {
    const secs = [...spec.seconds.values].sort((a, b) => a - b);
    headline = `At second ${joinList(secs, String)}, ${headline[0].toLowerCase()}${headline.slice(1)}`;
  }

  const parts = [headline];
  if (!spec.dom.any) {
    const doms = [...spec.dom.values].sort((a, b) => a - b);
    parts.push(`on day ${joinList(doms, String)} of the month`);
  }
  if (!spec.dow.any) {
    const dows = [...spec.dow.values].sort((a, b) => a - b);
    const isWeekdays = dows.length === 5 && [1, 2, 3, 4, 5].every((d) => dows.includes(d));
    const contiguous = dows.length > 2 && dows.every((d, i) => i === 0 || d === dows[i - 1] + 1);
    const dowText = isWeekdays
      ? "Monday through Friday"
      : contiguous
        ? `${WEEKDAY_NAMES[dows[0]]} through ${WEEKDAY_NAMES[dows[dows.length - 1]]}`
        : joinList(dows, (d) => WEEKDAY_NAMES[d]);
    parts.push(`${spec.dom.any ? "" : "or "}${isWeekdays || contiguous ? "" : "on "}${dowText}`.trim());
  }
  if (!spec.month.any) {
    const mons = [...spec.month.values].sort((a, b) => a - b);
    parts.push(`in ${joinList(mons, (m) => MONTH_NAMES[m - 1])}`);
  }
  return parts.join(", ");
}

function nextRuns(spec: ReturnType<typeof parseCron>, start: Date): Date[] {
  const runs: Date[] = [];
  const d = new Date(start);
  d.setMilliseconds(0);
  if (spec.seconds) d.setSeconds(d.getSeconds() + 1);
  else {
    d.setSeconds(0);
    d.setMinutes(d.getMinutes() + 1);
  }
  const limit = new Date(start.getTime() + 158_112_000_000);
  while (runs.length < 8 && d < limit) {
    if (!spec.month.values.has(d.getMonth() + 1)) {
      d.setMonth(d.getMonth() + 1, 1);
      d.setHours(0, 0, 0);
      continue;
    }
    const domHit = spec.dom.values.has(d.getDate());
    const dowHit = spec.dow.values.has(d.getDay());
    const dayMatches = spec.dom.any || spec.dow.any ? domHit && dowHit : domHit || dowHit;
    if (!dayMatches) {
      d.setDate(d.getDate() + 1);
      d.setHours(0, 0, 0);
      continue;
    }
    if (!spec.hour.values.has(d.getHours())) {
      d.setHours(d.getHours() + 1, 0, 0);
      continue;
    }
    if (!spec.minute.values.has(d.getMinutes())) {
      d.setMinutes(d.getMinutes() + 1, 0);
      continue;
    }
    if (spec.seconds && !spec.seconds.values.has(d.getSeconds())) {
      d.setSeconds(d.getSeconds() + 1);
      continue;
    }
    runs.push(new Date(d));
    if (spec.seconds) d.setSeconds(d.getSeconds() + 1);
    else d.setMinutes(d.getMinutes() + 1, 0);
  }
  return runs;
}

const EXAMPLES = [
  { expr: "*/5 * * * *", label: "Every 5 minutes" },
  { expr: "0 * * * *", label: "Every hour" },
  { expr: "0 9 * * 1-5", label: "Weekdays at 9:00" },
  { expr: "30 2 * * 0", label: "Sundays at 2:30" },
  { expr: "0 0 1 * *", label: "First of every month" },
  { expr: "0 */6 * * *", label: "Every 6 hours" },
  { expr: "15 14 1,15 * *", label: "1st & 15th at 14:15" },
  { expr: "@daily", label: "Daily at midnight" },
];
const FIELD_LABELS = ["minute", "hour", "day (month)", "month", "day (week)"];

export default function CronHelperTool() {
  const [expr, setExpr] = useState("0 9 * * 1-5");

  const evaluated = useMemo(() => {
    try {
      const parsed = parseCron(expr);
      return { desc: describeCron(parsed), runs: nextRuns(parsed, new Date()), error: null as string | null };
    } catch (err) {
      return { desc: "", runs: [] as Date[], error: (err as Error).message };
    }
  }, [expr]);

  useToolStatus(evaluated.error ? { text: evaluated.error, tone: "error" } : evaluated.desc);

  const tokens = expr.trim().split(/\s+/);

  return (
    <ToolPage>
      <section className="card flex flex-col gap-4 p-5">
        <label htmlFor="cron" className="label">
          Cron expression
        </label>
        <div className="flex gap-2">
          <Input
            id="cron"
            value={expr}
            onChange={(e) => setExpr(e.target.value)}
            className="h-14 flex-1 font-mono text-[22px] font-bold tracking-wide"
            aria-invalid={!!evaluated.error}
            spellCheck={false}
          />
          <CopyButton text={expr} iconOnly />
        </div>
        {tokens.length === 5 && !expr.startsWith("@") && (
          <div className="grid grid-cols-5 gap-2 text-center" aria-hidden="true">
            {tokens.map((tok, idx) => (
              <div key={idx} className="border-t border-border pt-1.5">
                <div className="font-mono text-sm font-bold">{tok}</div>
                <div className="text-2xs text-secondary uppercase">{FIELD_LABELS[idx]}</div>
              </div>
            ))}
          </div>
        )}
        <p className={cn("text-[19px] leading-snug font-semibold", evaluated.error && "text-danger")} aria-live="polite">
          {evaluated.error ?? `“${evaluated.desc}”`}
        </p>
      </section>
      <div className="grid gap-4 md:grid-cols-2">
        <section className="card p-5">
          <h2 className="label mb-3">Next runs (your time zone)</h2>
          {evaluated.runs.length ? (
            <ol className="flex flex-col gap-1.5 font-mono text-sm">
              {evaluated.runs.map((d, idx) => (
                <li key={idx} className="flex justify-between gap-3">
                  <span>
                    {d.toLocaleString(undefined, {
                      weekday: "short",
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                      ...(tokens.length === 6 ? { second: "2-digit" } : {}),
                    })}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-secondary">
              {evaluated.error ? "Fix the expression to see upcoming runs." : "No runs in the next 5 years."}
            </p>
          )}
        </section>
        <section className="card p-5">
          <h2 className="label mb-3">Examples</h2>
          <ul className="flex flex-col gap-1">
            {EXAMPLES.map((item) => (
              <li key={item.expr}>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setExpr(item.expr)}
                  className="flex h-auto w-full items-center justify-between gap-3 px-2 py-1.5 text-left font-normal"
                >
                  <span className="font-mono text-sm font-semibold">{item.expr}</span>
                  <span className="text-xs text-secondary">{item.label}</span>
                </Button>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-2xs text-secondary">
            Syntax: * any · , list · - range · / step · names like MON or JAN. A 6th leading field is read as seconds.
          </p>
        </section>
      </div>
    </ToolPage>
  );
}
