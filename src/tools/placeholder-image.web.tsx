"use client";

import { useMemo, useState } from "react";
import { ArrowLeftRight, Download } from "lucide-react";
import { Button, CopyButton, IconButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ColorInput } from "@/components/tool/kit/color-input";
import { Field, Textarea } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { NumberInput } from "@/components/tool/kit/number-input";
import { PanelSection } from "@/components/tool/kit/panel";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { toast } from "@/components/tool/kit/toast";
import { Button as ShadcnButton } from "@/components/ui/button";
import { downloadBlob, downloadText } from "@/lib/design/helpers";
import { placeholderSvg } from "@/lib/design/sprite";

type ExportFmt = "image/png" | "image/jpeg" | "image/webp" | "svg";
type PatternKind = "none" | "cross" | "grid";

const PRESETS = [
  { label: "OG 1200×630", w: 1200, h: 630 },
  { label: "HD 1920×1080", w: 1920, h: 1080 },
  { label: "Square 1080", w: 1080, h: 1080 },
  { label: "Story 1080×1920", w: 1080, h: 1920 },
  { label: "Avatar 400×400", w: 400, h: 400 },
  { label: "Card 800×600", w: 800, h: 600 },
  { label: "Ad 728×90", w: 728, h: 90 },
  { label: "Rect 300×250", w: 300, h: 250 },
  { label: "Sky 160×600", w: 160, h: 600 },
] as const;

const EXT_MAP: Record<ExportFmt, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  svg: "svg",
};

function clampDim(n: number): number {
  if (!Number.isFinite(n)) return 1;
  return Math.max(1, Math.min(8000, Math.round(n)));
}

export default function PlaceholderImageGenerator() {
  const [width, setWidth] = useState(800);
  const [height, setHeight] = useState(600);
  const [text, setText] = useState("");
  const [bg, setBg] = useState("#E5E5E5");
  const [fg, setFg] = useState("#555555");
  const [pattern, setPattern] = useState<PatternKind>("none");
  const [format, setFormat] = useState<ExportFmt>("image/png");
  const [busy, setBusy] = useState(false);

  const w = clampDim(width);
  const h = clampDim(height);
  const displayText = text.trim() ? text : `${w} × ${h}`;

  const fontSize = useMemo(() => {
    const lines = displayText.split("\n");
    const maxLen = Math.max(4, ...lines.map((l) => l.length));
    return Math.max(
      10,
      Math.round(Math.min(w / (0.62 * maxLen), h / Math.max(3, lines.length * 1.6)))
    );
  }, [displayText, w, h]);

  const svg = useMemo(
    () =>
      placeholderSvg({
        width: w,
        height: h,
        bg,
        fg,
        text: displayText,
        fontSize,
        pattern,
      }),
    [w, h, bg, fg, displayText, fontSize, pattern]
  );

  const dataUri = useMemo(
    () => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
    [svg]
  );

  const onDownload = async () => {
    const filename = `placeholder-${w}x${h}.${EXT_MAP[format]}`;
    if (format === "svg") {
      downloadText(svg, filename, "image/svg+xml;charset=utf-8");
      toast(`Downloaded ${filename}`, "success");
      return;
    }

    setBusy(true);
    try {
      const img = new Image();
      img.decoding = "async";
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("Could not render placeholder image"));
        img.src = dataUri;
      });
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d")!;
      if (format === "image/jpeg") {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
      }
      ctx.drawImage(img, 0, 0, w, h);
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error("Image encoding failed"))),
          format,
          0.92
        )
      );
      downloadBlob(blob, filename);
      toast(`Downloaded ${filename}`, "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Download failed", "error");
    } finally {
      setBusy(false);
    }
  };

  useToolStatus(`${w} × ${h} px · ${EXT_MAP[format].toUpperCase()} · ${svg.length} B SVG`);

  return (
    <>
      <ToolActions>
        <CopyButton text={svg} label="Copy SVG" />
        <CopyButton text={dataUri} label="Copy data URI" />
        <Button variant="primary" icon={Download} loading={busy} onClick={onDownload}>
          Download {EXT_MAP[format].toUpperCase()}
        </Button>
      </ToolActions>

      <ToolLayout
        panelWidth={316}
        panel={
          <>
            <PanelSection title="Presets">
              <div className="flex flex-wrap gap-1.5">
                {PRESETS.map((p) => (
                  <ShadcnButton
                    key={p.label}
                    type="button"
                    variant={w === p.w && h === p.h ? "default" : "outline"}
                    size="xs"
                    onClick={() => {
                      setWidth(p.w);
                      setHeight(p.h);
                    }}
                    className="text-[11px] font-semibold"
                  >
                    {p.label}
                  </ShadcnButton>
                ))}
              </div>
            </PanelSection>

            <PanelSection
              title="Dimensions"
              actions={
                <IconButton
                  icon={ArrowLeftRight}
                  label="Swap width and height"
                  size="xs"
                  onClick={() => {
                    setWidth(h);
                    setHeight(w);
                  }}
                />
              }
            >
              <div className="grid grid-cols-2 gap-2.5">
                <Field label="Width">
                  <NumberInput
                    value={width}
                    onChange={(v) => setWidth(clampDim(v))}
                    min={1}
                    max={8000}
                    suffix="px"
                  />
                </Field>
                <Field label="Height">
                  <NumberInput
                    value={height}
                    onChange={(v) => setHeight(clampDim(v))}
                    min={1}
                    max={8000}
                    suffix="px"
                  />
                </Field>
              </div>
            </PanelSection>

            <PanelSection title="Appearance">
              <Field label="Custom text" hint="Leave blank to show dimensions">
                <Textarea
                  rows={2}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={`${w} × ${h}`}
                />
              </Field>
              <Field label="Background color">
                <ColorInput label="Background color" value={bg} onChange={setBg} />
              </Field>
              <Field label="Text & line color">
                <ColorInput label="Text color" value={fg} onChange={setFg} />
              </Field>
              <Field label="Pattern overlay">
                <SegmentedControl
                  label="Pattern overlay"
                  value={pattern}
                  onChange={setPattern}
                  options={[
                    { value: "none", label: "None" },
                    { value: "cross", label: "Cross" },
                    { value: "grid", label: "Grid" },
                  ]}
                />
              </Field>
            </PanelSection>

            <PanelSection title="Export format">
              <SegmentedControl
                label="Export format"
                value={format}
                onChange={setFormat}
                options={[
                  { value: "image/png", label: "PNG" },
                  { value: "image/jpeg", label: "JPG" },
                  { value: "image/webp", label: "WebP" },
                  { value: "svg", label: "SVG" },
                ]}
              />
            </PanelSection>
          </>
        }
      >
        <div className="flex h-full flex-col items-center justify-center gap-3 p-6">
          <div className="checker card-flat flex max-h-[75vh] max-w-full items-center justify-center overflow-hidden p-4">
            <img
              src={dataUri}
              alt={`Placeholder ${w} × ${h}`}
              width={w}
              height={h}
              className="max-h-[65vh] max-w-full border border-ink/20 object-contain shadow-sm"
            />
          </div>
          <p className="font-mono text-xs text-muted tabular-nums">
            {w} × {h} px · font {fontSize}px
          </p>
        </div>
      </ToolLayout>
    </>
  );
}
