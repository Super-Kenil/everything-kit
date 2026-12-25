"use client";

import { useMemo, useState } from "react";
import { Plus, X } from "lucide-react";
import { Button, CopyButton, IconButton } from "@/components/tool/kit/buttons";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { Badge } from "@/components/tool/kit/display";
import { Field, Input } from "@/components/tool/kit/inputs";
import { Select } from "@/components/tool/kit/select";
import { ToolPage } from "@/components/tool/kit/tool-page";

const FALLBACK_ZONES = ["UTC", "America/New_York", "America/Los_Angeles", "Europe/London", "Europe/Berlin", "Asia/Kolkata", "Asia/Tokyo", "Australia/Sydney"];

const allZones = () => Intl.supportedValuesOf?.("timeZone") ?? FALLBACK_ZONES;

const offsetMinutes = (zone: string, date: number) => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const num = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return Math.round((Date.UTC(num("year"), num("month") - 1, num("day"), num("hour") % 24, num("minute"), num("second")) - 1000 * Math.floor(date / 1000)) / 6e4);
};

export default function TimezoneConverter() {
  const zones = useMemo(allZones, []);
  const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [zone, setZone] = useState(local);
  const [dateTime, setDateTime] = useState(() => {
    const now = new Date();
    now.setMinutes(0, 0, 0);
    const pad = (value: number) => String(value).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:00`;
  });
  const [watchlist, setWatchlist] = useState(() => [...new Set(["UTC", "America/New_York", "Europe/London", "Asia/Kolkata", "Asia/Tokyo"].filter((item) => item !== local))]);
  const [candidate, setCandidate] = useState("Australia/Sydney");

  const timestamp = (() => {
    const match = dateTime.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
    if (!match) return NaN;
    const utc = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), Number(match[4]), Number(match[5]));
    const first = utc - 6e4 * offsetMinutes(zone, utc);
    return utc - 6e4 * offsetMinutes(zone, first);
  })();

  const valid = Number.isFinite(timestamp);
  useToolStatus(valid ? `${watchlist.length + 1} zones` : "Enter a date and time");

  const row = (item: string, active = false) => {
    const offset = valid ? offsetMinutes(item, timestamp) : 0;
    const time = valid ? new Intl.DateTimeFormat(undefined, { timeZone: item, hour: "2-digit", minute: "2-digit" }).format(timestamp) : "-";
    const date = valid ? new Intl.DateTimeFormat(undefined, { timeZone: item, weekday: "short", month: "short", day: "numeric" }).format(timestamp) : "";
    const hour = valid ? Number(new Intl.DateTimeFormat("en-US", { timeZone: item, hour: "numeric", hourCycle: "h23" }).format(timestamp)) : 12;
    const working = hour >= 9 && hour < 18;
    return (
      <li className={active ? "card card-accent flex items-center gap-4 p-4" : "card flex items-center gap-4 p-4"} key={item}>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{item.replace(/_/g, " ")}</p>
          <p className="text-xs text-secondary">
            {`UTC${offset >= 0 ? "+" : "−"}${String(Math.floor(Math.abs(offset) / 60)).padStart(2, "0")}:${String(Math.abs(offset) % 60).padStart(2, "0")}`}
            {" · "}
            {date}
          </p>
        </div>
        {!active && (
          <Badge tone={working ? "accent" : "default"} className="text-2xs">
            {working ? "Working hours" : hour < 7 || hour >= 22 ? "Night" : "Off hours"}
          </Badge>
        )}
        <span className="font-mono text-[28px] font-bold tabular-nums">{time}</span>
        {!active && <IconButton icon={X} label={`Remove ${item}`} size="xs" onClick={() => setWatchlist((list) => list.filter((entry) => entry !== item))} />}
      </li>
    );
  };

  return (
    <ToolPage wide>
      <div className="card flex flex-wrap items-end gap-3 p-4">
        <Field label="Date & time" className="min-w-[220px] flex-1">
          {(id) => <Input id={id} type="datetime-local" value={dateTime} onChange={(e) => setDateTime(e.target.value)} className="h-10 font-mono" />}
        </Field>
        <Field label="In time zone" className="min-w-[240px] flex-1">
          {(id) => (
            <Select id={id} value={zone} onChange={(e) => setZone(e.target.value)}>
              {zones.map((entry) => (
                <option value={entry} key={entry}>
                  {entry}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {valid && <CopyButton text={new Date(timestamp).toISOString()} label="Copy UTC ISO" />}
      </div>
      <ul className="flex flex-col gap-3">
        {row(zone, true)}
        {watchlist.filter((entry) => entry !== zone).map((entry) => row(entry))}
      </ul>
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Add a time zone" className="min-w-[240px]">
          {(id) => (
            <Select id={id} value={candidate} onChange={(e) => setCandidate(e.target.value)}>
              {zones.map((entry) => (
                <option value={entry} key={entry}>
                  {entry}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Button icon={Plus} onClick={() => !watchlist.includes(candidate) && setWatchlist((list) => [...list, candidate])}>
          Add
        </Button>
      </div>
      <p className="text-xs text-secondary">Daylight-saving rules come from this browser's time zone database.</p>
    </ToolPage>
  );
}
