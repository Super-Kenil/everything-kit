"use client";

import { useState } from "react";
import { CopyButton } from "@/components/tool/kit/buttons";
import { fmt } from "@/components/tool/kit/calc";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { Input } from "@/components/tool/kit/inputs";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { pct } from "@/lib/utilities/helpers";

function ValueInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <Input
      aria-label={label}
      inputMode="decimal"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-8 w-28 text-center tabular-nums"
    />
  );
}

const toNum = (value: string) => (value.trim() === "" ? NaN : Number(value.replace(/,/g, "")));

function CalcCard({
  title,
  result,
  suffix = "",
  children,
}: {
  title: string;
  result: number;
  suffix?: string;
  children: React.ReactNode;
}) {
  const valid = Number.isFinite(result);
  return (
    <section className="card flex flex-col gap-3 p-4">
      <h2 className="label">{title}</h2>
      <div className="flex flex-wrap items-center gap-2 text-sm text-secondary">{children}</div>
      <div className="flex items-center gap-2 border-t border-subtle pt-3">
        <span className="font-mono text-xl font-bold tabular-nums text-primary" aria-live="polite">
          {valid ? `${fmt(result, 4)}${suffix}` : "-"}
        </span>
        <CopyButton
          iconOnly
          size="xs"
          label={`Copy ${title} result`}
          text={valid ? String(Number(result.toPrecision(12))) : ""}
          disabled={!valid}
        />
      </div>
    </section>
  );
}

export default function PercentageCalculator() {
  const [percent, setPercent] = useState("15");
  const [value, setValue] = useState("240");
  const [part, setPart] = useState("36");
  const [whole, setWhole] = useState("240");
  const [from, setFrom] = useState("80");
  const [to, setTo] = useState("100");
  const [base, setBase] = useState("120");
  const [delta, setDelta] = useState("20");
  const [first, setFirst] = useState("90");
  const [second, setSecond] = useState("110");
  const [cost, setCost] = useState("60");
  const [price, setPrice] = useState("100");

  useToolStatus("Results update as you type");

  return (
    <ToolPage wide>
      <div className="grid gap-3 md:grid-cols-2">
        <CalcCard title="Percent of" result={pct.of(toNum(percent), toNum(value))}>
          {"What is "}
          <ValueInput label="Percent" value={percent} onChange={setPercent} />
          {" % of "}
          <ValueInput label="Value" value={value} onChange={setValue} />
          {" ?"}
        </CalcCard>
        <CalcCard title="What percent" result={pct.whatPercent(toNum(part), toNum(whole))} suffix="%">
          <ValueInput label="Part" value={part} onChange={setPart} />
          {" is what % of "}
          <ValueInput label="Whole" value={whole} onChange={setWhole} />
          {" ?"}
        </CalcCard>
        <CalcCard title="Percentage change" result={pct.change(toNum(from), toNum(to))} suffix="%">
          {"From "}
          <ValueInput label="Original value" value={from} onChange={setFrom} />
          {" to "}
          <ValueInput label="New value" value={to} onChange={setTo} />
        </CalcCard>
        <CalcCard title="Increase / decrease" result={pct.increase(toNum(base), toNum(delta))}>
          <ValueInput label="Value" value={base} onChange={setBase} />
          {" changed by "}
          <ValueInput label="Percent (negative to decrease)" value={delta} onChange={setDelta} />
          {" %"}
        </CalcCard>
        <CalcCard title="Percentage difference" result={pct.difference(toNum(first), toNum(second))} suffix="%">
          {"Between "}
          <ValueInput label="First value" value={first} onChange={setFirst} />
          {" and "}
          <ValueInput label="Second value" value={second} onChange={setSecond} />
        </CalcCard>
        <CalcCard
          title="Margin & markup"
          result={pct.margin(toNum(cost), toNum(price))}
          suffix={`% margin · ${fmt(pct.markup(toNum(cost), toNum(price)), 2)}% markup`}
        >
          {"Cost "}
          <ValueInput label="Cost" value={cost} onChange={setCost} />
          {" price "}
          <ValueInput label="Price" value={price} onChange={setPrice} />
        </CalcCard>
      </div>
    </ToolPage>
  );
}
