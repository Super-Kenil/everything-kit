"use client";

import { useEffect, useRef, useState } from "react";
import { Dices, Download, Plus, X } from "lucide-react";
import { Button, CopyButton, IconButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ColorInput } from "@/components/tool/kit/color-input";
import { Field } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { NumberInput } from "@/components/tool/kit/number-input";
import { PanelSection } from "@/components/tool/kit/panel";
import { Select } from "@/components/tool/kit/select";
import { Slider } from "@/components/tool/kit/slider";
import { Button as ShadcnButton } from "@/components/ui/button";
import {
  BACKGROUND_KINDS,
  backgroundCss,
  paintBackground,
  type BackgroundKind,
  type BackgroundSpec,
} from "@/lib/design/background";
import { downloadBlob, presetString, type ToolPreset } from "@/lib/design/helpers";

const SIZE_PRESETS = [
  { label: "Desktop 1920×1080", w: 1920, h: 1080 },
  { label: "4K 3840×2160", w: 3840, h: 2160 },
  { label: "Phone 1170×2532", w: 1170, h: 2532 },
  { label: "Square 1080×1080", w: 1080, h: 1080 },
  { label: "Tile 512×512", w: 512, h: 512 },
  { label: "Banner 1500×500", w: 1500, h: 500 },
];

const PALETTE_PRESETS = [
  ["#4D6FFF", "#FFD84D", "#FF6B5E", "#111111"],
  ["#F4F0E8", "#111111", "#FF6B5E", "#4D6FFF"],
  ["#0F172A", "#22D3EE", "#A78BFA", "#F472B6"],
  ["#FDE68A", "#F97316", "#DC2626", "#7C2D12"],
  ["#ECFCCB", "#84CC16", "#14532D", "#FDE047"],
  ["#FCE7F3", "#F472B6", "#8B5CF6", "#1E1B4B"],
];

const KIND_VALUES = BACKGROUND_KINDS.map((k) => k.value);

export default function PatternGenerator({ preset }: { preset?: ToolPreset }) {
  const [spec, setSpec] = useState<BackgroundSpec>({
    kind: presetString(preset, "kind", KIND_VALUES) ?? "mesh",
    colors: PALETTE_PRESETS[0],
    scale: 48,
    angle: 135,
    seed: 7,
    weight: 0.3,
  });
  const [size, setSize] = useState({ w: 1920, h: 1080 });
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const css = backgroundCss(spec);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    c.width = size.w;
    c.height = size.h;
    const ctx = c.getContext("2d", { willReadFrequently: spec.kind === "noise" });
    if (ctx) paintBackground(ctx, size.w, size.h, spec);
  }, [spec, size]);

  const kindLabel = BACKGROUND_KINDS.find((k) => k.value === spec.kind)?.label ?? spec.kind;
  useToolStatus(`${size.w} × ${size.h} · ${kindLabel}`);

  const patch = (next: Partial<BackgroundSpec>) => setSpec((prev) => ({ ...prev, ...next }));
  const hasScale = !["solid", "linear", "radial", "mesh", "noise"].includes(spec.kind);

  const panel = (
    <>
      <PanelSection title="Style">
        <Field label="Type">
          {(id) => (
            <Select id={id} value={spec.kind} onChange={(e) => patch({ kind: e.target.value as BackgroundKind })}>
              {BACKGROUND_KINDS.map((k) => (
                <option key={k.value} value={k.value}>
                  {k.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {hasScale && (
          <Slider
            label="Scale"
            min={8}
            max={200}
            value={spec.scale}
            onChange={(scale) => patch({ scale })}
            format={(v) => `${v}px`}
          />
        )}
        {(hasScale || spec.kind === "noise") && (
          <Slider
            label="Weight"
            min={5}
            max={100}
            value={Math.round(100 * spec.weight)}
            onChange={(v) => patch({ weight: v / 100 })}
            format={(v) => `${v}%`}
          />
        )}
        {(spec.kind === "linear" || spec.kind === "stripes") && (
          <Slider
            label="Angle"
            min={0}
            max={360}
            value={spec.angle}
            onChange={(angle) => patch({ angle })}
            format={(v) => `${v}°`}
          />
        )}
        {(spec.kind === "mesh" || spec.kind === "noise" || spec.kind === "triangles") && (
          <Button variant="secondary" icon={Dices} onClick={() => patch({ seed: Math.floor(1e9 * Math.random()) })}>
            Shuffle
          </Button>
        )}
      </PanelSection>

      <PanelSection title="Colors">
        <div className="flex flex-wrap gap-1.5">
          {PALETTE_PRESETS.map((pal, idx) => (
            <ShadcnButton
              key={idx}
              type="button"
              variant="outline"
              aria-label={`Palette ${idx + 1}`}
              onClick={() => patch({ colors: pal })}
              className="flex h-7 gap-0 overflow-hidden p-0"
            >
              {pal.map((hex) => (
                <span key={hex} className="h-full w-4" style={{ background: hex }} />
              ))}
            </ShadcnButton>
          ))}
        </div>
        {spec.colors.map((hex, idx) => (
          <div key={idx} className="flex items-end gap-1">
            <ColorInput
              className="flex-1"
              label={idx === 0 ? "Background" : `Color ${idx + 1}`}
              value={hex}
              onChange={(val) =>
                patch({ colors: spec.colors.map((c, i) => (i === idx ? val : c)) })
              }
            />
            {spec.colors.length > 2 && (
              <IconButton
                icon={X}
                size="sm"
                label={`Remove color ${idx + 1}`}
                onClick={() => patch({ colors: spec.colors.filter((_, i) => i !== idx) })}
              />
            )}
          </div>
        ))}
        {spec.colors.length < 6 && (
          <Button variant="ghost" icon={Plus} onClick={() => patch({ colors: [...spec.colors, "#ffffff"] })}>
            Add color
          </Button>
        )}
      </PanelSection>

      <PanelSection title="Size">
        <Select
          aria-label="Size preset"
          value={`${size.w}x${size.h}`}
          onChange={(e) => {
            const match = SIZE_PRESETS.find((p) => `${p.w}x${p.h}` === e.target.value);
            if (match) setSize({ w: match.w, h: match.h });
          }}
        >
          {!SIZE_PRESETS.some((p) => p.w === size.w && p.h === size.h) && (
            <option value={`${size.w}x${size.h}`}>Custom</option>
          )}
          {SIZE_PRESETS.map((p) => (
            <option key={p.label} value={`${p.w}x${p.h}`}>
              {p.label}
            </option>
          ))}
        </Select>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Width">
            {(id) => (
              <NumberInput
                id={id}
                value={size.w}
                min={16}
                max={8000}
                onChange={(w) => setSize((s) => ({ ...s, w }))}
                suffix="px"
              />
            )}
          </Field>
          <Field label="Height">
            {(id) => (
              <NumberInput
                id={id}
                value={size.h}
                min={16}
                max={8000}
                onChange={(h) => setSize((s) => ({ ...s, h }))}
                suffix="px"
              />
            )}
          </Field>
        </div>
      </PanelSection>
    </>
  );

  return (
    <ToolLayout panel={panel} panelTitle="Generator">
      <ToolActions>
        {css && <CopyButton text={css} label="Copy CSS" />}
        <Button
          icon={Download}
          onClick={() =>
            canvasRef.current?.toBlob(
              (b) => b && downloadBlob(b, `background-${size.w}x${size.h}.jpg`),
              "image/jpeg",
              0.92
            )
          }
        >
          JPG
        </Button>
        <Button
          variant="primary"
          icon={Download}
          onClick={() =>
            canvasRef.current?.toBlob(
              (b) => b && downloadBlob(b, `background-${size.w}x${size.h}.png`),
              "image/png"
            )
          }
        >
          PNG
        </Button>
      </ToolActions>

      <div className="flex h-full min-h-0 flex-col gap-3 p-5">
        <div className="checker flex min-h-[280px] flex-1 items-center justify-center overflow-hidden rounded-[var(--r-lg)] border border-border p-4">
          <canvas
            ref={canvasRef}
            aria-label="Generated background preview"
            className="max-h-full max-w-full border border-border shadow-[var(--sh)]"
          />
        </div>
        {css && <pre className="card-flat max-h-32 shrink-0 overflow-auto p-3 font-mono text-xs">{css}</pre>}
      </div>
    </ToolLayout>
  );
}
