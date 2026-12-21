"use client";

import { useMemo, useState } from "react";
import { CalcLayout, NumField, ResultCard, ResultGrid, money, num } from "@/components/tool/kit/calc";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { MiniTable } from "@/components/tool/kit/display";
import { Field } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { compoundInterest } from "@/lib/utilities/helpers";

const FREQUENCIES = [
  { value: "1", label: "Yearly" },
  { value: "4", label: "Quarterly" },
  { value: "12", label: "Monthly" },
  { value: "365", label: "Daily" },
];

export default function CompoundInterestCalculator() {
  const [principal, setPrincipal] = useState("10000");
  const [rate, setRate] = useState("7");
  const [years, setYears] = useState("20");
  const [monthly, setMonthly] = useState("200");
  const [periodsPerYear, setPeriodsPerYear] = useState("12");

  const result = useMemo(() => {
    const start = num(principal);
    const annualRate = num(rate);
    const duration = num(years);
    const contribution = num(monthly) || 0;
    if (![start, annualRate, duration].every(Number.isFinite) || duration <= 0 || duration > 100) return null;
    return compoundInterest({
      principal: start,
      rate: annualRate,
      years: duration,
      periodsPerYear: Number(periodsPerYear),
      monthly: contribution,
    });
  }, [principal, rate, years, monthly, periodsPerYear]);

  useToolStatus(result ? `Final balance ${money(result.final)}` : "Enter amounts to calculate");

  const multiple = result && result.contributed > 0 ? result.final / result.contributed : 0;
  const peak = result?.rows[result.rows.length - 1]?.balance || 1;

  return (
    <CalcLayout
      inputs={
        <>
          <NumField label="Starting amount" value={principal} onChange={setPrincipal} />
          <NumField label="Annual interest rate" value={rate} onChange={setRate} suffix="%" />
          <NumField label="Years" value={years} onChange={setYears} suffix="years" />
          <NumField label="Monthly contribution" value={monthly} onChange={setMonthly} />
          <Field label="Compounding">
            <SegmentedControl label="Compounding" value={periodsPerYear} onChange={setPeriodsPerYear} options={FREQUENCIES} />
          </Field>
        </>
      }
      results={
        <>
          <ResultCard
            primary
            label="Final balance"
            value={result ? money(result.final) : "-"}
            copy={result ? result.final.toFixed(2) : undefined}
            sub={result ? `${multiple.toFixed(2)}× what you put in` : undefined}
          />
          <ResultGrid>
            <ResultCard label="Total contributed" value={result ? money(result.contributed) : "-"} />
            <ResultCard label="Interest earned" value={result ? money(result.interest) : "-"} />
          </ResultGrid>
          {result && (
            <div className="card p-4" aria-hidden>
              <span className="label">Growth</span>
              <div className="mt-3 flex h-36 items-end gap-[3px]">
                {result.rows.map((row) => (
                  <div
                    className="flex h-full flex-1 flex-col justify-end"
                    title={`Year ${row.year}: ${money(row.balance)}`}
                    key={row.year}
                  >
                    <div className="bg-cat" style={{ height: `${(row.interest / peak) * 100}%` }} />
                    <div className="bg-ink" style={{ height: `${(row.contributions / peak) * 100}%` }} />
                  </div>
                ))}
              </div>
              <div className="mt-2 flex gap-4 text-2xs text-secondary">
                <span className="flex items-center gap-1.5">
                  <span className="size-2.5 bg-ink" />
                  Contributions
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="size-2.5 border border-ink bg-cat" />
                  Interest
                </span>
              </div>
            </div>
          )}
        </>
      }
      below={
        result && (
          <MiniTable
            columns={["Year", "Balance", "Contributed", "Interest"]}
            rows={result.rows.map((row) => [String(row.year), money(row.balance), money(row.contributions), money(row.interest)])}
            numeric={[0, 1, 2, 3]}
            caption="Year-by-year balance"
          />
        )
      }
    />
  );
}
