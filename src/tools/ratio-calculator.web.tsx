"use client";

import { useMemo, useState } from "react";
import { CalcLayout, NumField, ResultCard, ResultGrid, fmt, num } from "@/components/tool/kit/calc";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { simplifyRatio } from "@/lib/utilities/helpers";

export default function RatioCalculator() {
  const [a, setA] = useState("1920");
  const [b, setB] = useState("1080");
  const [c, setC] = useState("1280");
  const [d, setD] = useState("");

  const result = useMemo(() => {
    const first = num(a);
    const second = num(b);
    if (!Number.isFinite(first) || !Number.isFinite(second) || first === 0 || second === 0) return null;
    const [sa, sb] = simplifyRatio(first, second);
    const third = num(c);
    const fourth = num(d);
    const solved =
      Number.isFinite(third) && !Number.isFinite(fourth)
        ? { key: "d", v: (third * second) / first }
        : !Number.isFinite(third) && Number.isFinite(fourth)
          ? { key: "c", v: (fourth * first) / second }
          : null;
    return { sa, sb, decimal: first / second, solved };
  }, [a, b, c, d]);

  useToolStatus(result ? `${result.sa}:${result.sb}` : "Enter two non-zero numbers");

  return (
    <CalcLayout
      inputs={
        <>
          <p className="label">A : B</p>
          <div className="grid grid-cols-2 gap-3">
            <NumField label="A" value={a} onChange={setA} />
            <NumField label="B" value={b} onChange={setB} />
          </div>
          <p className="label mt-2">= C : D, leave one blank to solve</p>
          <div className="grid grid-cols-2 gap-3">
            <NumField label="C" value={c} onChange={setC} placeholder="?" />
            <NumField label="D" value={d} onChange={setD} placeholder="?" />
          </div>
        </>
      }
      results={
        <>
          <ResultCard primary label="Simplified ratio" value={result ? `${result.sa} : ${result.sb}` : "-"} copy={result ? `${result.sa}:${result.sb}` : undefined} />
          <ResultGrid>
            <ResultCard label="As a decimal" value={result ? fmt(result.decimal, 6) : "-"} sub={result ? `1 : ${fmt(1 / result.decimal, 6)}` : undefined} />
            <ResultCard
              label={result?.solved ? `Solved ${result.solved.key.toUpperCase()}` : "Proportion"}
              value={result?.solved ? fmt(result.solved.v, 6) : "-"}
              sub={result?.solved ? undefined : "Leave C or D empty to solve for it"}
              copy={result?.solved ? String(result.solved.v) : undefined}
            />
          </ResultGrid>
        </>
      }
    />
  );
}
