"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Pipette, X } from "lucide-react";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { FileDropZone } from "@/components/tool/kit/files";
import { useObjectUrl } from "@/components/tool/kit/hooks";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Slider } from "@/components/tool/kit/slider";
import { toast } from "@/components/tool/kit/toast";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { Button as ShadcnButton } from "@/components/ui/button";
import { copyText, presetNumber, type ToolPreset } from "@/lib/design/helpers";
import { extractPaletteFromFile, type PaletteSwatch } from "@/lib/design/palette";
import { useIncomingFiles } from "@/lib/use-files";

const toHex = (s: { r: number; g: number; b: number }) =>
  `#${[s.r, s.g, s.b].map((c) => c.toString(16).padStart(2, "0")).join("")}`;

function toHsl({ r, g, b }: { r: number; g: number; b: number }) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;
  const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d) {
    h = max === rn ? ((gn - bn) / d) % 6 : max === gn ? (bn - rn) / d + 2 : (rn - gn) / d + 4;
  }
  return `hsl(${Math.round((60 * h + 360) % 360)} ${Math.round(100 * sat)}% ${Math.round(100 * l)}%)`;
}

export default function ColorExtractor({ preset }: { preset?: ToolPreset }) {
  const [file, setFile] = useState<File | null>(null);
  const [count, setCount] = useState(() => presetNumber(preset, "count") ?? 8);
  const [palette, setPalette] = useState<PaletteSwatch[]>([]);
  const [picked, setPicked] = useState<PaletteSwatch | null>(null);
  const [format, setFormat] = useState<"hex" | "rgb" | "hsl">("hex");
  const url = useObjectUrl(file);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useIncomingFiles(
    useCallback((files: File[]) => {
      if (files[0]) setFile(files[0]);
    }, [])
  );

  useEffect(() => {
    if (!file) return;
    let active = true;
    extractPaletteFromFile(file, count).then(
      (res) => {
        if (active) setPalette(res);
      },
      () => toast("This image couldn't be read", "error")
    );
    return () => {
      active = false;
    };
  }, [file, count]);

  useToolStatus(palette.length ? `${palette.length} dominant colors` : "Drop an image");

  const formatColor = (s: { r: number; g: number; b: number }) =>
    format === "hex" ? toHex(s) : format === "rgb" ? `rgb(${s.r} ${s.g} ${s.b})` : toHsl(s);

  const cssVars = `:root {\n${palette.map((s, idx) => `  --color-${idx + 1}: ${formatColor(s)};`).join("\n")}\n}`;

  if (!file) {
    return (
      <ToolPage>
        <FileDropZone
          onFiles={(files) => setFile(files[0] ?? null)}
          accept="image/*"
          title="Drop an image"
          hint="Get its dominant colors as HEX, RGB or HSL, and click anywhere on the image to pick an exact pixel."
          icon={Pipette}
        />
      </ToolPage>
    );
  }

  return (
    <ToolPage wide>
      <ToolActions>
        <Button
          size="sm"
          variant="ghost"
          icon={X}
          onClick={() => {
            setFile(null);
            setPalette([]);
            setPicked(null);
          }}
        >
          Close
        </Button>
        <CopyButton text={cssVars} label="Copy CSS" />
      </ToolActions>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="flex flex-col gap-2">
          {url && (
            <img
              ref={imgRef}
              src={url}
              alt="Click to pick a color"
              onClick={(e) => {
                const img = imgRef.current;
                if (!img) return;
                const rect = img.getBoundingClientRect();
                const canvas = document.createElement("canvas");
                canvas.width = img.naturalWidth;
                canvas.height = img.naturalHeight;
                const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
                ctx.drawImage(img, 0, 0);
                const x = Math.floor(((e.clientX - rect.left) / rect.width) * img.naturalWidth);
                const y = Math.floor(((e.clientY - rect.top) / rect.height) * img.naturalHeight);
                const data = ctx.getImageData(x, y, 1, 1).data;
                const swatch = { r: data[0], g: data[1], b: data[2], share: 0 };
                setPicked(swatch);
                copyText(toHex(swatch)).then((ok) => ok && toast(`${toHex(swatch)} copied`));
              }}
              className="card max-h-[460px] w-full cursor-crosshair object-contain p-0"
            />
          )}
          <p className="text-xs text-secondary">Click the image to sample a pixel. The color is copied.</p>
          {picked && (
            <div className="card flex items-center gap-3 p-3">
              <span className="size-10 shrink-0 border border-border" style={{ background: toHex(picked) }} />
              <code className="font-mono text-sm font-bold">{formatColor(picked)}</code>
              <span className="ml-auto">
                <CopyButton iconOnly size="xs" text={formatColor(picked)} />
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end gap-4">
            <Slider
              label="Colors"
              min={2}
              max={16}
              value={count}
              onChange={setCount}
              className="min-w-[200px] flex-1"
            />
            <SegmentedControl
              label="Format"
              value={format}
              onChange={setFormat}
              options={[
                { value: "hex", label: "HEX" },
                { value: "rgb", label: "RGB" },
                { value: "hsl", label: "HSL" },
              ]}
            />
          </div>

          <div className="flex h-16 overflow-hidden border border-border" aria-hidden>
            {palette.map((s, idx) => (
              <div key={idx} style={{ background: toHex(s), flex: Math.max(0.04, s.share) }} />
            ))}
          </div>

          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {palette.map((s, idx) => {
              const formatted = formatColor(s);
              return (
                <li key={idx}>
                  <ShadcnButton
                    type="button"
                    variant="ghost"
                    onClick={() => copyText(formatted).then((ok) => ok && toast(`${formatted} copied`))}
                    className="card group flex h-auto w-full flex-col items-stretch overflow-hidden p-0 text-left font-normal"
                  >
                    <span
                      className="flex h-20 items-end p-2 font-mono text-[11px] font-bold"
                      style={{
                        background: toHex(s),
                        color: (299 * s.r + 587 * s.g + 114 * s.b) / 1000 > 140 ? "#111" : "#fff",
                      }}
                    >
                      {Math.round(100 * s.share)}%
                    </span>
                    <span className="border-t border-border px-2.5 py-2 font-mono text-[12px] font-bold">
                      {formatted}
                    </span>
                  </ShadcnButton>
                </li>
              );
            })}
          </ul>

          <pre className="card overflow-x-auto p-3 font-mono text-[12px]">{cssVars}</pre>
        </div>
      </div>
    </ToolPage>
  );
}
