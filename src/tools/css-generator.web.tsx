"use client";

import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ColorInput } from "@/components/tool/kit/color-input";
import { Field, Input } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { PanelSection } from "@/components/tool/kit/panel";
import { Select } from "@/components/tool/kit/select";
import { Slider } from "@/components/tool/kit/slider";
import { Button as ShadcnButton } from "@/components/ui/button";
import {
  CSS_GENERATORS,
  type CssControlValues,
  type CssGeneratorId,
} from "@/lib/design/css-generators";
import { presetString, type ToolPreset } from "@/lib/design/helpers";
import type { Tool } from "@/lib/registry";

const GENERATOR_IDS = Object.keys(CSS_GENERATORS) as CssGeneratorId[];

export default function CssGenerator({ preset, tool }: { preset?: ToolPreset; tool?: Tool }) {
  const genId = presetString(preset, "generator", GENERATOR_IDS) ?? "neo-brutalism";
  const spec = CSS_GENERATORS[genId];

  const makeDefaults = (): CssControlValues =>
    Object.fromEntries(spec.controls.map((c) => [c.key, c.default]));

  const [values, setValues] = useState<CssControlValues>(makeDefaults);

  const css = spec.css(values);
  const previewStyle = spec.style(values);
  const label = spec.label?.(values);
  const stageBg = spec.stage?.(values);

  useToolStatus(`${css.split("\n").length} lines of CSS`);

  const setVal = (key: string, val: string | number | boolean) =>
    setValues((prev) => ({ ...prev, [key]: val }));

  const panel = (
    <PanelSection title={tool?.name ?? "Controls"}>
      {spec.controls.map((ctrl) => {
        if (ctrl.type === "range") {
          return (
            <Slider
              key={ctrl.key}
              label={ctrl.label}
              min={ctrl.min}
              max={ctrl.max}
              step={ctrl.step ?? 1}
              value={Number(values[ctrl.key])}
              onChange={(v) => setVal(ctrl.key, v)}
              format={(v) => `${v}${ctrl.unit ?? ""}`}
            />
          );
        }
        if (ctrl.type === "color") {
          return (
            <ColorInput
              key={ctrl.key}
              label={ctrl.label}
              value={String(values[ctrl.key])}
              onChange={(v) => setVal(ctrl.key, v)}
            />
          );
        }
        if (ctrl.type === "select") {
          return (
            <Field key={ctrl.key} label={ctrl.label}>
              {(id) => (
                <Select
                  id={id}
                  value={String(values[ctrl.key])}
                  onChange={(e) => setVal(ctrl.key, e.target.value)}
                >
                  {ctrl.options.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          );
        }
        if (ctrl.type === "toggle") {
          return (
            <Checkbox
              key={ctrl.key}
              label={ctrl.label}
              checked={Boolean(values[ctrl.key])}
              onChange={(v) => setVal(ctrl.key, v)}
            />
          );
        }
        return (
          <Field key={ctrl.key} label={ctrl.label}>
            {(id) => (
              <Input
                id={id}
                value={String(values[ctrl.key])}
                onChange={(e) => setVal(ctrl.key, e.target.value)}
              />
            )}
          </Field>
        );
      })}
    </PanelSection>
  );

  const previewNode =
    spec.preview === "text" ? (
      <span style={previewStyle} className="max-w-full text-center leading-none break-words">
        {label}
      </span>
    ) : spec.preview === "button" ? (
      <ShadcnButton type="button" variant="ghost" style={previewStyle} className="h-auto border-0 shadow-none">
        {label}
      </ShadcnButton>
    ) : spec.preview === "glass" ? (
      <div style={previewStyle} className="flex h-56 w-80 max-w-full flex-col justify-end p-6 text-white">
        <span className="text-xl font-black">Frosted card</span>
        <span className="text-sm opacity-90">Content stays readable on busy backgrounds.</span>
      </div>
    ) : spec.preview === "blob" ? (
      <div style={previewStyle} className="size-64 max-w-full transition-[border-radius] duration-500" />
    ) : spec.preview === "surface" ? (
      <div style={previewStyle} className="size-56" />
    ) : (
      <div
        style={previewStyle}
        className="flex h-48 w-72 max-w-full items-end p-5 text-[#111] transition-[transform,box-shadow] duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5"
      >
        <span className="text-xl font-black uppercase">Preview</span>
      </div>
    );

  return (
    <ToolLayout panel={panel} panelTitle="Controls" panelWidth={320}>
      <ToolActions>
        <Button variant="ghost" icon={RotateCcw} onClick={() => setValues(makeDefaults())}>
          Reset
        </Button>
        <CopyButton text={css} label="Copy CSS" />
      </ToolActions>

      <div className="flex h-full min-h-0 flex-col gap-4 p-5">
        <div
          className="flex min-h-[300px] flex-1 items-center justify-center overflow-hidden rounded-[var(--r-lg)] border border-border p-8"
          style={{ background: stageBg ?? "var(--paper-2)" }}
        >
          {previewNode}
        </div>
        <pre
          className="card-flat max-h-64 shrink-0 overflow-auto p-4 font-mono text-[12.5px] leading-relaxed"
          aria-label="Generated CSS"
        >
          {css}
        </pre>
      </div>
    </ToolLayout>
  );
}
