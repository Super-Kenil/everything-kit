const UNIT_LABELS = { s: "Unix seconds", ms: "Unix milliseconds", us: "Unix microseconds", ns: "Unix nanoseconds" } as const;
const UNIT_SCALE = { s: 0.001, ms: 1, us: 1e3, ns: 1e6 } as const;
export type TimestampUnit = keyof typeof UNIT_LABELS;

export function dayOfYear(d: Date): number {
  const start = new Date(d.getFullYear(), 0, 0);
  return Math.floor((d.getTime() - start.getTime() + (start.getTimezoneOffset() - d.getTimezoneOffset()) * 6e4) / 864e5);
}

export function formatInZone(d: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, { timeZone, dateStyle: "medium", timeStyle: "long" }).format(d);
  } catch {
    return "-";
  }
}

export function isoWeek(d: Date): number {
  const utc = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  return Math.ceil(((utc.getTime() - yearStart.getTime()) / 864e5 + 1) / 7);
}

export function parseTimeInput(raw: string, unitOverride?: TimestampUnit): { date: Date; interpretation: string } | null {
  const s = raw.trim();
  if (!s) return null;
  if (/^now$/i.test(s)) return { date: new Date(), interpretation: "Current time" };
  if (/^-?\d+(\.\d+)?$/.test(s)) {
    const val = Number(s);
    const abs = Math.abs(val);
    const unit: TimestampUnit = unitOverride ?? (abs < 1e11 ? "s" : abs < 1e14 ? "ms" : abs < 1e17 ? "us" : "ns");
    const d = new Date(val / UNIT_SCALE[unit]);
    return Number.isNaN(d.getTime()) ? null : { date: d, interpretation: UNIT_LABELS[unit] };
  }
  const ts = Date.parse(s);
  if (!Number.isNaN(ts)) {
    const isIso = /^\d{4}-\d{2}-\d{2}/.test(s);
    const hasZone = /(z|[+-]\d{2}:?\d{2}|gmt|utc)\s*$/i.test(s);
    return { date: new Date(ts), interpretation: isIso ? (hasZone ? "ISO 8601" : "ISO 8601 (local time)") : "Date string" };
  }
  return null;
}

export function relativeFrom(d: Date, nowMs = Date.now()): string {
  const diffSec = (d.getTime() - nowMs) / 1000;
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  const abs = Math.abs(diffSec);
  for (const [unit, sec] of [
    ["year", 31536e3],
    ["month", 2592e3],
    ["week", 604800],
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
    ["second", 1],
  ] as Array<[Intl.RelativeTimeFormatUnit, number]>) {
    if (abs >= sec || unit === "second") return rtf.format(Math.round(diffSec / sec), unit);
  }
  return "";
}

export function rfc2822(d: Date): string {
  return d.toUTCString().replace("GMT", "+0000");
}

export function zoneOffset(d: Date, timeZone: string): string {
  try {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" }).formatToParts(d);
    return parts.find((p) => p.type === "timeZoneName")?.value.replace("GMT", "UTC") ?? "";
  } catch {
    return "";
  }
}

export function zonedToUtc(year: number, month: number, day: number, hour: number, minute: number, second: number, timeZone: string): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute, second);
  const offsetAt = (ms: number) => {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).formatToParts(new Date(ms));
    const num = (t: string) => Number(parts.find((p) => p.type === t)!.value);
    return Date.UTC(num("year"), num("month") - 1, num("day"), num("hour"), num("minute"), num("second")) - ms;
  };
  const first = guess - offsetAt(guess);
  return new Date(guess - offsetAt(first));
}
