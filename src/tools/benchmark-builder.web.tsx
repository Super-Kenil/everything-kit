"use client";

import { useMemo, useState } from "react";
import { Plus, RotateCcw, Trash2 } from "lucide-react";
import { Button, CopyButton, IconButton } from "@/components/tool/kit/buttons";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { MiniTable } from "@/components/tool/kit/display";
import { Field, Input } from "@/components/tool/kit/inputs";
import { ToolPage } from "@/components/tool/kit/tool-page";

interface Suite {
  id: number;
  title: string;
  samplesText: string;
}

const DEFAULT_SUITES: Suite[] = [
  { id: 1, title: "Suite 1", samplesText: "5, 10, 7, 8" },
  { id: 2, title: "Suite 2", samplesText: "12, 15, 11, 14" },
];

function parseSamples(raw: string): number[] {
  return raw
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map(Number)
    .filter((n) => Number.isFinite(n));
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

export default function BenchmarkBuilderTool() {
  const [suites, setSuites] = useState<Suite[]>(DEFAULT_SUITES);
  const [unit, setUnit] = useState("ms");
  const [nextId, setNextId] = useState(3);

  const computedRows = useMemo(() => {
    const analyzed = suites.map((s) => {
      const nums = parseSamples(s.samplesText);
      const mean = nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
      const variance = nums.length
        ? nums.reduce((acc, v) => acc + (v - mean) ** 2, 0) / nums.length
        : 0;
      return {
        id: s.id,
        title: s.title.trim() || "Untitled",
        size: nums.length,
        mean,
        variance,
        stdDev: Math.sqrt(variance),
      };
    });

    const sorted = [...analyzed].sort((a, b) => a.mean - b.mean);
    const bestMean = sorted[0]?.mean ?? 0;
    const cleanUnit = unit.trim();

    return sorted.map((row, idx) => {
      const delta = row.mean - bestMean;
      const ratio = bestMean === 0 ? "∞" : String(round3(row.mean / bestMean));
      const cmp =
        idx !== 0 && bestMean !== row.mean
          ? ` (+${round3(delta)}${cleanUnit} · x${ratio})`
          : "";
      return {
        position: idx + 1,
        title: row.title,
        size: row.size,
        mean: `${round3(row.mean)}${cleanUnit}${cmp}`,
        stdDev: `${round3(row.stdDev)}${cleanUnit}`,
        variance: `${round3(row.variance)}${cleanUnit ? `${cleanUnit}²` : ""}`,
      };
    });
  }, [suites, unit]);

  const markdownTable = useMemo(() => {
    const lines = [
      "| Position | Suite | Samples | Mean | Std Dev | Variance |",
      "| --- | --- | --- | --- | --- | --- |",
      ...computedRows.map(
        (r) => `| ${r.position} | ${r.title} | ${r.size} | ${r.mean} | ${r.stdDev} | ${r.variance} |`,
      ),
    ];
    return lines.join("\n");
  }, [computedRows]);

  const bulletList = useMemo(
    () =>
      computedRows
        .map(
          (r) =>
            `- ${r.title} (#${r.position})\n  - Samples: ${r.size}\n  - Mean: ${r.mean}\n  - Std Dev: ${r.stdDev}\n  - Variance: ${r.variance}`,
        )
        .join("\n"),
    [computedRows],
  );

  useToolStatus(`Comparing ${suites.length} benchmark suite${suites.length === 1 ? "" : "s"}`);

  return (
    <ToolPage wide>
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Measurement unit" className="w-40">
          {(id) => (
            <Input
              id={id}
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="ms"
              className="font-mono"
            />
          )}
        </Field>
        <Button
          icon={Plus}
          variant="primary"
          onClick={() => {
            setSuites((prev) => [
              ...prev,
              { id: nextId, title: `Suite ${prev.length + 1}`, samplesText: "" },
            ]);
            setNextId((n) => n + 1);
          }}
        >
          Add suite
        </Button>
        <Button
          icon={RotateCcw}
          onClick={() =>
            setSuites([
              { id: 1, title: "Suite 1", samplesText: "" },
              { id: 2, title: "Suite 2", samplesText: "" },
            ])
          }
        >
          Clear samples
        </Button>
        <div className="ml-auto flex flex-wrap gap-2">
          <CopyButton text={markdownTable} label="Copy Markdown" />
          <CopyButton text={bulletList} label="Copy bullet list" />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {suites.map((suite) => (
          <section key={suite.id} className="card flex flex-col gap-3 p-4">
            <div className="flex items-center gap-2">
              <Input
                aria-label="Suite name"
                value={suite.title}
                onChange={(e) =>
                  setSuites((prev) =>
                    prev.map((s) => (s.id === suite.id ? { ...s, title: e.target.value } : s)),
                  )
                }
                placeholder="Suite name…"
                className="font-bold"
              />
              {suites.length > 1 && (
                <IconButton
                  icon={Trash2}
                  label={`Delete ${suite.title}`}
                  size="sm"
                  onClick={() => setSuites((prev) => prev.filter((s) => s.id !== suite.id))}
                />
              )}
            </div>
            <Field label="Sample values (comma, space, or newline separated)">
              {(id) => (
                <Input
                  id={id}
                  value={suite.samplesText}
                  onChange={(e) =>
                    setSuites((prev) =>
                      prev.map((s) =>
                        s.id === suite.id ? { ...s, samplesText: e.target.value } : s,
                      ),
                    )
                  }
                  placeholder="e.g. 5, 10, 7.5, 8"
                  className="font-mono"
                />
              )}
            </Field>
          </section>
        ))}
      </div>

      <MiniTable
        caption="Benchmark comparison results"
        columns={["Pos", "Suite", "Samples", "Mean", "Std Dev", "Variance"]}
        numeric={[0, 2]}
        rows={computedRows.map((r) => [
          `#${r.position}`,
          <strong key={r.title}>{r.title}</strong>,
          String(r.size),
          <code key="m" className="font-mono font-bold">{r.mean}</code>,
          <code key="sd" className="font-mono">{r.stdDev}</code>,
          <code key="v" className="font-mono">{r.variance}</code>,
        ])}
      />
    </ToolPage>
  );
}
