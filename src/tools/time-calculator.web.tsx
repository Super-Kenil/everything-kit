"use client";

import { useMemo, useState } from "react";
import { Plus, X } from "lucide-react";
import { Button, IconButton } from "@/components/tool/kit/buttons";
import { CalcLayout, ResultCard, ResultGrid, fmt } from "@/components/tool/kit/calc";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { Input } from "@/components/tool/kit/inputs";
import { Button as ShadcnButton } from "@/components/ui/button";
import { formatHms, parseDuration } from "@/lib/utilities/helpers";

type Entry = { sign: 1 | -1; text: string };

export default function TimeCalculator() {
  const [entries, setEntries] = useState<Entry[]>([
    { sign: 1, text: "1:45:00" },
    { sign: 1, text: "2h 20m" },
    { sign: -1, text: "35m" },
  ]);

  const result = useMemo(() => {
    let total = 0;
    let bad = 0;
    for (const entry of entries) {
      const seconds = parseDuration(entry.text);
      if (entry.text.trim() && !Number.isFinite(seconds)) bad++;
      else if (Number.isFinite(seconds)) total += entry.sign * seconds;
    }
    return { total, bad };
  }, [entries]);

  useToolStatus(result.bad ? `${result.bad} entr${result.bad === 1 ? "y" : "ies"} couldn’t be read` : `Total ${formatHms(result.total)}`);

  const update = (index: number, patch: Partial<Entry>) =>
    setEntries((list) => list.map((entry, i) => (i === index ? { ...entry, ...patch } : entry)));

  return (
    <CalcLayout
      inputs={
        <>
          <p className="text-xs text-secondary">
            Enter durations as 1:30:00, 1:30 (min:sec), 1h 30m 10s, 2d, or a plain number of minutes.
          </p>
          <ul className="flex flex-col gap-2">
            {entries.map((entry, index) => {
              const valid = !entry.text.trim() || Number.isFinite(parseDuration(entry.text));
              return (
                <li className="flex items-center gap-2" key={index}>
                  <ShadcnButton
                    type="button"
                    variant={entry.sign === -1 ? "default" : "outline"}
                    size="sm"
                    onClick={() => update(index, { sign: entry.sign === 1 ? -1 : 1 })}
                    aria-label={entry.sign === 1 ? "Add (click to subtract)" : "Subtract (click to add)"}
                    className="w-10 rounded-full font-mono text-base"
                  >
                    {entry.sign === 1 ? "+" : "−"}
                  </ShadcnButton>
                  <Input
                    aria-label={`Duration ${index + 1}`}
                    value={entry.text}
                    onChange={(e) => update(index, { text: e.target.value })}
                    aria-invalid={!valid}
                    className="h-10 flex-1 font-mono text-[15px]"
                  />
                  <IconButton
                    icon={X}
                    label="Remove"
                    onClick={() => setEntries((list) => list.filter((_, i) => i !== index))}
                    disabled={entries.length <= 1}
                  />
                </li>
              );
            })}
          </ul>
          <Button size="sm" variant="ghost" icon={Plus} className="self-start" onClick={() => setEntries((list) => [...list, { sign: 1, text: "" }])}>
            Add duration
          </Button>
        </>
      }
      results={
        <>
          <ResultCard primary label="Total" value={formatHms(result.total)} copy={formatHms(result.total)} sub="hours : minutes : seconds" />
          <ResultGrid>
            <ResultCard label="In hours" value={fmt(result.total / 3600, 4)} />
            <ResultCard label="In minutes" value={fmt(result.total / 60, 2)} />
            <ResultCard label="In seconds" value={fmt(result.total, 0)} />
            <ResultCard label="In days" value={fmt(result.total / 86400, 4)} />
          </ResultGrid>
        </>
      }
    />
  );
}
