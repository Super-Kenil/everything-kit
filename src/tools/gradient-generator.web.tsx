"use client";

import { useRef, useState } from "react";
import { Download, Plus, Shuffle, Trash2 } from "lucide-react";
import { Button, IconButton, CopyButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ColorInput } from "@/components/tool/kit/color-input";
import { Field } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { NumberInput } from "@/components/tool/kit/number-input";
import { PanelSection } from "@/components/tool/kit/panel";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Slider } from "@/components/tool/kit/slider";
import { toast } from "@/components/tool/kit/toast";
import { cn } from "@/lib/utils";
import { Button as ShadcnButton } from "@/components/ui/button";
import { parseColor, randomColor, rgbToHex } from "@/lib/design/color";
import {
  GRADIENT_PRESETS,
  gradientCss,
  sortedStops,
  type GradientPreset,
  type GradientSpec,
} from "@/lib/design/gradient";
import { downloadBlob } from "@/lib/design/helpers";

let stopSeq = 0;
const nextStopId = () => `s${++stopSeq}`;

function makeSpec(preset: GradientPreset, prev?: Partial<GradientSpec>): GradientSpec {
  return {
    type: prev?.type ?? "linear",
    angle: preset.angle,
    cx: prev?.cx ?? 50,
    cy: prev?.cy ?? 50,
    shape: prev?.shape ?? "circle",
    stops: preset.stops.map(([color, position]) => ({ id: nextStopId(), color, position })),
  };
}

function toCanvasRgba(raw: string): string {
  const c = parseColor(raw);
  return c ? `rgba(${c.r},${c.g},${c.b},${c.a})` : "#000";
}

async function renderGradientPng(spec: GradientSpec, w: number, h: number): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  const ordered = sortedStops(spec);

  let grad: CanvasGradient;
  if (spec.type === "linear") {
    const rad = (spec.angle * Math.PI) / 180;
    const dx = Math.sin(rad);
    const dy = -Math.cos(rad);
    const span = Math.abs(w * dx) + Math.abs(h * dy);
    grad = ctx.createLinearGradient(
      w / 2 - (dx * span) / 2,
      h / 2 - (dy * span) / 2,
      w / 2 + (dx * span) / 2,
      h / 2 + (dy * span) / 2
    );
  } else if (spec.type === "radial") {
    const cx = (spec.cx / 100) * w;
    const cy = (spec.cy / 100) * h;
    const rx = Math.max(cx, w - cx);
    const ry = Math.max(cy, h - cy);
    if (spec.shape === "ellipse") {
      const rX = Math.max(1, rx * Math.SQRT2);
      const rY = Math.max(1, ry * Math.SQRT2);
      ctx.setTransform(1, 0, 0, rY / rX, cx, cy);
      grad = ctx.createRadialGradient(0, 0, 0, 0, 0, rX);
      for (const s of ordered) {
        grad.addColorStop(Math.min(1, Math.max(0, s.position / 100)), toCanvasRgba(s.color));
      }
      ctx.fillStyle = grad;
      ctx.fillRect(-(4 * rX), -(4 * rX), 8 * rX, 8 * rX);
      return new Promise((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode"))), "image/png")
      );
    }
    grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.hypot(rx, ry));
  } else {
    grad = ctx.createConicGradient(((spec.angle - 90) * Math.PI) / 180, (spec.cx / 100) * w, (spec.cy / 100) * h);
  }

  for (const s of ordered) {
    grad.addColorStop(Math.min(1, Math.max(0, s.position / 100)), toCanvasRgba(s.color));
  }
  ctx.fillStyle = grad;
  ctx.fillRect(-w, -h, 3 * w, 3 * h);

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode"))), "image/png")
  );
}

export default function GradientGenerator() {
  const [spec, setSpec] = useState<GradientSpec>(() => makeSpec(GRADIENT_PRESETS[0]));
  const [selectedId, setSelectedId] = useState<string>(() => spec.stops[0].id);
  const [outW, setOutW] = useState(1920);
  const [outH, setOutH] = useState(1080);
  const trackRef = useRef<HTMLDivElement | null>(null);

  const css = gradientCss(spec);
  const barBg = gradientCss({ ...spec, type: "linear", angle: 90 });

  useToolStatus(css);

  const patch = (next: Partial<GradientSpec>) => setSpec((prev) => ({ ...prev, ...next }));
  const patchStop = (id: string, next: Partial<GradientSpec["stops"][number]>) =>
    setSpec((prev) => ({
      ...prev,
      stops: prev.stops.map((s) => (s.id === id ? { ...s, ...next } : s)),
    }));

  const currentStop = spec.stops.find((s) => s.id === selectedId) ?? spec.stops[0];

  const addStop = (position: number) => {
    const id = nextStopId();
    setSpec((prev) => ({
      ...prev,
      stops: [...prev.stops, { id, color: rgbToHex(randomColor()), position: Math.round(position) }],
    }));
    setSelectedId(id);
  };

  const panel = (
    <>
      <PanelSection title="Type">
        <SegmentedControl
          label="Gradient type"
          value={spec.type}
          onChange={(type) => patch({ type })}
          className="w-full"
          options={[
            { value: "linear", label: "Linear" },
            { value: "radial", label: "Radial" },
            { value: "conic", label: "Conic" },
          ]}
        />
        {spec.type !== "radial" && (
          <Slider
            label="Angle"
            min={0}
            max={360}
            value={spec.angle}
            onChange={(angle) => patch({ angle })}
            format={(v) => `${v}°`}
            defaultValue={90}
          />
        )}
        {spec.type !== "linear" && (
          <>
            <Slider
              label="Center X"
              min={0}
              max={100}
              value={spec.cx}
              onChange={(cx) => patch({ cx })}
              format={(v) => `${v}%`}
              defaultValue={50}
            />
            <Slider
              label="Center Y"
              min={0}
              max={100}
              value={spec.cy}
              onChange={(cy) => patch({ cy })}
              format={(v) => `${v}%`}
              defaultValue={50}
            />
          </>
        )}
        {spec.type === "radial" && (
          <SegmentedControl
            label="Shape"
            value={spec.shape}
            onChange={(shape) => patch({ shape })}
            options={[
              { value: "circle", label: "Circle" },
              { value: "ellipse", label: "Ellipse" },
            ]}
          />
        )}
      </PanelSection>

      <PanelSection
        title="Stops"
        actions={<IconButton icon={Plus} label="Add stop" size="xs" onClick={() => addStop(50)} />}
      >
        <div className="relative h-6">
          <div
            ref={trackRef}
            className="absolute inset-x-1 top-1 h-4 cursor-copy rounded-sm border border-black/30"
            style={{ background: barBg }}
            onPointerDown={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              addStop(((e.clientX - rect.left) / rect.width) * 100);
            }}
            title="Click to add a stop"
          >
            {spec.stops.map((stop) => (
              <ShadcnButton
                key={stop.id}
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={`Stop at ${stop.position}%`}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setSelectedId(stop.id);
                  const rect = trackRef.current?.getBoundingClientRect();
                  if (!rect) return;
                  const onMove = (ev: PointerEvent) => {
                    patchStop(stop.id, {
                      position: Math.round(Math.min(100, Math.max(0, ((ev.clientX - rect.left) / rect.width) * 100))),
                    });
                  };
                  const onUp = () => {
                    window.removeEventListener("pointermove", onMove);
                    window.removeEventListener("pointerup", onUp);
                  };
                  window.addEventListener("pointermove", onMove);
                  window.addEventListener("pointerup", onUp);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowLeft") patchStop(stop.id, { position: Math.max(0, stop.position - 1) });
                  if (e.key === "ArrowRight") patchStop(stop.id, { position: Math.min(100, stop.position + 1) });
                }}
                className={cn(
                  "absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize rounded-full border-2 p-0 shadow hover:bg-transparent",
                  stop.id === currentStop.id ? "border-white" : "border-black/50"
                )}
                style={{ left: `${stop.position}%`, background: stop.color }}
              />
            ))}
          </div>
        </div>

        <ul className="flex flex-col gap-1.5">
          {sortedStops(spec).map((stop) => (
            <li
              key={stop.id}
              className={cn("flex items-center gap-2 rounded-md p-1", stop.id === currentStop.id && "bg-hover")}
              onFocus={() => setSelectedId(stop.id)}
            >
              <ColorInput
                label="Stop color"
                value={stop.color}
                onChange={(color) => patchStop(stop.id, { color })}
                className="flex-1"
              />
              <NumberInput
                aria-label="Position"
                value={stop.position}
                min={0}
                max={100}
                suffix="%"
                onChange={(position) => patchStop(stop.id, { position: Math.min(100, Math.max(0, position)) })}
                className="w-20"
              />
              <IconButton
                icon={Trash2}
                label="Remove stop"
                size="xs"
                disabled={spec.stops.length <= 2}
                onClick={() =>
                  setSpec((prev) => ({
                    ...prev,
                    stops: prev.stops.filter((s) => s.id !== stop.id),
                  }))
                }
              />
            </li>
          ))}
        </ul>
      </PanelSection>

      <PanelSection title="Presets">
        <div className="grid grid-cols-3 gap-1.5">
          {GRADIENT_PRESETS.map((preset) => (
            <ShadcnButton
              key={preset.name}
              type="button"
              variant="outline"
              onClick={() => {
                const next = makeSpec(preset, spec);
                setSpec(next);
                setSelectedId(next.stops[0].id);
              }}
              className="h-10 border-black/30 p-1 text-2xs font-bold text-white/90 hover:ring-1 hover:ring-ring"
              style={{
                background: `linear-gradient(${preset.angle}deg, ${preset.stops.map(([c, p]) => `${c} ${p}%`).join(", ")})`,
              }}
            >
              {preset.name}
            </ShadcnButton>
          ))}
        </div>
      </PanelSection>

      <PanelSection title="Export image">
        <div className="flex items-center gap-2">
          <NumberInput aria-label="Width" value={outW} min={1} max={8192} suffix="px" onChange={setOutW} />
          <span className="text-muted">×</span>
          <NumberInput aria-label="Height" value={outH} min={1} max={8192} suffix="px" onChange={setOutH} />
        </div>
      </PanelSection>
    </>
  );

  return (
    <ToolLayout panel={panel} panelTitle="Gradient" panelWidth={300}>
      <ToolActions>
        <Button
          size="sm"
          variant="ghost"
          icon={Shuffle}
          onClick={() =>
            setSpec((prev) => ({
              ...prev,
              stops: prev.stops.map((s) => ({ ...s, color: rgbToHex(randomColor()) })),
            }))
          }
        >
          Randomize
        </Button>
        <CopyButton text={`background: ${css};`} label="Copy CSS" />
        <Button
          variant="primary"
          icon={Download}
          onClick={async () => {
            try {
              const w = Math.min(8192, Math.max(1, outW));
              const h = Math.min(8192, Math.max(1, outH));
              const blob = await renderGradientPng(spec, w, h);
              downloadBlob(blob, `gradient-${w}x${h}.png`);
            } catch {
              toast("The image could not be created at this size", "error");
            }
          }}
        >
          PNG
        </Button>
      </ToolActions>

      <div className="flex h-full flex-col gap-3 p-4">
        <div
          className="min-h-[240px] flex-1 rounded-[var(--r-lg)] border border-border"
          style={{ background: css }}
          role="img"
          aria-label="Gradient preview"
        />
        <Field label="CSS">
          <code className="block rounded-md border border-subtle bg-inset p-3 font-mono text-xs break-all text-primary">
            background: {css};
          </code>
        </Field>
      </div>
    </ToolLayout>
  );
}
