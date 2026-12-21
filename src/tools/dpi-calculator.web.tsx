"use client";

import { useMemo, useState } from "react";
import { CalcLayout, NumField, ResultCard, ResultGrid, fmt, num } from "@/components/tool/kit/calc";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { Field } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Toggle, ToggleGroup } from "@/components/ui/toggle";
import { nearestNamedRatio, ppi, printSize, presetString, simplifyRatio, type ToolPreset } from "@/lib/design/helpers";

type Mode = "print" | "resolution";

const DPI_PRESETS = [72, 150, 300, 600];
const DIAG_PRESETS = [13.3, 15.6, 24, 27, 32];

export default function DpiCalculator({ preset }: { preset?: ToolPreset }) {
  const [mode, setMode] = useState<Mode>(presetString(preset, "mode", ["print", "resolution"] as const) ?? "print");
  const [widthStr, setWidthStr] = useState("3000");
  const [heightStr, setHeightStr] = useState("2000");
  const [dpiStr, setDpiStr] = useState("300");
  const [diagStr, setDiagStr] = useState("27");

  const w = num(widthStr);
  const h = num(heightStr);
  const dpiVal = num(dpiStr);
  const diagVal = num(diagStr);

  const validDims = w > 0 && h > 0;
  const megapixels = validDims ? (w * h) / 1_000_000 : NaN;
  const [rw, rh] = useMemo(() => (validDims ? simplifyRatio(w, h) : [0, 0]), [validDims, w, h]);
  const namedRatio = useMemo(() => (validDims ? nearestNamedRatio(w, h) : null), [validDims, w, h]);

  const printW = validDims && dpiVal > 0 ? printSize(w, dpiVal) : null;
  const printH = validDims && dpiVal > 0 ? printSize(h, dpiVal) : null;
  const at150W = validDims ? printSize(w, 150) : null;
  const at150H = validDims ? printSize(h, 150) : null;
  const at300W = validDims ? printSize(w, 300) : null;
  const at300H = validDims ? printSize(h, 300) : null;

  const density = validDims && diagVal > 0 ? ppi(w, h, diagVal) : NaN;
  const physW = Number.isFinite(density) && density > 0 ? printSize(w, density) : null;
  const physH = Number.isFinite(density) && density > 0 ? printSize(h, density) : null;

  useToolStatus(
    mode === "print"
      ? printW && printH
        ? `${fmt(printW.inches, 2)} × ${fmt(printH.inches, 2)} in at ${fmt(dpiVal, 0)} DPI`
        : "Enter positive pixel dimensions and target DPI"
      : Number.isFinite(density)
        ? `${fmt(density, 1)} PPI · ${fmt(megapixels, 2)} MP`
        : "Enter positive resolution and diagonal size"
  );

  return (
    <CalcLayout
      inputs={
        <>
          <Field label="Calculation mode">
            <SegmentedControl
              label="Calculation mode"
              value={mode}
              onChange={(next) => {
                setMode(next);
                if (next === "resolution" && widthStr === "3000" && heightStr === "2000") {
                  setWidthStr("2560");
                  setHeightStr("1440");
                } else if (next === "print" && widthStr === "2560" && heightStr === "1440") {
                  setWidthStr("3000");
                  setHeightStr("2000");
                }
              }}
              options={[
                { value: "print", label: "Print size" },
                { value: "resolution", label: "Screen resolution" },
              ]}
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <NumField label="Width" suffix="px" value={widthStr} onChange={setWidthStr} />
            <NumField label="Height" suffix="px" value={heightStr} onChange={setHeightStr} />
          </div>

          {mode === "print" ? (
            <div>
              <NumField label="Print resolution" suffix="DPI" value={dpiStr} onChange={setDpiStr} />
              <ToggleGroup
                aria-label="DPI presets"
                className="mt-2 flex-wrap gap-1.5"
                value={DPI_PRESETS.includes(dpiVal) ? [String(dpiVal)] : []}
                onValueChange={(next) => {
                  if (next[0]) setDpiStr(next[0]);
                }}
              >
                {DPI_PRESETS.map((d) => (
                  <Toggle key={d} value={String(d)} variant="solid" size="xs" className="font-mono font-bold">
                    {d} DPI
                  </Toggle>
                ))}
              </ToggleGroup>
            </div>
          ) : (
            <div>
              <NumField
                label="Screen diagonal"
                suffix="in"
                value={diagStr}
                onChange={setDiagStr}
              />
              <ToggleGroup
                aria-label="Screen diagonal presets"
                className="mt-2 flex-wrap gap-1.5"
                value={DIAG_PRESETS.includes(diagVal) ? [String(diagVal)] : []}
                onValueChange={(next) => {
                  if (next[0]) setDiagStr(next[0]);
                }}
              >
                {DIAG_PRESETS.map((d) => (
                  <Toggle key={d} value={String(d)} variant="solid" size="xs" className="font-mono font-bold">
                    {d}&quot;
                  </Toggle>
                ))}
              </ToggleGroup>
            </div>
          )}
        </>
      }
      results={
        mode === "print" ? (
          <>
            <ResultCard
              primary
              label="Physical print size"
              value={
                printW && printH
                  ? `${fmt(printW.inches, 2)} × ${fmt(printH.inches, 2)} in`
                  : "-"
              }
              sub={
                printW && printH
                  ? `${fmt(printW.cm, 2)} × ${fmt(printH.cm, 2)} cm at ${fmt(dpiVal, 0)} DPI`
                  : "Enter positive dimensions and DPI"
              }
              copy={
                printW && printH
                  ? `${fmt(printW.inches, 2)} × ${fmt(printH.inches, 2)} in`
                  : undefined
              }
            />
            <ResultGrid>
              <ResultCard
                label="Megapixels"
                value={Number.isFinite(megapixels) ? `${fmt(megapixels, 2)} MP` : "-"}
                sub={validDims ? `${fmt(w * h, 0)} total pixels` : undefined}
              />
              <ResultCard
                label="Aspect ratio"
                value={validDims ? `${rw}:${rh}` : "-"}
                sub={namedRatio ? `Standard ${namedRatio}` : "Custom ratio"}
              />
              <ResultCard
                label="Max at 300 DPI (Photo)"
                value={
                  at300W && at300H
                    ? `${fmt(at300W.inches, 2)} × ${fmt(at300H.inches, 2)} in`
                    : "-"
                }
                sub={
                  at300W && at300H
                    ? `${fmt(at300W.cm, 1)} × ${fmt(at300H.cm, 1)} cm`
                    : undefined
                }
              />
              <ResultCard
                label="Max at 150 DPI (Poster)"
                value={
                  at150W && at150H
                    ? `${fmt(at150W.inches, 2)} × ${fmt(at150H.inches, 2)} in`
                    : "-"
                }
                sub={
                  at150W && at150H
                    ? `${fmt(at150W.cm, 1)} × ${fmt(at150H.cm, 1)} cm`
                    : undefined
                }
              />
            </ResultGrid>
          </>
        ) : (
          <>
            <ResultCard
              primary
              label="Pixel density"
              value={Number.isFinite(density) ? `${fmt(density, 1)} PPI` : "-"}
              sub={
                Number.isFinite(density)
                  ? `Dot pitch ${fmt(25.4 / density, 3)} mm · ${
                      density >= 218 ? "Retina-class (HiDPI)" : density >= 140 ? "Crisp Hi-Res" : "Standard DPI"
                    }`
                  : "Enter positive resolution and diagonal"
              }
              copy={Number.isFinite(density) ? `${fmt(density, 1)} PPI` : undefined}
            />
            <ResultGrid>
              <ResultCard
                label="Display dimensions"
                value={
                  physW && physH
                    ? `${fmt(physW.inches, 2)} × ${fmt(physH.inches, 2)} in`
                    : "-"
                }
                sub={
                  physW && physH
                    ? `${fmt(physW.cm, 1)} × ${fmt(physH.cm, 1)} cm`
                    : undefined
                }
              />
              <ResultCard
                label="Total pixels"
                value={Number.isFinite(megapixels) ? `${fmt(megapixels, 2)} MP` : "-"}
                sub={validDims ? `${fmt(w * h, 0)} px` : undefined}
              />
              <ResultCard
                label="Aspect ratio"
                value={validDims ? `${rw}:${rh}` : "-"}
                sub={namedRatio ? `Standard ${namedRatio}` : "Custom ratio"}
              />
              <ResultCard
                label="CSS pixels @2×"
                value={validDims ? `${Math.round(w / 2)} × ${Math.round(h / 2)}` : "-"}
                sub="Effective logical viewport at 2× DPR"
              />
            </ResultGrid>
          </>
        )
      }
    />
  );
}
