"use client";

import { useMemo, useState } from "react";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { Input } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { cn } from "@/lib/utils";
import { HTTP_STATUS, STATUS_CLASS } from "@/lib/dev/http-ref";

const CLASS_BG: Record<number, string> = {
  1: "border-border bg-secondary text-secondary-foreground",
  2: "border-success/30 bg-success-muted text-success",
  3: "border-warning/30 bg-[var(--warning-soft)] text-[var(--color-warning)]",
  4: "border-warning/40 bg-[var(--warning-soft)] text-[var(--color-warning)]",
  5: "border-destructive/40 bg-danger-muted text-destructive",
};

export default function HttpStatusTool() {
  const [query, setQuery] = useState("");
  const [filterClass, setFilterClass] = useState("all");

  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return HTTP_STATUS.filter(
      (item) =>
        (filterClass === "all" || String(item.code)[0] === filterClass) &&
        (!needle ||
          String(item.code).startsWith(needle) ||
          item.name.toLowerCase().includes(needle) ||
          item.description.toLowerCase().includes(needle)),
    );
  }, [query, filterClass]);

  useToolStatus(`${matches.length} status codes`);

  return (
    <ToolPage wide>
      <div className="flex flex-wrap items-center gap-3">
        <Input
          aria-label="Search status codes"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search: 404, redirect, rate limit…"
          className="h-10 max-w-sm flex-1 text-[15px]"
          autoFocus
        />
        <SegmentedControl
          label="Class"
          value={filterClass}
          onChange={setFilterClass}
          options={[{ value: "all", label: "All" }, ...[1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: `${n}xx` }))]}
        />
      </div>
      {[1, 2, 3, 4, 5].map((cls) => {
        const list = matches.filter((item) => Math.floor(item.code / 100) === cls);
        if (!list.length) return null;
        return (
          <section key={cls} aria-labelledby={`cls-${cls}`}>
            <h2 id={`cls-${cls}`} className="label mb-2">
              {cls}xx · {STATUS_CLASS[cls]}
            </h2>
            <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {list.map((item) => (
                <li key={item.code} className="card flex gap-3 p-4">
                  <span
                    className={cn(
                      "flex h-11 w-16 shrink-0 items-center justify-center rounded-md border font-mono text-lg font-bold",
                      CLASS_BG[cls],
                    )}
                  >
                    {item.code}
                  </span>
                  <div className="min-w-0">
                    <p className="font-bold">{item.name}</p>
                    <p className="mt-0.5 text-[13px] leading-snug text-secondary">{item.description}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {!matches.length && <p className="text-sm text-secondary">No status codes match “{query}”.</p>}
    </ToolPage>
  );
}
