"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Layers, Plus } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ColorInput } from "@/components/tool/kit/color-input";
import { ErrorNotice, type ErrorInfo } from "@/components/tool/kit/display";
import { FileDropZone, useFilePicker } from "@/components/tool/kit/files";
import { useDebounced, useObjectUrl } from "@/components/tool/kit/hooks";
import { Field } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { PanelSection } from "@/components/tool/kit/panel";
import { ReorderList } from "@/components/tool/kit/reorder-list";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Slider } from "@/components/tool/kit/slider";
import { presetString } from "@/lib/design/helpers";
import { COMMON_ERRORS, describeError, downloadBlob, formatBytes, timestampSuffix } from "@/lib/files/helpers";
import { imageEngine } from "@/lib/images/image-engine";

interface CombineItem {
  id: string;
  file: File;
}

type CombineFormat = "image/png" | "image/jpeg" | "image/webp";

function Thumb({ file }: { file: File }) {
  const url = useObjectUrl(file);
  return url ? <img src={url} alt="" className="size-10 shrink-0 border border-border object-cover" /> : null;
}

export default function ImageCombineTool({
  initial,
  preset,
}: {
  initial?: { files?: File[] };
  preset?: Record<string, unknown>;
}) {
  const [items, setItems] = useState<CombineItem[]>([]);
  const [direction, setDirection] = useState<"horizontal" | "vertical">(
    presetString(preset, "direction", ["horizontal", "vertical"] as const) ?? "horizontal",
  );
  const [gap, setGap] = useState(0);
  const [bg, setBg] = useState("#ffffff");
  const [transparent, setTransparent] = useState(false);
  const [align, setAlign] = useState<"start" | "center" | "end">("center");
  const [matchSize, setMatchSize] = useState(true);
  const [format, setFormat] = useState<CombineFormat>("image/png");
  const [result, setResult] = useState<{ blob: Blob; width: number; height: number } | null>(null);
  const [error, setError] = useState<ErrorInfo | null>(null);
  const outUrl = useObjectUrl(result?.blob);

  const addFiles = (files: File[]) => {
    setItems((prev) => [
      ...prev,
      ...files
        .filter((f) => f.type.startsWith("image/"))
        .map((file) => ({ id: Math.random().toString(36).slice(2), file })),
    ]);
  };

  const { open, input } = useFilePicker({ accept: "image/*", multiple: true, onFiles: addFiles });
  const initRef = useRef(false);

  useEffect(() => {
    if (!initRef.current && initial?.files?.length) {
      initRef.current = true;
      addFiles(initial.files);
    }
  }, [initial]);

  const key = useDebounced(
    JSON.stringify([items.map((item) => item.id), direction, gap, bg, transparent, align, matchSize, format]),
    250,
  );

  useEffect(() => {
    if (items.length < 1) {
      setResult(null);
      return;
    }
    let alive = true;
    imageEngine
      .call<{ blob: Blob; width: number; height: number }>("combineImages", {
        files: items.map((i) => i.file),
        direction,
        gap,
        background: transparent ? "transparent" : bg,
        align,
        matchSize,
        format,
        quality: 0.92,
      })
      .then(
        (out) => {
          if (alive) {
            setResult(out);
            setError(null);
          }
        },
        (err) => {
          if (alive) setError(describeError(err, COMMON_ERRORS.imageEncode));
        },
      );
    return () => {
      alive = false;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  useToolStatus(
    result ? `${result.width} × ${result.height} · ${formatBytes(result.blob.size)}` : "Add images to combine",
  );

  if (!items.length) {
    return (
      <div className="p-4 md:p-8">
        <FileDropZone
          onFiles={addFiles}
          multiple
          accept="image/*"
          title="Drop images to combine"
          hint="Stitch screenshots side by side or stack photos into one tall image."
          icon={Layers}
        />
      </div>
    );
  }

  const panel = (
    <>
      <PanelSection title="Layout">
        <SegmentedControl
          label="Direction"
          value={direction}
          onChange={setDirection}
          options={[
            { value: "horizontal", label: "Side by side" },
            { value: "vertical", label: "Stacked" },
          ]}
        />
        <Checkbox label={direction === "horizontal" ? "Match heights" : "Match widths"} checked={matchSize} onChange={setMatchSize} />
        <Field label="Align">
          <SegmentedControl
            label="Align"
            size="xs"
            value={align}
            onChange={setAlign}
            options={[
              { value: "start", label: direction === "horizontal" ? "Top" : "Left" },
              { value: "center", label: "Center" },
              { value: "end", label: direction === "horizontal" ? "Bottom" : "Right" },
            ]}
          />
        </Field>
        <Slider label="Gap" min={0} max={200} value={gap} onChange={setGap} format={(v) => `${v}px`} />
        <Checkbox label="Transparent background" checked={transparent} onChange={setTransparent} />
        {!transparent && <ColorInput label="Background" value={bg} onChange={setBg} />}
        <SegmentedControl
          label="Format"
          value={format}
          onChange={setFormat}
          options={[
            { value: "image/png", label: "PNG" },
            { value: "image/jpeg", label: "JPEG" },
            { value: "image/webp", label: "WebP" },
          ]}
        />
      </PanelSection>
      <PanelSection title={`Order (${items.length})`}>
        <ReorderList
          label="Image order"
          items={items}
          setItems={setItems}
          keyOf={(item) => item.id}
          render={(item) => (
            <span className="flex items-center gap-2">
              <Thumb file={item.file} />
              <span className="truncate text-xs">{item.file.name}</span>
            </span>
          )}
        />
        <Button size="sm" variant="ghost" icon={Plus} onClick={open}>
          Add images
        </Button>
        {input}
      </PanelSection>
    </>
  );

  return (
    <ToolLayout panel={panel} panelTitle="Combine" panelWidth={320}>
      <ToolActions>
        <Button size="sm" variant="ghost" onClick={() => setItems([])}>
          Clear
        </Button>
        <Button
          variant="primary"
          icon={Download}
          disabled={!result}
          onClick={() =>
            result && downloadBlob(result.blob, `combined-${timestampSuffix()}.${format === "image/jpeg" ? "jpg" : format.split("/")[1]}`)
          }
        >
          Download
        </Button>
      </ToolActions>
      <div className="flex h-full items-center justify-center p-6">
        {error ? (
          <ErrorNotice error={error} />
        ) : (
          outUrl && <img src={outUrl} alt="Combined result" className="card checker max-h-full max-w-full object-contain p-0" />
        )}
      </div>
    </ToolLayout>
  );
}
