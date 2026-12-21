"use client";

import { useEffect, useState } from "react";
import { GitCompareArrows, X } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { Badge } from "@/components/tool/kit/display";
import { FileDropZone } from "@/components/tool/kit/files";
import { ProgressBar } from "@/components/tool/kit/progress";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { cn } from "@/lib/utils";
import { useIncomingFiles } from "@/lib/use-files";
import { formatBytes, hashBytes } from "@/lib/files/helpers";

type Result = {
  identical: boolean;
  differing: number;
  firstDiff: number;
  hashA: string;
  hashB: string;
  contextStart: number;
  contextA: number[];
  contextB: number[];
};

const CONTEXT = 16;

async function compareFiles(a: File, b: File): Promise<Result> {
  const [bufferA, bufferB] = await Promise.all([a.arrayBuffer(), b.arrayBuffer()]);
  const bytesA = new Uint8Array(bufferA);
  const bytesB = new Uint8Array(bufferB);
  const shared = Math.min(bytesA.length, bytesB.length);
  let firstDiff = -1;
  let differing = 0;
  for (let i = 0; i < shared; i++) {
    if (bytesA[i] !== bytesB[i]) {
      if (firstDiff < 0) firstDiff = i;
      differing++;
    }
  }
  differing += Math.abs(bytesA.length - bytesB.length);
  if (firstDiff < 0 && bytesA.length !== bytesB.length) firstDiff = shared;
  const [hashA, hashB] = await Promise.all([hashBytes("SHA-256", bufferA), hashBytes("SHA-256", bufferB)]);
  const start = Math.max(0, (firstDiff < 0 ? 0 : firstDiff) - CONTEXT);
  return {
    identical: differing === 0,
    differing,
    firstDiff: Math.max(0, firstDiff),
    hashA: hashA.hex,
    hashB: hashB.hex,
    contextStart: start,
    contextA: Array.from(bytesA.subarray(start, start + CONTEXT * 3)),
    contextB: Array.from(bytesB.subarray(start, start + CONTEXT * 3)),
  };
}

export default function FileCompare() {
  const [a, setA] = useState<File | null>(null);
  const [b, setB] = useState<File | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);

  useIncomingFiles((files) => {
    setA(files[0] ?? null);
    setB(files[1] ?? null);
  });

  useEffect(() => {
    if (!a || !b) {
      setResult(null);
      return;
    }
    let active = true;
    setBusy(true);
    compareFiles(a, b)
      .then((next) => active && setResult(next))
      .catch(() => {})
      .finally(() => active && setBusy(false));
    return () => {
      active = false;
    };
  }, [a, b]);

  useToolStatus(busy ? { text: "Comparing…", tone: "busy" } : result ? (result.identical ? "Identical" : `Different from byte ${result.firstDiff.toLocaleString()}`) : "Choose two files");

  const slot = (file: File | null, set: (file: File | null) => void, label: "A" | "B") =>
    file ? (
      <div className="card flex items-center gap-3 p-4">
        <Badge tone="accent" className="font-mono">{label}</Badge>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{file.name}</p>
          <p className="text-xs text-secondary">
            {formatBytes(file.size)}
            {" · "}
            {file.size.toLocaleString()}
            {" bytes"}
          </p>
        </div>
        <Button size="xs" variant="ghost" icon={X} onClick={() => set(null)}>
          Change
        </Button>
      </div>
    ) : (
      <FileDropZone compact onFiles={(files) => (set(files[0]), label === "A" && files[1] && setB(files[1]))} multiple={label === "A"} title={`File ${label}`} icon={GitCompareArrows} paste={false} />
    );

  return (
    <ToolPage>
      <ToolActions>
        {(a || b) && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setA(null);
              setB(null);
            }}
          >
            Reset
          </Button>
        )}
      </ToolActions>
      <div className="grid gap-3 md:grid-cols-2">
        {slot(a, setA, "A")}
        {slot(b, setB, "B")}
      </div>
      {busy && <ProgressBar value={null} label="Comparing" />}
      {result && (
        <>
          <section className={cn("card p-6 text-center", result.identical && "card-accent")} aria-live="polite">
            <p className="text-[32px] font-black tracking-tight uppercase">{result.identical ? "Identical" : "Different"}</p>
            <p className="mt-1 text-sm">
              {result.identical
                ? "Every byte matches."
                : `${result.differing.toLocaleString()} byte${result.differing === 1 ? "" : "s"} differ. First difference at offset ${result.firstDiff.toLocaleString()} (0x${result.firstDiff.toString(16)}).`}
            </p>
          </section>
          <section className="card flex flex-col gap-2 p-5 font-mono text-[12px]">
            <span className="label font-sans">SHA-256</span>
            <p className="break-all">
              <b>A</b> {result.hashA}
            </p>
            <p className="break-all">
              <b>B</b> {result.hashB}
            </p>
          </section>
          {!result.identical && result.contextA.length > 0 && (
            <section className="card overflow-x-auto p-5 font-mono text-[12px]">
              <span className="label mb-2 block font-sans">Bytes around the first difference</span>
              {(["A", "B"] as const).map((label) => {
                const context = label === "A" ? result.contextA : result.contextB;
                return (
                  <p className="whitespace-nowrap" key={label}>
                    <b className="mr-2">{label}</b>
                    <span className="mr-3 text-secondary">{result.contextStart.toString(16).padStart(8, "0")}</span>
                    {context.map((byte, index) => (
                      <span className={cn("mr-1", result.contextStart + index === result.firstDiff && "bg-[var(--cat)] px-0.5 font-bold text-[#111]")} key={index}>
                        {byte.toString(16).padStart(2, "0")}
                      </span>
                    ))}
                  </p>
                );
              })}
            </section>
          )}
        </>
      )}
    </ToolPage>
  );
}
