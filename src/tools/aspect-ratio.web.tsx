"use client";

import { useMemo, useState } from "react";
import { ArrowLeftRight, Lock, LockOpen } from "lucide-react";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { ResultCard, ResultGrid } from "@/components/tool/kit/calc";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { Field } from "@/components/tool/kit/inputs";
import { NumberInput } from "@/components/tool/kit/number-input";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { Button as ShadcnButton } from "@/components/ui/button";
import { nearestNamedRatio, simplifyRatio } from "@/lib/design/helpers";

const RATIO_PRESETS: [number, number][] = [
  [16, 9],
  [4, 3],
  [1, 1],
  [3, 2],
  [21, 9],
  [9, 16],
  [4, 5],
  [16, 10],
];

const COMMON_WIDTHS = [320, 640, 854, 1024, 1280, 1366, 1600, 1920, 2560, 3840];

export default function AspectRatioCalculator() {
  const [rw, setRw] = useState(16);
  const [rh, setRh] = useState(9);
  const [width, setWidth] = useState(1920);
  const [height, setHeight] = useState(1080);
  const [locked, setLocked] = useState(true);

  const safeRw = rw > 0 ? rw : 1;
  const safeRh = rh > 0 ? rh : 1;
  const ratio = safeRw / safeRh;

  const [simpW, simpH] = useMemo(() => simplifyRatio(safeRw, safeRh), [safeRw, safeRh]);
  const named = useMemo(() => nearestNamedRatio(width, height), [width, height]);
  const cssDecl = `aspect-ratio: ${simpW} / ${simpH};`;

  const applyRatio = (nextRw: number, nextRh: number) => {
    const cleanW = Math.max(1, nextRw);
    const cleanH = Math.max(1, nextRh);
    setRw(cleanW);
    setRh(cleanH);
    if (locked && width > 0) {
      setHeight(Math.max(1, Math.round((width * cleanH) / cleanW)));
    }
  };

  const onWidthChange = (nextW: number) => {
    const cleanW = Math.max(1, Math.round(nextW));
    setWidth(cleanW);
    if (locked) {
      setHeight(Math.max(1, Math.round(cleanW / ratio)));
    } else if (height > 0) {
      const [sw, sh] = simplifyRatio(cleanW, height);
      setRw(sw);
      setRh(sh);
    }
  };

  const onHeightChange = (nextH: number) => {
    const cleanH = Math.max(1, Math.round(nextH));
    setHeight(cleanH);
    if (locked) {
      setWidth(Math.max(1, Math.round(cleanH * ratio)));
    } else if (width > 0) {
      const [sw, sh] = simplifyRatio(width, cleanH);
      setRw(sw);
      setRh(sh);
    }
  };

  const previewDims = useMemo(() => {
    const maxSide = 220;
    if (ratio >= 1) {
      return { w: maxSide, h: Math.max(24, Math.round(maxSide / ratio)) };
    }
    return { w: Math.max(24, Math.round(maxSide * ratio)), h: maxSide };
  }, [ratio]);

  useToolStatus(`${simpW}:${simpH} · ${width} × ${height} px${named ? ` (${named})` : ""}`);

  return (
    <ToolPage wide>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <section className="card flex flex-col gap-5 p-5">
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="label">Target aspect ratio</span>
              <Button
                size="xs"
                icon={ArrowLeftRight}
                onClick={() => applyRatio(safeRh, safeRw)}
              >
                Swap
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <Field label="Ratio width">
                <NumberInput
                  value={rw}
                  min={1}
                  max={10000}
                  onChange={(v) => applyRatio(v, safeRh)}
                />
              </Field>
              <Field label="Ratio height">
                <NumberInput
                  value={rh}
                  min={1}
                  max={10000}
                  onChange={(v) => applyRatio(safeRw, v)}
                />
              </Field>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {RATIO_PRESETS.map(([pw, ph]) => {
                const active = simpW === pw && simpH === ph;
                return (
                  <ShadcnButton
                    key={`${pw}:${ph}`}
                    type="button"
                    variant={active ? "default" : "outline"}
                    size="xs"
                    aria-pressed={active}
                    onClick={() => applyRatio(pw, ph)}
                    className="font-mono font-bold"
                  >
                    {pw}:{ph}
                  </ShadcnButton>
                );
              })}
            </div>
          </div>

          <div className="border-t border-subtle pt-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="label">Pixel dimensions</span>
              <Button
                size="xs"
                variant={locked ? "primary" : "secondary"}
                icon={locked ? Lock : LockOpen}
                onClick={() => setLocked(!locked)}
              >
                {locked ? "Ratio locked" : "Unlocked"}
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <Field label="Width">
                <NumberInput
                  value={width}
                  min={1}
                  max={100000}
                  suffix="px"
                  onChange={onWidthChange}
                />
              </Field>
              <Field label="Height">
                <NumberInput
                  value={height}
                  min={1}
                  max={100000}
                  suffix="px"
                  onChange={onHeightChange}
                />
              </Field>
            </div>
          </div>

          <div className="checker flex min-h-[240px] items-center justify-center rounded-lg border border-line-mid p-4">
            <div
              className="flex flex-col items-center justify-center rounded border border-line-mid bg-accent-soft font-mono text-xs font-medium text-ink shadow-card transition-[transform,opacity] duration-150"
              style={{ width: previewDims.w, height: previewDims.h }}
            >
              <span>
                {simpW}:{simpH}
              </span>
              <span className="text-[11px] opacity-80">
                {width} × {height}
              </span>
            </div>
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <ResultCard
            primary
            label="Simplified ratio"
            value={`${simpW}:${simpH}`}
            sub={`Decimal factor ${ratio.toFixed(4)} (${(width / Math.max(1, height)).toFixed(4)} actual)`}
            copy={`${simpW}:${simpH}`}
          />

          <ResultGrid>
            <ResultCard
              label="Closest standard"
              value={named ?? "Custom"}
              sub={named ? "Matches within 1%" : "No named standard match"}
            />
            <ResultCard
              label="CSS aspect-ratio"
              value={cssDecl}
              sub="Drop-in CSS declaration"
              copy={cssDecl}
            />
          </ResultGrid>

          <section className="card p-4">
            <h3 className="label mb-3">Common sizes at {simpW}:{simpH}</h3>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
              {COMMON_WIDTHS.map((wVal) => {
                const hVal = Math.max(1, Math.round(wVal / ratio));
                const active = width === wVal && height === hVal;
                return (
                  <ShadcnButton
                    key={wVal}
                    type="button"
                    variant={active ? "default" : "outline"}
                    size="sm"
                    aria-pressed={active}
                    onClick={() => {
                      setWidth(wVal);
                      setHeight(hVal);
                    }}
                    className="h-auto flex-col items-start gap-0.5 px-2.5 py-1.5 text-left font-mono text-xs font-normal"
                  >
                    <div className="font-bold tabular-nums">{wVal}w</div>
                    <div className="text-[11px] opacity-80 tabular-nums">{wVal}×{hVal}</div>
                  </ShadcnButton>
                );
              })}
            </div>
          </section>
        </section>
      </div>
    </ToolPage>
  );
}
