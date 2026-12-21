"use client";

import { useEffect, useRef, useState } from "react";
import { Columns3, Download, X } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ErrorNotice, type ErrorInfo } from "@/components/tool/kit/display";
import { FileDropZone } from "@/components/tool/kit/files";
import { useObjectUrl } from "@/components/tool/kit/hooks";
import { Field } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { NumberInput } from "@/components/tool/kit/number-input";
import { PanelSection } from "@/components/tool/kit/panel";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Slider } from "@/components/tool/kit/slider";
import { toast } from "@/components/tool/kit/toast";
import { Toggle, ToggleGroup } from "@/components/ui/toggle";
import { baseName } from "@/lib/files";
import { buildZip, COMMON_ERRORS, describeError, downloadBlob } from "@/lib/files/helpers";
import { imageEngine } from "@/lib/images/image-engine";
import { gridTiles } from "@/lib/images/meta";

const GRID_PRESETS: Array<[string, number, number]> = [
  ["3 × 1", 3, 1],
  ["2 × 2", 2, 2],
  ["3 × 3", 3, 3],
  ["1 × 2", 1, 2],
  ["4 × 4", 4, 4],
];

type SplitFormat = "image/png" | "image/jpeg" | "image/webp";

export default function ImageSplitTool({ initial }: { initial?: { files?: File[] } }) {
  const [file, setFile] = useState<File | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [cols, setCols] = useState(3);
  const [rows, setRows] = useState(1);
  const [format, setFormat] = useState<SplitFormat>("image/png");
  const [quality, setQuality] = useState(92);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ErrorInfo | null>(null);
  const url = useObjectUrl(file);
  const initRef = useRef(false);

  useEffect(() => {
    if (!initRef.current && initial?.files?.[0]) {
      initRef.current = true;
      setFile(initial.files[0]);
    }
  }, [initial]);

  useEffect(() => {
    if (!file) return;
    imageEngine.call<{ width: number; height: number }>("probe", { file }).then(
      (meta) => setSize({ w: meta.width, h: meta.height }),
      (err) => setError(describeError(err, COMMON_ERRORS.imageDecode)),
    );
  }, [file]);

  const tiles = size ? gridTiles(size.w, size.h, cols, rows) : [];
  useToolStatus(size ? `${tiles.length} tiles of about ${tiles[0]?.w} × ${tiles[0]?.h}` : "Drop an image");

  const handleDownload = async () => {
    if (!file) return;
    setBusy(true);
    try {
      const rendered = await imageEngine.call<Array<{ row: number; col: number; blob: Blob }>>("splitImage", { file, cols, rows, format, quality: quality / 100 });
      const ext = format === "image/jpeg" ? "jpg" : format.split("/")[1];
      const stem = baseName(file.name);
      const zip = await buildZip(
        rendered.map((tile) => ({
          name: `${stem}-${String(tile.row * cols + tile.col + 1).padStart(2, "0")}-r${tile.row + 1}c${tile.col + 1}.${ext}`,
          data: tile.blob,
        })),
      );
      downloadBlob(zip, `${stem}-tiles.zip`);
      toast(`Split into ${rendered.length} tiles`);
    } catch (err) {
      setError(describeError(err, COMMON_ERRORS.imageEncode));
    } finally {
      setBusy(false);
    }
  };

  if (!file) {
    return (
      <div className="p-4 md:p-8">
        <FileDropZone
          onFiles={(files) => setFile(files[0] ?? null)}
          accept="image/*"
          title="Drop an image to split"
          hint="Cut a panorama into carousel slides or a photo into a grid. Tiles download as a ZIP."
          icon={Columns3}
        />
      </div>
    );
  }

  const panel = (
    <>
      <PanelSection title="Grid">
        <ToggleGroup
          aria-label="Grid presets"
          className="flex-wrap gap-1.5"
          value={GRID_PRESETS.filter(([, c, r]) => cols === c && rows === r).map(([label]) => label)}
          onValueChange={(next) => {
            const found = GRID_PRESETS.find(([label]) => label === next[0]);
            if (found) {
              setCols(found[1]);
              setRows(found[2]);
            }
          }}
        >
          {GRID_PRESETS.map(([label]) => (
            <Toggle key={label} value={label} variant="solid" size="xs" className="rounded-full">
              {label}
            </Toggle>
          ))}
        </ToggleGroup>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Columns">{(id) => <NumberInput id={id} value={cols} min={1} max={20} onChange={setCols} />}</Field>
          <Field label="Rows">{(id) => <NumberInput id={id} value={rows} min={1} max={20} onChange={setRows} />}</Field>
        </div>
      </PanelSection>
      <PanelSection title="Output">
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
        {format !== "image/png" && (
          <Slider label="Quality" min={40} max={100} value={quality} onChange={setQuality} format={(v) => `${v}%`} />
        )}
      </PanelSection>
    </>
  );

  return (
    <ToolLayout panel={panel} panelTitle="Split">
      <ToolActions>
        <Button
          size="sm"
          variant="ghost"
          icon={X}
          onClick={() => {
            setFile(null);
            setSize(null);
          }}
        >
          Close
        </Button>
        <Button variant="primary" icon={Download} onClick={handleDownload} loading={busy} disabled={!size}>
          Download {tiles.length} tiles
        </Button>
      </ToolActions>
      <div className="flex h-full items-center justify-center p-6">
        {error && <ErrorNotice error={error} />}
        {url && size && (
          <div
            className="relative max-h-full max-w-full"
            style={{ aspectRatio: `${size.w} / ${size.h}`, height: "min(100%, 70vh)" }}
          >
            <img src={url} alt="" className="card size-full object-fill p-0" />
            <div className="pointer-events-none absolute inset-0" aria-hidden="true">
              {tiles.map((tile, idx) => (
                <div
                  key={idx}
                  className="absolute flex items-start justify-start border-2 border-dashed border-white/90 shadow-[inset_0_0_0_1px_rgba(0,0,0,.5)]"
                  style={{
                    left: `${(tile.x / size.w) * 100}%`,
                    top: `${(tile.y / size.h) * 100}%`,
                    width: `${(tile.w / size.w) * 100}%`,
                    height: `${(tile.h / size.h) * 100}%`,
                  }}
                >
                  <span className="m-1.5 border-2 border-[#111] bg-[var(--cat)] px-1.5 font-mono text-xs font-black text-[#111]">
                    {idx + 1}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </ToolLayout>
  );
}
