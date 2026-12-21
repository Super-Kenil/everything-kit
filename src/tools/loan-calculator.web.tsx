"use client";

import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { CalcLayout, NumField, ResultCard, ResultGrid, money, num } from "@/components/tool/kit/calc";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { MiniTable } from "@/components/tool/kit/display";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { downloadText, presetString, type ToolPreset } from "@/lib/design/helpers";
import { loan } from "@/lib/utilities/helpers";

export default function LoanCalculator({ preset }: { preset?: ToolPreset }) {
  const label = presetString(preset, "label") ?? "Monthly payment";
  const [amount, setAmount] = useState("250000");
  const [rate, setRate] = useState("6.5");
  const [term, setTerm] = useState("30");
  const [unit, setUnit] = useState("years");
  const [extra, setExtra] = useState("0");

  const result = useMemo(() => {
    const principal = num(amount);
    const annualRate = num(rate);
    const termValue = num(term);
    if (![principal, annualRate, termValue].every(Number.isFinite) || principal <= 0 || termValue <= 0) return null;
    const months = unit === "years" ? 12 * termValue : termValue;
    if (months > 1200) return null;
    return { ...loan(principal, annualRate, months, num(extra) || 0), base: loan(principal, annualRate, months), months };
  }, [amount, rate, term, unit, extra]);

  useToolStatus(result ? `${label} ${money(result.payment)}` : "Enter loan details");

  const saved = result ? result.base.totalInterest - result.totalInterest : 0;
  const csv = () =>
    result
      ? [
          "Month,Payment,Principal,Interest,Balance",
          ...result.schedule.map((row) =>
            [row.month, row.payment.toFixed(2), row.principal.toFixed(2), row.interest.toFixed(2), row.balance.toFixed(2)].join(","),
          ),
        ].join("\n")
      : "";

  return (
    <CalcLayout
      inputs={
        <>
          <NumField label="Loan amount" value={amount} onChange={setAmount} />
          <NumField label="Annual interest rate" value={rate} onChange={setRate} suffix="%" />
          <div className="grid grid-cols-[1fr_auto] items-end gap-2">
            <NumField label="Term" value={term} onChange={setTerm} />
            <SegmentedControl
              label="Term unit"
              value={unit}
              onChange={setUnit}
              options={[
                { value: "years", label: "Years" },
                { value: "months", label: "Months" },
              ]}
            />
          </div>
          <NumField label="Extra monthly payment" value={extra} onChange={setExtra} hint="Optional. Pays the loan off sooner." />
        </>
      }
      results={
        <>
          <ResultCard
            primary
            label={label === "EMI" ? "EMI (monthly installment)" : "Monthly payment"}
            value={result ? money(result.payment) : "-"}
            copy={result ? result.payment.toFixed(2) : undefined}
            sub={result && num(extra) > 0 ? `${money(result.payment + num(extra))} with the extra payment` : undefined}
          />
          <ResultGrid>
            <ResultCard label="Total interest" value={result ? money(result.totalInterest) : "-"} />
            <ResultCard label="Total paid" value={result ? money(result.totalPaid) : "-"} />
            {result && num(extra) > 0 && (
              <>
                <ResultCard
                  label="Paid off in"
                  value={`${Math.floor(result.schedule.length / 12)}y ${result.schedule.length % 12}m`}
                  sub={`instead of ${Math.floor(result.months / 12)}y ${result.months % 12}m`}
                />
                <ResultCard label="Interest saved" value={money(saved)} />
              </>
            )}
          </ResultGrid>
          {result && (
            <div className="card p-4" aria-hidden>
              <span className="label">Principal vs interest</span>
              <div className="mt-3 flex h-6 overflow-hidden border border-border">
                <div className="bg-ink" style={{ width: `${(num(amount) / result.totalPaid) * 100}%` }} />
                <div className="flex-1 bg-cat" />
              </div>
              <div className="mt-2 flex justify-between text-2xs text-secondary">
                <span>Principal {Math.round((num(amount) / result.totalPaid) * 100)}%</span>
                <span>Interest {Math.round((result.totalInterest / result.totalPaid) * 100)}%</span>
              </div>
            </div>
          )}
        </>
      }
      below={
        result && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center">
              <h2 className="label">Amortization schedule</h2>
              <Button
                size="sm"
                variant="ghost"
                icon={Download}
                className="ml-auto"
                onClick={() => downloadText(csv(), "amortization.csv", "text/csv")}
              >
                CSV
              </Button>
            </div>
            <MiniTable
              columns={["Month", "Payment", "Principal", "Interest", "Balance"]}
              rows={result.schedule.map((row) => [
                String(row.month),
                money(row.payment),
                money(row.principal),
                money(row.interest),
                money(row.balance),
              ])}
              numeric={[0, 1, 2, 3, 4]}
              caption="Amortization schedule"
            />
          </div>
        )
      }
    />
  );
}
