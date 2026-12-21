"use client";

import { useState } from "react";
import { Link2, Link2Off, Plus, Trash2 } from "lucide-react";
import { CopyButton, IconButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ColorInput } from "@/components/tool/kit/color-input";
import { Field } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { PanelSection } from "@/components/tool/kit/panel";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Slider } from "@/components/tool/kit/slider";
import { Switch } from "@/components/tool/kit/switch";
import { cn } from "@/lib/utils";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Toggle, ToggleGroup } from "@/components/ui/toggle";
import { parseColor } from "@/lib/design/color";
import { presetString, type ToolPreset } from "@/lib/design/helpers";

interface ShadowLayer {
  id: number;
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: string;
  opacity: number;
  inset: boolean;
}

let layerSeq = 0;
const makeLayer = (overrides: Partial<ShadowLayer> = {}): ShadowLayer => ({
  id: ++layerSeq,
  x: 0,
  y: 8,
  blur: 24,
  spread: -4,
  color: "#000000",
  opacity: 35,
  inset: false,
  ...overrides,
});

const SHADOW_PRESETS: { name: string; layers: Partial<ShadowLayer>[] }[] = [
  { name: "Subtle", layers: [{ y: 1, blur: 2, spread: 0, opacity: 30 }, { y: 1, blur: 3, spread: 1, opacity: 15 }] },
  { name: "Medium", layers: [{ y: 4, blur: 6, spread: -1, opacity: 25 }, { y: 2, blur: 4, spread: -2, opacity: 20 }] },
  { name: "Large", layers: [{ y: 20, blur: 25, spread: -5, opacity: 35 }, { y: 8, blur: 10, spread: -6, opacity: 25 }] },
  { name: "Floating", layers: [{ y: 24, blur: 48, spread: -12, opacity: 50 }] },
  { name: "Inner", layers: [{ y: 2, blur: 4, spread: 0, opacity: 30, inset: true }] },
  { name: "Ring", layers: [{ y: 0, blur: 0, spread: 2, opacity: 100, color: "#7b9cff" }] },
];

export default function CssShadow({ preset }: { preset?: ToolPreset }) {
  const isRadiusMode = presetString(preset, "tab") === "radius";
  const [layers, setLayers] = useState<ShadowLayer[]>(() => SHADOW_PRESETS[2].layers.map((l) => makeLayer(l)));
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [radii, setRadii] = useState<[number, number, number, number]>(() =>
    isRadiusMode ? [40, 8, 40, 8] : [12, 12, 12, 12]
  );
  const [linked, setLinked] = useState(!isRadiusMode);
  const [surfaceColor, setSurfaceColor] = useState("#f4f5f7");
  const [boxColor, setBoxColor] = useState("#ffffff");
  const [unit, setUnit] = useState<"px" | "rem">("px");

  const fmtUnit = (px: number) =>
    unit === "rem" && px !== 0 ? `${Math.round((px / 16) * 1000) / 1000}rem` : `${px}px`;

  const shadowValue = layers
    .map((l) => {
      const c = parseColor(l.color) ?? { r: 0, g: 0, b: 0, a: 1 };
      const rgba = `rgb(${c.r} ${c.g} ${c.b} / ${Math.round(l.opacity * c.a) / 100})`;
      return `${l.inset ? "inset " : ""}${fmtUnit(l.x)} ${fmtUnit(l.y)} ${fmtUnit(l.blur)} ${fmtUnit(l.spread)} ${rgba}`;
    })
    .join(",\n    ");

  const radiusValue = radii.every((r) => r === radii[0]) ? fmtUnit(radii[0]) : radii.map(fmtUnit).join(" ");
  const css = `box-shadow:\n    ${shadowValue || "none"};\nborder-radius: ${radiusValue};`;

  const currentLayer = layers[selectedIdx];
  const updateLayer = (patch: Partial<ShadowLayer>) =>
    setLayers((prev) => prev.map((l, idx) => (idx === selectedIdx ? { ...l, ...patch } : l)));

  useToolStatus(`${layers.length} shadow layer${layers.length === 1 ? "" : "s"}`);

  const panel = (
    <>
      <PanelSection
        title="Shadow layers"
        actions={
          <IconButton
            icon={Plus}
            label="Add layer"
            size="xs"
            onClick={() => {
              setLayers((prev) => [...prev, makeLayer()]);
              setSelectedIdx(layers.length);
            }}
          />
        }
      >
        <ToggleGroup
          aria-label="Shadow layers"
          className="flex-wrap gap-1"
          value={[String(selectedIdx)]}
          onValueChange={(next) => {
            if (next[0] !== undefined) setSelectedIdx(Number(next[0]));
          }}
        >
          {layers.map((layer, idx) => (
            <Toggle key={layer.id} value={String(idx)} variant="solid" size="xs">
              Layer {idx + 1}
            </Toggle>
          ))}
        </ToggleGroup>

        {currentLayer && (
          <>
            <Slider
              label="Offset X"
              min={-100}
              max={100}
              value={currentLayer.x}
              onChange={(x) => updateLayer({ x })}
              format={(v) => `${v}px`}
              defaultValue={0}
            />
            <Slider
              label="Offset Y"
              min={-100}
              max={100}
              value={currentLayer.y}
              onChange={(y) => updateLayer({ y })}
              format={(v) => `${v}px`}
              defaultValue={8}
            />
            <Slider
              label="Blur"
              min={0}
              max={200}
              value={currentLayer.blur}
              onChange={(blur) => updateLayer({ blur })}
              format={(v) => `${v}px`}
              defaultValue={24}
            />
            <Slider
              label="Spread"
              min={-100}
              max={100}
              value={currentLayer.spread}
              onChange={(spread) => updateLayer({ spread })}
              format={(v) => `${v}px`}
              defaultValue={0}
            />
            <Slider
              label="Opacity"
              min={0}
              max={100}
              value={currentLayer.opacity}
              onChange={(opacity) => updateLayer({ opacity })}
              format={(v) => `${v}%`}
              defaultValue={35}
            />
            <Field label="Color">
              <ColorInput
                label="Shadow color"
                value={currentLayer.color}
                onChange={(color) => updateLayer({ color })}
              />
            </Field>
            <div className="flex items-center justify-between">
              <Switch
                label="Inset"
                checked={currentLayer.inset}
                onChange={(inset) => updateLayer({ inset })}
              />
              <IconButton
                icon={Trash2}
                label="Delete layer"
                size="xs"
                disabled={layers.length <= 1}
                onClick={() => {
                  setLayers((prev) => prev.filter((_, idx) => idx !== selectedIdx));
                  setSelectedIdx(0);
                }}
              />
            </div>
          </>
        )}
      </PanelSection>

      <PanelSection
        title="Border radius"
        actions={
          <IconButton
            icon={linked ? Link2 : Link2Off}
            label={linked ? "Edit corners separately" : "Link corners"}
            size="xs"
            active={linked}
            onClick={() => setLinked(!linked)}
          />
        }
      >
        {linked ? (
          <Slider
            label="All corners"
            min={0}
            max={120}
            value={radii[0]}
            onChange={(v) => setRadii([v, v, v, v])}
            format={(v) => `${v}px`}
            defaultValue={12}
          />
        ) : (
          (["Top left", "Top right", "Bottom right", "Bottom left"] as const).map((corner, idx) => (
            <Slider
              key={corner}
              label={corner}
              min={0}
              max={120}
              value={radii[idx]}
              onChange={(v) =>
                setRadii(
                  (prev) => prev.map((r, i) => (i === idx ? v : r)) as [number, number, number, number]
                )
              }
              format={(v) => `${v}px`}
            />
          ))
        )}
      </PanelSection>

      <PanelSection title="Preview & output">
        <Field label="Surface">
          <ColorInput label="Surface color" value={surfaceColor} onChange={setSurfaceColor} />
        </Field>
        <Field label="Box">
          <ColorInput label="Box color" value={boxColor} onChange={setBoxColor} />
        </Field>
        <Field label="Units">
          <SegmentedControl
            label="Units"
            value={unit}
            onChange={setUnit}
            options={[
              { value: "px", label: "px" },
              { value: "rem", label: "rem" },
            ]}
          />
        </Field>
      </PanelSection>

      <PanelSection title="Presets">
        <div className="grid grid-cols-3 gap-1.5">
          {SHADOW_PRESETS.map((p) => (
            <ShadcnButton
              key={p.name}
              type="button"
              variant="outline"
              size="xs"
              onClick={() => {
                setLayers(p.layers.map((l) => makeLayer(l)));
                setSelectedIdx(0);
              }}
              className="text-xs text-secondary"
            >
              {p.name}
            </ShadcnButton>
          ))}
        </div>
      </PanelSection>
    </>
  );

  return (
    <ToolLayout panel={panel} panelTitle="Shadow" panelWidth={300}>
      <ToolActions>
        <CopyButton text={css} label="Copy CSS" />
      </ToolActions>

      <div className="flex h-full flex-col">
        <div
          className="flex min-h-[280px] flex-1 items-center justify-center p-10"
          style={{ background: surfaceColor }}
        >
          <div
            className="size-48 max-w-full"
            style={{
              background: boxColor,
              boxShadow: shadowValue.replace(/\n\s+/g, " "),
              borderRadius: radii.map((r) => `${r}px`).join(" "),
            }}
            role="img"
            aria-label="Shadow preview"
          />
        </div>
        <pre className="shrink-0 border-t border-subtle bg-inset p-4 font-mono text-xs leading-relaxed text-primary">
          {css}
        </pre>
      </div>
    </ToolLayout>
  );
}
