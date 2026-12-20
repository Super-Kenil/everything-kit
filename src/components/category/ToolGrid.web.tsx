"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Toggle } from "@/components/ui/toggle";
import { ToolTile } from "@/components/ui/cards";
import { getTool } from "@/lib/registry";

export function ToolGrid({ slugs, label }: { slugs: string[]; label: string }) {
  const [q, setQ] = useState("");
  const [liveOnly, setLiveOnly] = useState(false);
  const all = useMemo(() => slugs.map((s) => getTool(s)).filter((t) => !!t), [slugs]);
  const list = all.filter((t) => {
    if (liveOnly && !t.live) return false;
    if (!q.trim()) return true;
    const s = `${t.name} ${t.desc}`.toLowerCase();
    return q.toLowerCase().split(/\s+/).every((w) => s.includes(w));
  });

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center gap-2.5">
        <div className="relative min-w-[220px] flex-1 sm:max-w-[340px]">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            aria-label={`Filter ${all.length} ${label} tools`}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={`Filter ${all.length} ${label} tools`}
            className="h-9 pl-9"
          />
        </div>
        <Toggle
          variant="solid"
          size="sm"
          pressed={liveOnly}
          onPressedChange={setLiveOnly}
          className="h-9 gap-1.5 rounded-md px-3"
        >
          <span>Available now</span>
          <span className="font-mono text-[11px] opacity-80">{all.filter((t) => t.live).length}</span>
        </Toggle>
        <span className="ml-auto font-mono text-xs text-muted-foreground tabular-nums">
          {list.length} / {all.length}
        </span>
      </div>
      {list.length ? (
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {list.map((t) => (
            <ToolTile key={t.slug} tool={t} />
          ))}
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-border bg-muted/40 p-10 text-center text-sm text-muted-foreground">
          No tools match “{q}”.
        </div>
      )}
    </>
  );
}
