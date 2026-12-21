"use client";

import { useMemo, useState } from "react";
import { CalcLayout, NumField, ResultCard, ResultGrid, fmt, money, num } from "@/components/tool/kit/calc";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { cagr } from "@/lib/utilities/helpers";

export default function CagrCalculator() {
  const [start, setStart] = useState("10000");
  const [end, setEnd] = useState("25000");
  const [years, setYears] = useState("6");

  const result = useMemo(() => {
    const rate = cagr(num(start), num(end), num(years));
    if (!Number.isFinite(rate)) return null;
    return { rate, total: num(end) / num(start) - 1, doubling: rate > 0 ? Math.log(2) / Math.log(1 + rate) : NaN };
  }, [start, end, years]);

  useToolStatus(result ? `CAGR ${(100 * result.rate).toFixed(2)}%` : "Starting value and years must be greater than zero");

  return (
    <CalcLayout
      inputs={
        <>
          <NumField label="Starting value" value={start} onChange={setStart} />
          <NumField label="Ending value" value={end} onChange={setEnd} />
          <NumField label="Period" value={years} onChange={setYears} suffix="years" />
          <p className="text-xs text-secondary">
            CAGR = (end ÷ start)^(1 ÷ years) − 1. It smooths out volatility to show the steady yearly rate that would produce the same result.
          </p>
        </>
      }
      results={
        <>
          <ResultCard primary label="Compound annual growth rate" value={result ? `${(100 * result.rate).toFixed(2)}%` : "-"} copy={result ? (100 * result.rate).toFixed(4) : undefined} />
          <ResultGrid>
            <ResultCard label="Total growth" value={result ? `${(100 * result.total).toFixed(1)}%` : "-"} sub={result ? `${money(num(end) - num(start))} gained` : undefined} />
            <ResultCard label="Doubling time" value={result && Number.isFinite(result.doubling) ? `${fmt(result.doubling, 1)} years` : "-"} sub="at this rate" />
          </ResultGrid>
        </>
      }
    />
  );
}
