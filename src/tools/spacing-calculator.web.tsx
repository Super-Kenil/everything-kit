"use client";

import { useMemo, useState } from "react";
import { CopyButton } from "@/components/tool/kit/buttons";
import { fmt, num } from "@/components/tool/kit/calc";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { MiniTable } from "@/components/tool/kit/display";
import { Field, Input } from "@/components/tool/kit/inputs";
import { NumberInput } from "@/components/tool/kit/number-input";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { ToolPage } from "@/components/tool/kit/tool-page";

const TAILWIND_SCALE = [0, 0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24, 32, 40, 48, 64];

export default function SpacingCalculator() {
  const [rootPx, setRootPx] = useState(16);
  const [pxInput, setPxInput] = useState("24");
  const [remInput, setRemInput] = useState("1.5");
  const [scaleMode, setScaleMode] = useState<"linear" | "geometric" | "tailwind">("linear");
  const [baseUnit, setBaseUnit] = useState(8);
  const [steps, setSteps] = useState(10);
  const [ratio, setRatio] = useState(1.5);
  const [prefix, setPrefix] = useState("space");

  const tokens = useMemo(() => {
    if (scaleMode === "tailwind") {
      return TAILWIND_SCALE.map((n) => ({
        name: String(n).replace(".", "_"),
        px: 4 * n,
      }));
    }
    if (scaleMode === "linear") {
      return Array.from({ length: steps }, (_, idx) => ({
        name: String(idx + 1),
        px: baseUnit * (idx + 1),
      }));
    }
    return Array.from({ length: steps }, (_, idx) => ({
      name: String(idx + 1),
      px: Math.round(baseUnit * Math.pow(ratio, idx)),
    }));
  }, [scaleMode, baseUnit, steps, ratio]);

  const tokenPrefix = prefix || "space";
  const css = `:root {\n${tokens
    .map((t) => `  --${tokenPrefix}-${t.name}: ${fmt(t.px / rootPx, 4)}rem; /* ${t.px}px */`)
    .join("\n")}\n}`;

  useToolStatus(`${tokens.length} spacing tokens · root ${rootPx}px`);

  return (
    <ToolPage wide>
      <section className="card grid gap-4 p-5 md:grid-cols-3">
        <Field label="Root font size">
          {(id) => <NumberInput id={id} value={rootPx} min={1} max={64} onChange={setRootPx} suffix="px" />}
        </Field>
        <Field label="Pixels">
          {(id) => (
            <Input
              id={id}
              inputMode="decimal"
              value={pxInput}
              onChange={(e) => {
                setPxInput(e.target.value);
                const v = num(e.target.value);
                if (Number.isFinite(v)) setRemInput(fmt(v / rootPx, 4));
              }}
              className="h-10 font-mono text-[16px]"
            />
          )}
        </Field>
        <Field label="Rem">
          {(id) => (
            <Input
              id={id}
              inputMode="decimal"
              value={remInput}
              onChange={(e) => {
                setRemInput(e.target.value);
                const v = num(e.target.value);
                if (Number.isFinite(v)) setPxInput(fmt(v * rootPx, 3));
              }}
              className="h-10 font-mono text-[16px]"
            />
          )}
        </Field>
      </section>

      <section className="card flex flex-wrap items-end gap-4 p-5">
        <Field label="Scale">
          <SegmentedControl
            label="Scale"
            value={scaleMode}
            onChange={setScaleMode}
            options={[
              { value: "linear", label: "Linear" },
              { value: "geometric", label: "Geometric" },
              { value: "tailwind", label: "Tailwind" },
            ]}
          />
        </Field>
        {scaleMode !== "tailwind" && (
          <>
            <Field label="Base unit">
              {(id) => (
                <NumberInput id={id} value={baseUnit} min={1} max={64} onChange={setBaseUnit} suffix="px" className="w-24" />
              )}
            </Field>
            <Field label="Steps">
              {(id) => <NumberInput id={id} value={steps} min={2} max={24} onChange={setSteps} className="w-20" />}
            </Field>
          </>
        )}
        {scaleMode === "geometric" && (
          <Field label="Ratio">
            {(id) => (
              <NumberInput id={id} value={ratio} min={1.05} max={3} step={0.05} onChange={setRatio} className="w-24" />
            )}
          </Field>
        )}
        <Field label="Token prefix">
          {(id) => (
            <Input
              id={id}
              value={prefix}
              onChange={(e) => setPrefix(e.target.value.replace(/[^\w-]/g, ""))}
              className="w-28 font-mono"
            />
          )}
        </Field>
        <span className="ml-auto">
          <CopyButton text={css} label="Copy CSS" />
        </span>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <MiniTable
          caption="Spacing scale"
          columns={["Token", "px", "rem", "Preview"]}
          numeric={[1, 2]}
          rows={tokens.map((t) => [
            <code key="t" className="font-mono text-xs">
              --{tokenPrefix}-{t.name}
            </code>,
            String(t.px),
            fmt(t.px / rootPx, 4),
            <span key="p" className="block h-3 border border-border bg-cat" style={{ width: Math.min(240, t.px) }} />,
          ])}
          maxHeight={560}
        />
        <pre className="card overflow-auto p-4 font-mono text-[12px] leading-relaxed">{css}</pre>
      </div>
    </ToolPage>
  );
}
