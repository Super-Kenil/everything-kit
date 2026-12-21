"use client";

import { useMemo, useState } from "react";
import { CalcLayout, NumField, ResultCard, ResultGrid, fmt, money, num } from "@/components/tool/kit/calc";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { Field, Input, Textarea } from "@/components/tool/kit/inputs";
import { Select } from "@/components/tool/kit/select";
import { DESIGN_FORMULAS, parseList, type FormulaResultItem } from "@/lib/design/formulas";
import { presetString, type ToolPreset } from "@/lib/design/helpers";
import type { Tool } from "@/lib/registry";

function formatResultValue(item: FormulaResultItem): string {
  const val = item.value;
  if (typeof val === "string") return val;
  if (!Number.isFinite(val)) return "-";
  switch (item.format) {
    case "money":
      return money(val);
    case "percent":
      return `${fmt(val, 2)}%`;
    case "int":
      return Math.round(val).toLocaleString();
    case "multiple":
      return `${fmt(val, 2)}×`;
    default:
      return fmt(val, 6);
  }
}

export default function FormulaCalculator({ preset, tool }: { preset?: ToolPreset; tool?: Tool }) {
  const formulaId = presetString(preset, "formula", Object.keys(DESIGN_FORMULAS)) ?? "px-rem";
  const spec = DESIGN_FORMULAS[formulaId];

  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(spec.inputs.map((inp) => [inp.key, inp.default]))
  );

  const computed = useMemo(() => {
    const args: Record<string, string | number | number[]> = {};
    for (const inp of spec.inputs) {
      const raw = values[inp.key] ?? "";
      args[inp.key] =
        inp.type === "list"
          ? parseList(raw)
          : inp.type === "select" || inp.type === "text"
            ? raw
            : num(raw);
    }
    return spec.compute(args);
  }, [spec, values]);

  const errorText = typeof computed === "string" ? computed : null;
  const rows = typeof computed === "string" ? [] : computed;

  useToolStatus(
    errorText
      ? { text: errorText, tone: "error" }
      : rows[0]
        ? `${rows[0].label}: ${formatResultValue(rows[0])}`
        : ""
  );

  const setVal = (key: string, v: string) => setValues((prev) => ({ ...prev, [key]: v }));
  const [first, ...rest] = rows;

  return (
    <CalcLayout
      inputs={
        <>
          {spec.inputs.map((inp) => {
            if (inp.type === "select") {
              return (
                <Field key={inp.key} label={inp.label}>
                  {(id) => (
                    <Select
                      id={id}
                      value={values[inp.key]}
                      onChange={(e) => setVal(inp.key, e.target.value)}
                    >
                      {inp.options.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
              );
            }
            if (inp.type === "list") {
              return (
                <Field key={inp.key} label={inp.label} hint={inp.hint}>
                  {(id) => (
                    <Textarea
                      id={id}
                      rows={3}
                      mono
                      value={values[inp.key]}
                      onChange={(e) => setVal(inp.key, e.target.value)}
                    />
                  )}
                </Field>
              );
            }
            if (inp.type === "text") {
              return (
                <Field key={inp.key} label={inp.label} hint={inp.hint}>
                  {(id) => (
                    <Input
                      id={id}
                      value={values[inp.key]}
                      onChange={(e) => setVal(inp.key, e.target.value)}
                      className="h-10 font-mono text-[15px]"
                    />
                  )}
                </Field>
              );
            }
            return (
              <NumField
                key={inp.key}
                label={inp.label}
                value={values[inp.key]}
                onChange={(v) => setVal(inp.key, v)}
                prefix={inp.prefix}
                suffix={inp.suffix}
                hint={inp.hint}
              />
            );
          })}
          {spec.explain && (
            <p className="border-t border-border pt-3 font-mono text-[12px] font-semibold">
              {spec.explain}
            </p>
          )}
        </>
      }
      results={
        errorText ? (
          <div className="card p-5" role="alert">
            <span className="label">{tool?.name ?? "Result"}</span>
            <p className="mt-2 text-[16px] font-bold">{errorText}</p>
          </div>
        ) : (
          <>
            {first && (
              <ResultCard
                primary
                label={first.label}
                value={formatResultValue(first)}
                sub={first.sub}
                copy={typeof first.value === "number" ? String(first.value) : first.value}
              />
            )}
            {rest.length > 0 && (
              <ResultGrid>
                {rest.map((item) => (
                  <ResultCard
                    key={item.label}
                    label={item.label}
                    value={formatResultValue(item)}
                    sub={item.sub}
                    copy={typeof item.value === "number" ? String(item.value) : item.value}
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
