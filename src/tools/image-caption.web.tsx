"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { Download, ImageIcon, RotateCcw } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ColorInput } from "@/components/tool/kit/color-input";
import { FileDropZone } from "@/components/tool/kit/files";
import { Field, Textarea } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { PanelSection } from "@/components/tool/kit/panel";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Select } from "@/components/tool/kit/select";
import { Slider } from "@/components/tool/kit/slider";
import { cn } from "@/lib/utils";
import { Radio, RadioGroup } from "@/components/ui/radio-group";
import { downloadBlob, presetString, type ToolPreset } from "@/lib/design/helpers";
import { canvasToBlob } from "@/lib/image";
import { useIncomingFiles } from "@/lib/use-files";

const FONTS: Record<string, string> = {
  impact: 'Impact, Haettenschweiler, "Arial Narrow Bold", "Franklin Gothic Bold", sans-serif',
  sans: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  mono: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace',
  hand: '"Comic Sans MS", "Marker Felt", "Segoe Print", cursive',
};

type CaptionOptions = {
  mode: "meme" | "caption" | "text";
  top: string;
  bottom: string;
  caption: string;
  captionAt: "top" | "bottom";
  text: string;
  spot: string;
  font: string;
  size: number;
  color: string;
  stroke: boolean;
  strokeColor: string;
  bar: string;
  upper: boolean;
};

function wrapText(text: string, maxWidth: number, measure: (s: string) => number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (measure(next) <= maxWidth) {
        line = next;
        continue;
      }
      if (line) lines.push(line);
      if (measure(word) <= maxWidth) {
        line = word;
      } else {
        let acc = "";
        for (const ch of word) {
          if (acc && measure(acc + ch) > maxWidth) {
            lines.push(acc);
            acc = "";
          }
          acc += ch;
        }
        line = acc;
      }
    }
    lines.push(line);
  }
  return lines;
}

export default function ImageCaptionTool({ preset }: { preset?: ToolPreset }) {
  const mode = presetString(preset, "mode", ["meme", "caption", "text"] as const) ?? "meme";
  const [file, setFile] = useState<File | null>(null);
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [opts, setOpts] = useState<CaptionOptions>({
    mode,
    top: "When the tool runs on-device",
    bottom: "and nothing gets uploaded",
    caption: "Write a caption",
    captionAt: "top",
    text: "Your text",
    spot: "bc",
    font: mode === "meme" ? "impact" : "sans",
    size: mode === "meme" ? 9 : 5,
    color: mode === "caption" ? "#111111" : "#FFFFFF",
    stroke: mode !== "caption",
    strokeColor: "#000000",
    bar: "#FFFFFF",
    upper: mode === "meme",
  });
  const [format, setFormat] = useState("image/jpeg");
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const setOpt = <K extends keyof CaptionOptions>(key: K, value: CaptionOptions[K]) => setOpts((prev) => ({ ...prev, [key]: value }));

  const openFiles = async (files: File[]) => {
    const next = files[0];
    if (!next) return;
    try {
      setBitmap(await createImageBitmap(next, { imageOrientation: "from-image" }));
      setFile(next);
      setError(null);
    } catch {
      setError("This file couldn't be opened as an image.");
    }
  };

  useIncomingFiles(openFiles);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!bitmap || !canvas) return;
    const width = bitmap.width;
    const fontSize = Math.max(12, (width * opts.size) / 100);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const font = (px: number) => `${opts.mode === "meme" ? 400 : 700} ${px}px ${FONTS[opts.font]}`;
    const transform = (s: string) => (opts.upper ? s.toUpperCase() : s);
    ctx.font = font(fontSize);
    const pad = 0.5 * fontSize;
    const captionLines = opts.mode === "caption" && opts.caption.trim() ? wrapText(transform(opts.caption), width - 2 * pad, (s) => ctx.measureText(s).width) : [];
    const barHeight = captionLines.length ? captionLines.length * fontSize * 1.2 + 2 * pad : 0;
    canvas.width = width;
    canvas.height = bitmap.height + barHeight;
    const c = canvas.getContext("2d");
    if (!c) return;
    const offset = opts.captionAt === "top" ? barHeight : 0;
    if (barHeight) {
      c.fillStyle = opts.bar;
      c.fillRect(0, opts.captionAt === "top" ? 0 : bitmap.height, width, barHeight);
    }
    c.drawImage(bitmap, 0, offset);
    c.font = font(fontSize);
    c.lineJoin = "round";

    const drawLines = (lines: string[], x: number, y: number, align: CanvasTextAlign, at: "top" | "middle" | "bottom", stroke: boolean, fill: string) => {
      c.textAlign = align;
      c.textBaseline = "middle";
      const step = 1.15 * fontSize;
      const block = lines.length * step;
      const first = at === "top" ? y + step / 2 : at === "bottom" ? y - block + step / 2 : y - block / 2 + step / 2;
      lines.forEach((line, index) => {
        const lineY = first + index * step;
        if (stroke) {
          c.strokeStyle = opts.strokeColor;
          c.lineWidth = Math.max(2, fontSize / 8);
          c.strokeText(line, x, lineY);
        }
        c.fillStyle = fill;
        c.fillText(line, x, lineY);
      });
    };
    const measure = (s: string) => c.measureText(s).width;

    if (opts.mode === "meme") {
      const maxWidth = width - 2 * pad;
      if (opts.top.trim()) drawLines(wrapText(transform(opts.top), maxWidth, measure), width / 2, offset + pad, "center", "top", opts.stroke, opts.color);
      if (opts.bottom.trim()) drawLines(wrapText(transform(opts.bottom), maxWidth, measure), width / 2, offset + bitmap.height - pad, "center", "bottom", opts.stroke, opts.color);
    } else if (opts.mode === "caption") {
      if (captionLines.length) drawLines(captionLines, width / 2, (opts.captionAt === "top" ? 0 : bitmap.height) + barHeight / 2, "center", "middle", false, opts.color);
    } else if (opts.text.trim()) {
      const [vertical, horizontal] = [opts.spot[0], opts.spot[1]];
      const x = horizontal === "l" ? pad : horizontal === "r" ? width - pad : width / 2;
      const y = vertical === "t" ? pad : vertical === "b" ? bitmap.height - pad : bitmap.height / 2;
      drawLines(
        wrapText(transform(opts.text), 0.9 * width, measure),
        x,
        y,
        horizontal === "l" ? "left" : horizontal === "r" ? "right" : "center",
        vertical === "t" ? "top" : vertical === "b" ? "bottom" : "middle",
        opts.stroke,
        opts.color
      );
    }
  }, [bitmap, opts]);

  useToolStatus(error ? { text: error, tone: "error" } : bitmap ? `${bitmap.width} × ${bitmap.height}` : "Drop an image");

  const exportImage = async () => {
    if (!canvasRef.current || !file) return;
    try {
      const blob = await canvasToBlob(canvasRef.current, format, 0.92);
      downloadBlob(blob, `${file.name.replace(/\.[^.]+$/, "")}-${opts.mode}.${format === "image/png" ? "png" : "jpg"}`);
    } catch {
      setError("The image couldn't be encoded.");
    }
  };

  if (!bitmap) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6">
        <FileDropZone
          onFiles={openFiles}
          accept="image/*"
          title="Drop an image"
          hint="Add meme text, a caption bar or a text overlay. Nothing is uploaded."
          icon={ImageIcon}
        />
        {error && <p className="text-sm font-bold text-danger">{error}</p>}
      </div>
    );
  }

  const textField = (label: string, key: "top" | "bottom" | "caption" | "text") => (
    <Field label={label}>{(id) => <Textarea id={id} rows={2} value={opts[key]} onChange={(e) => setOpt(key, e.target.value)} />}</Field>
  );

  const panel = (
    <Fragment>
      <PanelSection title="Style">
        <SegmentedControl
          label="Style"
          value={opts.mode}
          onChange={(v) => setOpt("mode", v)}
          options={[
            { value: "meme", label: "Meme" },
            { value: "caption", label: "Caption bar" },
            { value: "text", label: "Text" },
          ]}
        />
      </PanelSection>
      <PanelSection title="Text">
        {opts.mode === "meme" && (
          <Fragment>
            {textField("Top text", "top")}
            {textField("Bottom text", "bottom")}
          </Fragment>
        )}
        {opts.mode === "caption" && (
          <Fragment>
            {textField("Caption", "caption")}
            <SegmentedControl
              label="Caption position"
              size="xs"
              value={opts.captionAt}
              onChange={(v) => setOpt("captionAt", v)}
              options={[
                { value: "top", label: "Above" },
                { value: "bottom", label: "Below" },
              ]}
            />
            <ColorInput label="Bar colour" value={opts.bar} onChange={(v) => setOpt("bar", v)} />
          </Fragment>
        )}
        {opts.mode === "text" && (
          <Fragment>
            {textField("Text", "text")}
            <RadioGroup
              aria-label="Text position"
              className="grid w-28 grid-cols-3 gap-1"
              value={opts.spot}
              onValueChange={(next) => {
                if (next !== null) setOpt("spot", next);
              }}
            >
              {["tl", "tc", "tr", "ml", "mc", "mr", "bl", "bc", "br"].map((spot) => (
                <Radio
                  key={spot}
                  value={spot}
                  aria-label={`Position ${spot}`}
                  className="h-7 w-full aspect-auto rounded-md border border-input bg-background shadow-xs hover:bg-accent data-[checked]:border-primary data-[checked]:bg-primary data-[checked]:text-primary-foreground"
                >
                  <span
                    aria-hidden="true"
                    className="size-2 rounded-full bg-current opacity-0 [[data-checked]>&]:opacity-100"
                  />
                </Radio>
              ))}
            </RadioGroup>
          </Fragment>
        )}
        <Checkbox label="UPPERCASE" checked={opts.upper} onChange={(v) => setOpt("upper", v)} />
      </PanelSection>
      <PanelSection title="Font">
        <Field label="Typeface">
          {(id) => (
            <Select id={id} value={opts.font} onChange={(e) => setOpt("font", e.target.value)}>
              <option value="impact">Impact (meme)</option>
              <option value="sans">Sans</option>
              <option value="serif">Serif</option>
              <option value="mono">Mono</option>
              <option value="hand">Handwritten</option>
            </Select>
          )}
        </Field>
        <Slider label="Size" min={2} max={20} step={0.5} value={opts.size} onChange={(v) => setOpt("size", v)} format={(v) => `${v}% of width`} />
        <ColorInput label="Text colour" value={opts.color} onChange={(v) => setOpt("color", v)} />
        {opts.mode !== "caption" && <Checkbox label="Outline" checked={opts.stroke} onChange={(v) => setOpt("stroke", v)} />}
        {opts.stroke && opts.mode !== "caption" && <ColorInput label="Outline colour" value={opts.strokeColor} onChange={(v) => setOpt("strokeColor", v)} />}
      </PanelSection>
      <PanelSection title="Export">
        <SegmentedControl
          label="Format"
          size="xs"
          value={format}
          onChange={setFormat}
          options={[
            { value: "image/jpeg", label: "JPG" },
            { value: "image/png", label: "PNG" },
          ]}
        />
      </PanelSection>
    </Fragment>
  );

  return (
    <ToolLayout panel={panel} panelTitle="Caption">
      <ToolActions>
        <Button variant="ghost" icon={RotateCcw} onClick={() => (setBitmap(null), setFile(null))}>
          New image
        </Button>
        <Button variant="primary" icon={Download} onClick={() => void exportImage()}>
          Export
        </Button>
      </ToolActions>
      <div className="checker flex h-full min-h-0 items-center justify-center p-6">
        <canvas ref={canvasRef} aria-label="Captioned image preview" className="max-h-full max-w-full border border-border shadow-[var(--sh)]" />
      </div>
    </ToolLayout>
  );
}
