"use client";

import { useState } from "react";
import { CalcLayout, NumField, ResultCard, ResultGrid, num } from "@/components/tool/kit/calc";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { Slider } from "@/components/tool/kit/slider";
import { clampCss } from "@/lib/design/css-generators";

export default function ClampGenerator() {
  const [minStr, setMinStr] = useState("18");
  const [maxStr, setMaxStr] = useState("32");
  const [minVwStr, setMinVwStr] = useState("360");
  const [maxVwStr, setMaxVwStr] = useState("1280");
  const [rootStr, setRootStr] = useState("16");
  const [previewVw, setPreviewVw] = useState(800);

  const [minPx, maxPx, minVw, maxVw, root] = [minStr, maxStr, minVwStr, maxVwStr, rootStr].map(num);
  const valid = [minPx, maxPx, minVw, maxVw, root].every(Number.isFinite) && maxVw > minVw && root > 0;
  const clamped = valid ? clampCss(minPx, maxPx, minVw, maxVw, root) : null;

  const sizeAt = (vw: number) =>
    clamped ? Math.min(Math.max(clamped.intercept + clamped.slope * vw, Math.min(minPx, maxPx)), Math.max(minPx, maxPx)) : 0;

  useToolStatus(
    clamped
      ? `font-size: ${clamped.value}`
      : { text: "The maximum viewport must be larger than the minimum.", tone: "error" }
  );

  return (
    <CalcLayout
      inputs={
        <>
          <div className="grid grid-cols-2 gap-3">
            <NumField label="Min size" value={minStr} onChange={setMinStr} suffix="px" />
            <NumField label="Max size" value={maxStr} onChange={setMaxStr} suffix="px" />
            <NumField label="From viewport" value={minVwStr} onChange={setMinVwStr} suffix="px" />
            <NumField label="To viewport" value={maxVwStr} onChange={setMaxVwStr} suffix="px" />
          </div>
          <NumField label="Root font size" value={rootStr} onChange={setRootStr} suffix="px" hint="Usually 16px" />
        </>
      }
      results={
        clamped && (
          <>
            <ResultCard
              primary
              label="CSS"
              value={<code className="font-mono text-[18px] break-all">{clamped.value}</code>}
              copy={`font-size: ${clamped.value};`}
            />
            <ResultGrid>
              <ResultCard label={`At ${minVw}px`} value={`${minPx}px`} />
              <ResultCard label={`At ${maxVw}px`} value={`${maxPx}px`} />
            </ResultGrid>
            <div className="card flex flex-col gap-3 p-4">
              <Slider
                label="Preview viewport"
                min={Math.min(320, minVw)}
                max={Math.max(1920, maxVw)}
                value={previewVw}
                onChange={setPreviewVw}
                format={(v) => `${v}px → ${sizeAt(v).toFixed(1)}px`}
              />
              <p style={{ fontSize: sizeAt(previewVw) }} className="leading-tight font-black">
                The quick brown fox jumps over the lazy dog
              </p>
            </div>
          </>
        )
      }
    />
  );
}
