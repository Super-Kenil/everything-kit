"use client";

import { useMemo, useState } from "react";
import { CopyButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { Field, Input } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { NumberInput } from "@/components/tool/kit/number-input";
import { PanelSection } from "@/components/tool/kit/panel";
import { Select } from "@/components/tool/kit/select";
import { Switch } from "@/components/tool/kit/switch";

const RATIOS = [
  { name: "Minor second", ratio: 1.067 },
  { name: "Major second", ratio: 1.125 },
  { name: "Minor third", ratio: 1.2 },
  { name: "Major third", ratio: 1.25 },
  { name: "Perfect fourth", ratio: 1.333 },
  { name: "Augmented fourth", ratio: 1.414 },
  { name: "Perfect fifth", ratio: 1.5 },
  { name: "Golden ratio", ratio: 1.618 },
];

const STEP_NAMES = ["xs", "sm", "base", "lg", "xl", "2xl", "3xl", "4xl", "5xl", "6xl"];

const FONT_STACKS = [
  { label: "System sans", value: "ui-sans-serif, -apple-system, system-ui, sans-serif" },
  { label: "System serif", value: "ui-serif, Georgia, 'Times New Roman', serif" },
  { label: "System mono", value: "ui-monospace, SFMono-Regular, Menlo, monospace" },
  { label: "Rounded", value: "ui-rounded, 'SF Pro Rounded', system-ui, sans-serif" },
];

export default function TypeScale() {
  const [basePx, setBasePx] = useState(16);
  const [ratio, setRatio] = useState(1.25);
  const [stepsAbove, setStepsAbove] = useState(6);
  const [stack, setStack] = useState(FONT_STACKS[0].value);
  const [customFont, setCustomFont] = useState("");
  const [sample, setSample] = useState("The quick brown fox jumps over the lazy dog");
  const [fluid, setFluid] = useState(false);

  const steps = useMemo(() => {
    const out: { name: string; step: number; px: number; rem: number; lineHeight: number }[] = [];
    for (let s = -2; s <= stepsAbove; s++) {
      const px = basePx * ratio ** s;
      const lh = Math.max(1.05, Math.min(1.7, 1.6 - (px - basePx) / 100));
      out.push({
        name: STEP_NAMES[s + 2] ?? `step-${s}`,
        step: s,
        px,
        rem: px / 16,
        lineHeight: Math.round(100 * lh) / 100,
      });
    }
    return out;
  }, [basePx, ratio, stepsAbove]);

  const css = useMemo(() => {
    const round3 = (n: number) => Math.round(1000 * n) / 1000;
    const minVw = 360;
    const maxVw = 1280;
    const minFactor = 0.85;
    const vars = steps.map((s) => {
      if (!fluid || s.step <= 0) return `  --text-${s.name}: ${round3(s.rem)}rem;`;
      const minPx = s.px * minFactor ** s.step;
      const slope = (s.px - minPx) / (maxVw - minVw);
      return `  --text-${s.name}: clamp(${round3(minPx / 16)}rem, ${round3((minPx - slope * minVw) / 16)}rem + ${round3(100 * slope)}vw, ${round3(s.rem)}rem);`;
    });
    const leadings = steps.map((s) => `  --leading-${s.name}: ${s.lineHeight};`);
    return `:root {\n${vars.join("\n")}\n\n${leadings.join("\n")}\n}\n`;
  }, [steps, fluid]);

  const fontFamily = customFont.trim() ? `${JSON.stringify(customFont.trim())}, ${stack}` : stack;

  useToolStatus(`Base ${basePx}px × ${ratio} · ${steps.length} steps`);

  const panel = (
    <>
      <PanelSection title="Scale">
        <Field label="Base size (px)">
          {(id) => <NumberInput id={id} value={basePx} min={8} max={40} step={0.5} onChange={setBasePx} />}
        </Field>
        <Field label="Ratio">
          {(id) => (
            <Select id={id} value={String(ratio)} onChange={(e) => setRatio(Number(e.target.value))}>
              {RATIOS.map((r) => (
                <option key={r.ratio} value={r.ratio}>
                  {r.ratio}: {r.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Steps above base">
          {(id) => (
            <NumberInput
              id={id}
              value={stepsAbove}
              min={1}
              max={7}
              onChange={(v) => setStepsAbove(Math.min(7, Math.max(1, v)))}
            />
          )}
        </Field>
        <Switch label="Fluid sizes (clamp)" checked={fluid} onChange={setFluid} />
      </PanelSection>

      <PanelSection title="Preview">
        <Field label="Font">
          {(id) => (
            <Select id={id} value={stack} onChange={(e) => setStack(e.target.value)}>
              {FONT_STACKS.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Installed font name (optional)" hint="Uses a font already installed on this device.">
          {(id) => <Input id={id} value={customFont} onChange={(e) => setCustomFont(e.target.value)} placeholder="e.g. Inter" />}
        </Field>
        <Field label="Sample text">
          {(id) => <Input id={id} value={sample} onChange={(e) => setSample(e.target.value)} />}
        </Field>
      </PanelSection>
    </>
  );

  return (
    <ToolLayout panel={panel} panelTitle="Scale">
      <ToolActions>
        <CopyButton text={css} label="Copy CSS" />
      </ToolActions>
      <div className="flex flex-col gap-6 p-5">
        <ol className="flex flex-col divide-y divide-subtle">
          {[...steps].reverse().map((s) => (
            <li key={s.name} className="grid grid-cols-[88px_minmax(0,1fr)] items-baseline gap-4 py-3">
              <div className="font-mono text-2xs text-muted">
                <div className="text-secondary">{s.name}</div>
                {s.px.toFixed(2)}px
                <br />
                {s.rem.toFixed(3)}rem
              </div>
              <p className="truncate text-primary" style={{ fontFamily, fontSize: s.px, lineHeight: s.lineHeight }}>
                {sample}
              </p>
            </li>
          ))}
        </ol>
        <pre className="rounded-[var(--r-lg)] border border-border bg-inset p-4 font-mono text-xs leading-relaxed text-primary">
          {css}
        </pre>
      </div>
    </ToolLayout>
  );
}
