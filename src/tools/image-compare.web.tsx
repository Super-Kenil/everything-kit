"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeftRight, GitCompare, X } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { CompareView } from "@/components/tool/kit/compare-view";
import { Badge } from "@/components/tool/kit/display";
import { FileDropZone } from "@/components/tool/kit/files";
import { useObjectUrl } from "@/components/tool/kit/hooks";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Slider } from "@/components/tool/kit/slider";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { formatBytes } from "@/lib/files/helpers";
import { imageEngine } from "@/lib/images/image-engine";

export default function ImageCompareTool({ initial }: { initial?: { files?: File[] } }) {
  const [fileA, setFileA] = useState<File | null>(null);
  const [fileB, setFileB] = useState<File | null>(null);
  const [view, setView] = useState<"slider" | "side" | "diff">("slider");
  const [threshold, setThreshold] = useState(4);
  const [diff, setDiff] = useState<{
    blob: Blob;
    changed: number;
    sameSize: boolean;
    sizeA: { w: number; h: number };
    sizeB: { w: number; h: number };
  } | null>(null);

  const urlA = useObjectUrl(fileA);
  const urlB = useObjectUrl(fileB);
  const diffUrl = useObjectUrl(diff?.blob);
  const initRef = useRef(false);

  useEffect(() => {
    if (!initRef.current && initial?.files?.length) {
      initRef.current = true;
      setFileA(initial.files[0] ?? null);
      setFileB(initial.files[1] ?? null);
    }
  }, [initial]);

  useEffect(() => {
    if (!fileA || !fileB) {
      setDiff(null);
      return;
    }
    let alive = true;
    imageEngine
      .call<{
        blob: Blob;
        changed: number;
        sameSize: boolean;
        sizeA: { w: number; h: number };
        sizeB: { w: number; h: number };
      }>("diffImages", { a: fileA, b: fileB, threshold: threshold / 100, maxSide: 2000 })
      .then(
      (res) => {
        if (alive) setDiff(res);
      },
      () => {
        if (alive) setDiff(null);
      },
    );
    return () => {
      alive = false;
    };
  }, [fileA, fileB, threshold]);

  useToolStatus(
    diff
      ? `${(100 * diff.changed).toFixed(2)}% of pixels differ${diff.sameSize ? "" : " · sizes differ (B scaled to match)"}`
      : "Choose two images",
  );

  if (!(fileA && fileB)) {
    return (
      <ToolPage>
        <div className="grid gap-4 md:grid-cols-2">
          {fileA ? (
            <div className="card flex items-center gap-3 p-4">
              <Badge tone="accent">A</Badge>
              <span className="truncate font-semibold">{fileA.name}</span>
            </div>
          ) : (
            <FileDropZone
              compact
              onFiles={(files) => {
                setFileA(files[0] ?? null);
                if (files[1]) setFileB(files[1]);
              }}
              multiple
              accept="image/*"
              title="Image A"
              hint="Before / original"
              icon={GitCompare}
            />
          )}
          <FileDropZone
            compact
            onFiles={(files) => setFileB(files[0] ?? null)}
            accept="image/*"
            title="Image B"
            hint="After / changed"
            icon={GitCompare}
            paste={false}
          />
        </div>
      </ToolPage>
    );
  }

  return (
    <ToolPage wide>
      <ToolActions>
        <Button
          size="sm"
          variant="ghost"
          icon={ArrowLeftRight}
          onClick={() => {
            setFileA(fileB);
            setFileB(fileA);
          }}
        >
          Swap
        </Button>
        <Button
          size="sm"
          variant="ghost"
          icon={X}
          onClick={() => {
            setFileA(null);
            setFileB(null);
          }}
        >
          Reset
        </Button>
      </ToolActions>
      <div className="flex flex-wrap items-end gap-4">
        <SegmentedControl
          label="View"
          value={view}
          onChange={setView}
          options={[
            { value: "slider", label: "Slider" },
            { value: "side", label: "Side by side" },
            { value: "diff", label: "Difference" },
          ]}
        />
        {view === "diff" && (
          <Slider
            label="Sensitivity threshold"
            min={0}
            max={30}
            value={threshold}
            onChange={setThreshold}
            format={(v) => `${v}%`}
            className="min-w-[220px]"
          />
        )}
        {diff && (
          <div className="card card-accent ml-auto px-4 py-2">
            <span className="label">Changed pixels</span>
            <p className="font-mono text-[22px] font-black">{(100 * diff.changed).toFixed(2)}%</p>
          </div>
        )}
      </div>
      {view === "slider" && urlA && urlB && (
        <CompareView before={urlA} after={urlB} labels={["A", "B"]} className="card h-[min(68vh,720px)] p-0" />
      )}
      {view === "side" && (
        <div className="grid gap-3 md:grid-cols-2">
          {[
            [fileA, urlA, diff?.sizeA] as const,
            [fileB, urlB, diff?.sizeB] as const,
          ].map(([f, url, size], idx) => (
            <figure key={idx} className="card flex flex-col gap-2 p-2">
              {url && <img src={url} alt="" className="checker h-[56vh] w-full object-contain" />}
              <figcaption className="px-1 text-xs">
                <b>{idx ? "B" : "A"}</b> · {f.name} · {formatBytes(f.size)}
                {size ? ` · ${size.w} × ${size.h}` : ""}
              </figcaption>
            </figure>
          ))}
        </div>
      )}
      {view === "diff" && (
        <figure className="card p-2">
          {diffUrl ? (
            <img src={diffUrl} alt="Difference map" className="h-[60vh] w-full object-contain" />
          ) : (
            <p className="p-6 text-center text-sm">Computing…</p>
          )}
          <figcaption className="px-1 pt-2 text-xs text-secondary">
            Pink pixels differ by more than the threshold. Unchanged areas are shown in grey.
          </figcaption>
        </figure>
      )}
    </ToolPage>
  );
}
