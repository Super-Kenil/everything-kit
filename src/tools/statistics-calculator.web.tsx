"use client";

import { useMemo, useState } from "react";
import { CalcLayout, ResultCard, ResultGrid, fmt } from "@/components/tool/kit/calc";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { useTextHandoff } from "@/components/tool/kit/files";
import { Field, Textarea } from "@/components/tool/kit/inputs";

const parseList = (text: string) =>
  text
    .split(/[\s,;]+/)
    .map((entry) => Number(entry.replace(/[$,]/g, "")))
    .filter((value) => Number.isFinite(value));

const percentile = (sorted: number[], p: number) => {
  if (!sorted.length) return NaN;
  const rank = (sorted.length - 1) * (p / 100);
  const below = Math.floor(rank);
  const above = Math.ceil(rank);
  return sorted[below] + (sorted[above] - sorted[below]) * (rank - below);
};

function analyze(values: number[]) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const count = sorted.length;
  const sum = sorted.reduce((total, value) => total + value, 0);
  const mean = sum / count;
  const squared = sorted.reduce((total, value) => total + (value - mean) ** 2, 0);
  const frequencies = new Map<number, number>();
  for (const value of sorted) frequencies.set(value, (frequencies.get(value) ?? 0) + 1);
  const top = Math.max(...frequencies.values());
  const modes = top > 1 ? [...frequencies].filter(([, hits]) => hits === top).map(([value]) => value) : [];
  const q1 = percentile(sorted, 25);
  const q3 = percentile(sorted, 75);
  const iqr = q3 - q1;
  const stdDev = Math.sqrt(squared / count);
  const positive = sorted.every((value) => value > 0);
  return {
    count,
    sum,
    mean,
    median: percentile(sorted, 50),
    modes,
    min: sorted[0],
    max: sorted[count - 1],
    range: sorted[count - 1] - sorted[0],
    variance: squared / count,
    sampleVariance: count > 1 ? squared / (count - 1) : NaN,
    stdDev,
    sampleStdDev: count > 1 ? Math.sqrt(squared / (count - 1)) : NaN,
    q1,
    q3,
    iqr,
    geometricMean: positive ? Math.exp(sorted.reduce((total, value) => total + Math.log(value), 0) / count) : null,
    harmonicMean: positive ? count / sorted.reduce((total, value) => total + 1 / value, 0) : null,
    skewness: stdDev ? sorted.reduce((total, value) => total + ((value - mean) / stdDev) ** 3, 0) / count : 0,
    outliers: sorted.filter((value) => value < q1 - 1.5 * iqr || value > q3 + 1.5 * iqr),
    coefficientOfVariation: mean ? stdDev / Math.abs(mean) : NaN,
  };
}

function histogram(values: number[]) {
  if (!values.length) return [];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const bins = Math.max(1, Math.min(30, Math.ceil(Math.log2(values.length) + 1)));
  if (min === max) return [{ from: min, to: max, count: values.length }];
  const width = (max - min) / bins;
  const buckets = Array.from({ length: bins }, (_, index) => ({ from: min + index * width, to: min + (index + 1) * width, count: 0 }));
  for (const value of values) buckets[Math.min(bins - 1, Math.floor((value - min) / width))].count++;
  return buckets;
}

export default function StatisticsCalculator() {
  const [input, setInput] = useState("23, 29, 20, 32, 23, 21, 33, 25, 27, 23, 31, 26, 24, 88");
  useTextHandoff((text) => setInput(text));

  const values = useMemo(() => parseList(input), [input]);
  const stats = useMemo(() => analyze(values), [values]);
  const buckets = useMemo(() => histogram(values), [values]);
  const sorted = useMemo(() => [...values].sort((a, b) => a - b), [values]);
  const peak = Math.max(1, ...buckets.map((bucket) => bucket.count));

  useToolStatus(stats ? `${stats.count} values · mean ${fmt(stats.mean)} · median ${fmt(stats.median)}` : { text: "Enter some numbers", tone: "error" });

  const show = (value: number | null) => (value !== null && Number.isFinite(value) ? fmt(value, 6) : "-");

  return (
    <CalcLayout
      inputs={
        <Field label="Numbers" hint="Separate with commas, spaces or new lines, paste a spreadsheet column">
          {(id) => <Textarea id={id} rows={10} mono value={input} onChange={(e) => setInput(e.target.value)} />}
        </Field>
      }
      results={
        stats && (
          <>
            <ResultGrid>
              <ResultCard primary label="Mean" value={show(stats.mean)} copy={String(stats.mean)} />
              <ResultCard primary label="Median" value={show(stats.median)} copy={String(stats.median)} />
            </ResultGrid>
            <ResultGrid>
              <ResultCard label="Mode" value={stats.modes.length ? stats.modes.map((value) => fmt(value)).join(", ") : "No repeats"} />
              <ResultCard label="Count · Sum" value={`${stats.count} · ${show(stats.sum)}`} />
              <ResultCard label="Min · Max" value={`${show(stats.min)} · ${show(stats.max)}`} sub={`Range ${show(stats.range)}`} />
              <ResultCard label="Standard deviation" value={show(stats.sampleStdDev)} sub={`Population ${show(stats.stdDev)}`} copy={String(stats.sampleStdDev)} />
              <ResultCard label="Variance" value={show(stats.sampleVariance)} sub={`Population ${show(stats.variance)}`} />
              <ResultCard label="Quartiles" value={`${show(stats.q1)} · ${show(stats.q3)}`} sub={`IQR ${show(stats.iqr)}`} />
              <ResultCard label="Percentiles" value={`P10 ${fmt(percentile(sorted, 10))} · P90 ${fmt(percentile(sorted, 90))}`} sub={`P95 ${fmt(percentile(sorted, 95))} · P99 ${fmt(percentile(sorted, 99))}`} />
              <ResultCard label="Outliers (1.5 × IQR)" value={stats.outliers.length ? stats.outliers.map((value) => fmt(value)).join(", ") : "None"} />
              <ResultCard label="Geometric · Harmonic mean" value={`${show(stats.geometricMean)} · ${show(stats.harmonicMean)}`} sub={stats.geometricMean === null ? "Need all values > 0" : undefined} />
              <ResultCard label="Skewness · CV" value={`${fmt(stats.skewness, 3)} · ${fmt(100 * stats.coefficientOfVariation, 1)}%`} />
            </ResultGrid>
            <section className="card p-4" aria-label="Frequency distribution">
              <span className="label">Distribution</span>
              <div className="mt-3 flex h-36 items-end gap-1">
                {buckets.map((bucket, index) => (
                  <div className="flex h-full flex-1 flex-col justify-end" title={`${fmt(bucket.from)}–${fmt(bucket.to)}: ${bucket.count}`} key={index}>
                    <div className="rounded-t-[2px] border border-border bg-cat" style={{ height: `${(bucket.count / peak) * 100}%`, minHeight: bucket.count ? 4 : 0 }} />
                  </div>
                ))}
              </div>
              <div className="mt-1 flex justify-between font-mono text-[11px]">
                <span>{fmt(stats.min)}</span>
                <span>{fmt(stats.max)}</span>
              </div>
            </section>
          </>
        )
      }
    />
  );
}
