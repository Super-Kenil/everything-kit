"use client";

import { useMemo, useState } from "react";
import { CalcLayout, NumField, ResultCard, ResultGrid, fmt, money, num } from "@/components/tool/kit/calc";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { Field, Input, Textarea } from "@/components/tool/kit/inputs";
import { Select } from "@/components/tool/kit/select";
import { presetString, type ToolPreset } from "@/lib/design/helpers";
import { FORMULAS, parseList, type FormulaResult } from "@/lib/utilities/formulas";
import type { Tool } from "@/lib/registry";

function display(result: FormulaResult) {
  const value = result.value;
  if (typeof value === "string") return value;
  if (!Number.isFinite(value)) return "-";
  switch (result.format) {
    case "money":
      return money(value);
    case "percent":
      return `${fmt(value, 2)}%`;
    case "int":
      return Math.round(value).toLocaleString();
    case "multiple":
      return `${fmt(value, 2)}×`;
    default:
      return fmt(value, 6);
  }
}

export default function FormulaTools({ preset, tool }: { preset?: ToolPreset; tool?: Tool }) {
  const formula = FORMULAS[presetString(preset, "formula") ?? ""] ?? FORMULAS["simple-interest"];
  const [raw, setRaw] = useState<Record<string, string>>(() => Object.fromEntries(formula.inputs.map((input) => [input.key, input.default])));

  const output = useMemo(() => {
    const values: Record<string, number | number[] | string> = {};
    for (const input of formula.inputs) {
      const value = raw[input.key] ?? "";
      values[input.key] = input.type === "list" ? parseList(value) : input.type === "select" || input.type === "text" ? value : num(value);
    }
    return formula.compute(values);
  }, [formula, raw]);

  const error = typeof output === "string" ? output : null;
  const results = typeof output === "string" ? [] : output;

  useToolStatus(error ? { text: error, tone: "error" } : results[0] ? `${results[0].label}: ${display(results[0])}` : "");

  const set = (key: string, value: string) => setRaw((current) => ({ ...current, [key]: value }));
  const [primary, ...rest] = results;

  return (
    <CalcLayout
      inputs={
        <>
          {formula.inputs.map((input) =>
            input.type === "select" ? (
              <Field label={input.label} key={input.key}>
                {(id) => (
                  <Select id={id} value={raw[input.key]} onChange={(e) => set(input.key, e.target.value)}>
                    {input.options!.map((option) => (
                      <option value={option.value} key={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            ) : input.type === "list" ? (
              <Field label={input.label} hint={input.hint} key={input.key}>
                {(id) => <Textarea id={id} rows={3} mono value={raw[input.key]} onChange={(e) => set(input.key, e.target.value)} />}
              </Field>
            ) : input.type === "text" ? (
              <Field label={input.label} hint={input.hint} key={input.key}>
                {(id) => <Input id={id} value={raw[input.key]} onChange={(e) => set(input.key, e.target.value)} className="h-10 font-mono text-[15px]" />}
              </Field>
            ) : (
              <NumField label={input.label} value={raw[input.key]} onChange={(value) => set(input.key, value)} prefix={input.prefix} suffix={input.suffix} hint={input.hint} key={input.key} />
            ),
          )}
          {formula.explain && <p className="border-t border-border pt-3 font-mono text-[12px] font-semibold">{formula.explain}</p>}
        </>
      }
      results={
        error ? (
          <div className="card p-5" role="alert">
            <span className="label">{tool?.name ?? "Result"}</span>
            <p className="mt-2 text-[16px] font-bold">{error}</p>
          </div>
        ) : (
          <>
            {primary && (
              <ResultCard
                primary
                label={primary.label}
                value={display(primary)}
                sub={primary.sub}
                copy={typeof primary.value === "number" ? String(primary.value) : primary.value}
              />
            )}
            {rest.length > 0 && (
              <ResultGrid>
                {rest.map((result) => (
                  <ResultCard
                    label={result.label}
                    value={display(result)}
                    sub={result.sub}
                    copy={typeof result.value === "number" ? String(result.value) : result.value}
                    key={result.label}
                  />
                ))}
              </ResultGrid>
            )}
          </>
        )
      }
    />
  );
}
