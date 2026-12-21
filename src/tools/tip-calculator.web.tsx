"use client";

import { useMemo, useState } from "react";
import { CalcLayout, NumField, ResultCard, ResultGrid, money, num } from "@/components/tool/kit/calc";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { Field } from "@/components/tool/kit/inputs";
import { Switch } from "@/components/tool/kit/switch";
import { Toggle, ToggleGroup } from "@/components/ui/toggle";
import { tip as calcTip } from "@/lib/utilities/helpers";

const PRESETS = [10, 15, 18, 20, 25];

export default function TipCalculator() {
  const [bill, setBill] = useState("64.50");
  const [percent, setPercent] = useState("18");
  const [people, setPeople] = useState("2");
  const [roundUp, setRoundUp] = useState(false);

  const result = useMemo(() => {
    const amount = num(bill);
    const rate = num(percent);
    const count = Math.max(1, Math.round(num(people) || 1));
    if (!Number.isFinite(amount) || !Number.isFinite(rate)) return null;
    return { ...calcTip(amount, rate, count, roundUp), people: count };
  }, [bill, percent, people, roundUp]);

  useToolStatus(result ? `${money(result.perPerson)} per person` : "Enter the bill");

  return (
    <CalcLayout
      inputs={
        <>
          <NumField label="Bill amount" value={bill} onChange={setBill} />
          <Field label="Tip">
            <ToggleGroup
              aria-label="Tip presets"
              className="flex-wrap gap-2"
              value={PRESETS.includes(num(percent)) ? [String(num(percent))] : []}
              onValueChange={(next) => {
                if (next[0]) setPercent(next[0]);
              }}
            >
              {PRESETS.map((preset) => (
                <Toggle key={preset} value={String(preset)} variant="solid" size="xs" className="rounded-full">
                  {preset}%
                </Toggle>
              ))}
            </ToggleGroup>
          </Field>
          <NumField label="Custom tip" value={percent} onChange={setPercent} suffix="%" />
          <NumField label="People" value={people} onChange={setPeople} />
          <Switch label="Round each share up to a whole amount" checked={roundUp} onChange={setRoundUp} />
        </>
      }
      results={
        <>
          <ResultCard
            primary
            label={result && result.people > 1 ? "Each person pays" : "Total"}
            value={result ? money(result.people > 1 ? result.perPerson : result.total) : "-"}
            copy={result ? (result.people > 1 ? result.perPerson : result.total).toFixed(2) : undefined}
          />
          <ResultGrid>
            <ResultCard label="Tip" value={result ? money(result.tip) : "-"} />
            <ResultCard label="Total with tip" value={result ? money(result.total) : "-"} />
          </ResultGrid>
        </>
      }
    />
  );
}
