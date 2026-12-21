"use client";

import { useEffect, useMemo, useState } from "react";
import { CalcLayout, NumField, ResultCard, ResultGrid, fmt, num } from "@/components/tool/kit/calc";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { Field, Input, Textarea } from "@/components/tool/kit/inputs";
import { presetString, type ToolPreset } from "@/lib/design/helpers";

const isoWeek = (date: Date) => {
  const target = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  return { year: target.getUTCFullYear(), week: Math.ceil(((target.getTime() - yearStart.getTime()) / 864e5 + 1) / 7), day };
};

const ordinal = (date: Date) => Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(date.getFullYear(), 0, 0)) / 864e5);

const parseDate = (value: string) => {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null;
};

const dateInput = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

function countWeekdays(from: Date, to: Date, holidays = new Set<string>(), weekend = [0, 6]) {
  const [start, end] = from <= to ? [from, to] : [to, from];
  let count = 0;
  for (const cursor = new Date(start); cursor < end; cursor.setDate(cursor.getDate() + 1)) {
    if (!weekend.includes(cursor.getDay()) && !holidays.has(dateInput(cursor))) count++;
  }
  return from <= to ? count : -count;
}

function relativeLabel(date: Date, now = new Date(), locale?: string) {
  const seconds = (date.getTime() - now.getTime()) / 1e3;
  const formatter = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  for (const [unit, size] of [
    ["year", 31536e3],
    ["month", 2592e3],
    ["week", 604800],
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
    ["second", 1],
  ] as const) {
    if (Math.abs(seconds) >= size || unit === "second") return formatter.format(Math.round(seconds / size), unit);
  }
  return "";
}

function splitDuration(ms: number) {
  const total = Math.floor(Math.abs(ms) / 1e3);
  let rest = total;
  const days = Math.floor(rest / 86400);
  rest -= 86400 * days;
  const hours = Math.floor(rest / 3600);
  rest -= 3600 * hours;
  const minutes = Math.floor(rest / 60);
  return { negative: ms < 0, days, hours, minutes, seconds: rest - 60 * minutes, totalSeconds: total };
}

function humanDuration(seconds: number) {
  const parts = splitDuration(1e3 * seconds);
  const pieces = [parts.days && `${parts.days}d`, parts.hours && `${parts.hours}h`, parts.minutes && `${parts.minutes}m`, (parts.seconds || !parts.totalSeconds) && `${parts.seconds}s`].filter(Boolean);
  return (parts.negative ? "−" : "") + pieces.join(" ");
}

function isoDuration(seconds: number) {
  const parts = splitDuration(1e3 * seconds);
  const time = `${parts.hours ? `${parts.hours}H` : ""}${parts.minutes ? `${parts.minutes}M` : ""}${parts.seconds ? `${parts.seconds}S` : ""}`;
  return `${parts.negative ? "-" : ""}P${parts.days ? `${parts.days}D` : ""}${time ? `T${time}` : !parts.days ? "T0S" : ""}`;
}

const longDate = (date: Date) => date.toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" });
const dateTimeInput = (date: Date) => `${dateInput(date)}T${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;

function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

function WeekTool() {
  const [value, setValue] = useState(dateInput(new Date()));
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [week, setWeek] = useState("1");
  const parsed = parseDate(value);
  const info = parsed ? isoWeek(parsed) : null;
  const weekStart = (() => {
    const y = Number(year);
    const w = Number(week);
    const jan4 = new Date(y, 0, 4).getDay() || 7;
    return new Date(y, 0, 4 - jan4 + 1 + (w - 1) * 7);
  })();

  useToolStatus(info ? `ISO week ${info.week} of ${info.year}` : { text: "Pick a date", tone: "error" });

  return (
    <CalcLayout
      inputs={
        <>
          <Field label="Date">{(id) => <Input id={id} type="date" value={value} onChange={(e) => setValue(e.target.value)} className="h-10 font-mono" />}</Field>
          <p className="label pt-2">Week → dates</p>
          <div className="grid grid-cols-2 gap-3">
            <NumField label="Year" value={year} onChange={setYear} />
            <NumField label="Week" value={week} onChange={setWeek} />
          </div>
        </>
      }
      results={
        info && parsed && (
          <>
            <ResultCard
              primary
              label="ISO week"
              value={`W${String(info.week).padStart(2, "0")}`}
              sub={`${info.year}-W${String(info.week).padStart(2, "0")}-${info.day}`}
              copy={`${info.year}-W${String(info.week).padStart(2, "0")}`}
            />
            <ResultGrid>
              <ResultCard label="Day of year" value={String(ordinal(parsed))} sub={`of ${new Date(parsed.getFullYear(), 1, 29).getMonth() === 1 ? 366 : 365}`} />
              <ResultCard label="Weeks in ISO year" value={String(isoWeek(new Date(info.year, 11, 28)).week)} />
              <ResultCard label="Quarter" value={`Q${Math.floor(parsed.getMonth() / 3) + 1}`} />
              <ResultCard
                label={`Week ${week} of ${year}`}
                value={
                  Number.isFinite(weekStart.getTime())
                    ? `${weekStart.toLocaleDateString(undefined, { month: "short", day: "numeric" })}: ${new Date(weekStart.getTime() + 5184e5).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}`
                    : "-"
                }
                sub="Monday to Sunday"
              />
            </ResultGrid>
          </>
        )
      }
    />
  );
}

function IsoTool() {
  const [value, setValue] = useState(dateTimeInput(new Date()));
  const date = new Date(value);
  const valid = Number.isFinite(date.getTime());
  const offsetMinutes = -date.getTimezoneOffset();
  const offset = `${offsetMinutes >= 0 ? "+" : "−"}${String(Math.floor(Math.abs(offsetMinutes) / 60)).padStart(2, "0")}:${String(Math.abs(offsetMinutes) % 60).padStart(2, "0")}`;

  useToolStatus(valid ? date.toISOString() : { text: "Enter a date and time", tone: "error" });

  const rows = valid
    ? [
        ["ISO 8601 (UTC)", date.toISOString()],
        ["ISO 8601 (local offset)", `${dateTimeInput(date)}:${String(date.getSeconds()).padStart(2, "0")}${offset.replace("−", "-")}`],
        ["Date only", dateInput(date)],
        ["ISO week date", `${isoWeek(date).year}-W${String(isoWeek(date).week).padStart(2, "0")}-${isoWeek(date).day}`],
        ["Ordinal date", `${date.getFullYear()}-${String(ordinal(date)).padStart(3, "0")}`],
        ["RFC 2822 / HTTP", date.toUTCString()],
        ["Unix seconds", String(Math.floor(date.getTime() / 1e3))],
        ["Unix milliseconds", String(date.getTime())],
        ["Locale", date.toLocaleString()],
      ]
    : [];

  return (
    <CalcLayout
      inputs={
        <Field label="Date and time (local)">{(id) => <Input id={id} type="datetime-local" step={1} value={value} onChange={(e) => setValue(e.target.value)} className="h-10 font-mono" />}</Field>
      }
      results={
        <ResultGrid>
          {rows.map(([label, content], index) => (
            <ResultCard primary={index === 0} label={label} value={<span className="font-mono text-[15px] break-all">{content}</span>} copy={content} key={label} />
          ))}
        </ResultGrid>
      }
    />
  );
}

function RelativeTool() {
  const now = useNow(1e4);
  const [value, setValue] = useState(dateTimeInput(new Date(Date.now() - 2592e5)));
  const date = new Date(value);
  const valid = Number.isFinite(date.getTime());
  const diff = splitDuration(date.getTime() - now.getTime());

  useToolStatus(valid ? relativeLabel(date, now) : { text: "Pick a date", tone: "error" });

  return (
    <CalcLayout
      inputs={<Field label="Date and time">{(id) => <Input id={id} type="datetime-local" value={value} onChange={(e) => setValue(e.target.value)} className="h-10 font-mono" />}</Field>}
      results={
        valid && (
          <>
            <ResultCard primary label="Relative to now" value={relativeLabel(date, now)} copy={relativeLabel(date, now)} />
            <ResultGrid>
              <ResultCard label="Exact difference" value={humanDuration(diff.totalSeconds * (diff.negative ? -1 : 1))} />
              <ResultCard label="Total hours" value={(diff.totalSeconds / 3600).toFixed(1)} />
            </ResultGrid>
          </>
        )
      }
    />
  );
}

function CountdownTool() {
  const now = useNow(1000);
  const [value, setValue] = useState(() => `${new Date().getFullYear() + 1}-01-01T00:00`);
  const [event, setEvent] = useState("New Year");
  const target = new Date(value);
  const diff = splitDuration(target.getTime() - now.getTime());

  useToolStatus(Number.isFinite(target.getTime()) ? `${diff.negative ? "Since" : "Until"} ${event || "the date"}: ${diff.days}d ${diff.hours}h ${diff.minutes}m` : "");

  return (
    <CalcLayout
      inputs={
        <>
          <Field label="Event">{(id) => <Input id={id} value={event} onChange={(e) => setEvent(e.target.value)} />}</Field>
          <Field label="Date and time">{(id) => <Input id={id} type="datetime-local" value={value} onChange={(e) => setValue(e.target.value)} className="h-10 font-mono" />}</Field>
        </>
      }
      results={
        Number.isFinite(target.getTime()) && (
          <>
            <div className="card card-accent p-5" aria-live="off">
              <span className="label">{diff.negative ? `Since ${event}` : `Until ${event}`}</span>
              <div className="mt-2 grid grid-cols-4 gap-2 text-center">
                {[
                  [diff.days, "days"],
                  [diff.hours, "hours"],
                  [diff.minutes, "minutes"],
                  [diff.seconds, "seconds"],
                ].map(([count, label]) => (
                  <div className="rounded-md border border-border bg-card p-2" key={label}>
                    <div className="font-mono text-[34px] leading-none font-bold tabular-nums text-foreground">{count}</div>
                    <div className="label mt-1">{label}</div>
                  </div>
                ))}
              </div>
            </div>
            <ResultGrid>
              <ResultCard label="Date" value={longDate(target)} />
              <ResultCard label="Working days left" value={diff.negative ? "-" : String(countWeekdays(now, target))} sub="Mon–Fri" />
            </ResultGrid>
          </>
        )
      }
    />
  );
}

function parseDurationText(input: string): number | null {
  const text = input.trim();
  const iso = text.match(/^P(?:(\d+)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i);
  if (iso && text.length > 1) return Number(iso[1] ?? 0) * 86400 + Number(iso[2] ?? 0) * 3600 + Number(iso[3] ?? 0) * 60 + Number(iso[4] ?? 0);
  const clock = text.match(/^(-)?(\d+):(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/);
  if (clock) return (clock[1] ? -1 : 1) * (3600 * Number(clock[2]) + 60 * Number(clock[3]) + Number(clock[4] ?? 0));
  const parts = [...text.matchAll(/(\d+(?:\.\d+)?)\s*(d|days?|h|hrs?|hours?|m|mins?|minutes?|s|secs?|seconds?|w|weeks?)\b/gi)];
  if (!parts.length) return null;
  const joined = parts.map((part) => part[0]).join("").replace(/\s/g, "");
  if (joined.length !== text.replace(/[\s,]|and/g, "").length) return null;
  return parts.reduce((total, [, amount, unit]) => total + Number(amount) * ({ w: 604800, d: 86400, h: 3600, m: 60, s: 1 } as Record<string, number>)[unit[0].toLowerCase()], 0);
}

function DurationTool() {
  const [first, setFirst] = useState("1h 45m");
  const [second, setSecond] = useState("2:20:00");
  const [third, setThird] = useState("");
  const values = [first, second, third].map((entry) => (entry.trim() ? parseDurationText(entry) : 0));
  const invalid = values.some((value) => value === null);
  const total = values.reduce<number>((sum, value) => sum + (value ?? 0), 0);

  useToolStatus(invalid ? { text: "Use formats like 1h 30m, 90m, 1:30:00 or PT1H30M", tone: "error" } : `Total ${humanDuration(total)}`);

  return (
    <CalcLayout
      inputs={
        <>
          {[
            [first, setFirst],
            [second, setSecond],
            [third, setThird],
          ].map(([entry, setEntry], index) => (
            <Field label={`Duration ${index + 1}`} hint={index === 0 ? "1h 30m · 90m · 1:30:00 · PT1H30M · 2d 4h" : undefined} key={index}>
              {(id) => <Input id={id} value={entry as string} onChange={(e) => (setEntry as (v: string) => void)(e.target.value)} className="font-mono" />}
            </Field>
          ))}
        </>
      }
      results={
        !invalid && (
          <>
            <ResultCard primary label="Total" value={humanDuration(total)} copy={humanDuration(total)} />
            <ResultGrid>
              <ResultCard label="ISO 8601" value={isoDuration(total)} copy={isoDuration(total)} />
              <ResultCard label="Clock" value={`${Math.floor(total / 3600)}:${String(Math.floor((total % 3600) / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`} />
              <ResultCard label="Hours (decimal)" value={(total / 3600).toFixed(2)} />
              <ResultCard label="Minutes" value={(total / 60).toLocaleString()} />
            </ResultGrid>
          </>
        )
      }
    />
  );
}

function WorkdaysTool() {
  const [from, setFrom] = useState(dateInput(new Date()));
  const [to, setTo] = useState(dateInput(new Date(Date.now() + 2592e6)));
  const [addCount, setAddCount] = useState("10");
  const [holidayText, setHolidayText] = useState("");
  const holidays = useMemo(() => new Set(holidayText.split(/[\s,]+/).filter((entry) => /^\d{4}-\d{2}-\d{2}$/.test(entry))), [holidayText]);
  const start = parseDate(from);
  const end = parseDate(to);
  const working = start && end ? countWeekdays(start, new Date(end.getTime() + 864e5), holidays) : null;
  const shifted =
    start && Number.isFinite(Number(addCount))
      ? (() => {
          const cursor = new Date(start);
          const step = Number(addCount) < 0 ? -1 : 1;
          let remaining = Math.abs(Math.round(Number(addCount)));
          while (remaining > 0) {
            cursor.setDate(cursor.getDate() + step);
            if (![0, 6].includes(cursor.getDay()) && !holidays.has(dateInput(cursor))) remaining--;
          }
          return cursor;
        })()
      : null;

  useToolStatus(working !== null ? `${working} working days (inclusive)` : { text: "Pick two dates", tone: "error" });

  return (
    <CalcLayout
      inputs={
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label="From">{(id) => <Input id={id} type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-10 font-mono" />}</Field>
            <Field label="To (inclusive)">{(id) => <Input id={id} type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-10 font-mono" />}</Field>
          </div>
          <NumField label="Add working days to “From”" value={addCount} onChange={setAddCount} hint="Negative to go back" />
          <Field label="Holidays to skip (optional)" hint="YYYY-MM-DD, separated by spaces or commas">
            {(id) => <Textarea id={id} rows={2} mono value={holidayText} onChange={(e) => setHolidayText(e.target.value)} placeholder="2025-12-25 2026-01-01" />}
          </Field>
        </>
      }
      results={
        working !== null &&
        start &&
        end && (
          <>
            <ResultCard
              primary
              label="Working days"
              value={String(working)}
              sub={`Mon–Fri${holidays.size ? `, minus ${holidays.size} holiday${holidays.size === 1 ? "" : "s"}` : ""}`}
              copy={String(working)}
            />
            <ResultGrid>
              <ResultCard label="Calendar days" value={String(Math.round((end.getTime() - start.getTime()) / 864e5) + 1)} />
              <ResultCard label="Weekend days" value={String(Math.round((end.getTime() - start.getTime()) / 864e5) + 1 - countWeekdays(start, new Date(end.getTime() + 864e5)))} />
              {shifted && <ResultCard label={`${addCount} working days after ${from}`} value={longDate(shifted)} copy={dateInput(shifted)} />}
            </ResultGrid>
          </>
        )
      }
    />
  );
}

export default function DateTools({ preset }: { preset?: ToolPreset }) {
  const mode = presetString(preset, "mode", ["week", "iso", "relative", "countdown", "duration", "workdays"] as const) ?? "week";
  return { week: <WeekTool />, iso: <IsoTool />, relative: <RelativeTool />, countdown: <CountdownTool />, duration: <DurationTool />, workdays: <WorkdaysTool /> }[mode];
}
