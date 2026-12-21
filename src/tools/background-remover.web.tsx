"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Download, Eye, Image as ImageIcon, Pipette, RotateCcw } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ColorInput } from "@/components/tool/kit/color-input";
import { FileDropZone } from "@/components/tool/kit/files";
import { ToolLayout } from "@/components/tool/kit/layout";
import { PanelSection } from "@/components/tool/kit/panel";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Slider } from "@/components/tool/kit/slider";
import { cn } from "@/lib/utils";
import { downloadBlob, presetString, type ToolPreset } from "@/lib/design/helpers";
import { useIncomingFiles } from "@/lib/use-files";

type BgMode = "flood" | "global" | "chroma";
type Rgb = [number, number, number];
type BgOptions = { mode: BgMode; color: Rgb | null; tolerance: number; feather: number; defringe: boolean };

const MODES: BgMode[] = ["flood", "global", "chroma"];

const hexOf = (rgb: Rgb) => `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`;

function parseHex(hex: string): Rgb | null {
  const m = hex.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : null;
}

function colorDistance(r: number, g: number, b: number, br: number, bg: number, bb: number): number {
  const mean = (r + br) / 2;
  const dr = r - br;
  const dg = g - bg;
  const db = b - bb;
  return (Math.sqrt((2 + mean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - mean) / 256) * db * db) / 764.8) * 100;
}

function estimateBorderColor(pixels: Uint8ClampedArray, w: number, h: number): Rgb {
  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];
  const step = Math.max(1, Math.floor((w + h) / 400));
  const push = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    rs.push(pixels[i]);
    gs.push(pixels[i + 1]);
    bs.push(pixels[i + 2]);
  };
  for (let x = 0; x < w; x += step) {
    push(x, 0);
    push(x, h - 1);
  }
  for (let y = 0; y < h; y += step) {
    push(0, y);
    push(w - 1, y);
  }
  const median = (arr: number[]) => arr.sort((a, b) => a - b)[arr.length >> 1];
  return [median(rs), median(gs), median(bs)];
}

function boxBlur(src: Float32Array, w: number, h: number, radius: number): Float32Array {
  const out = new Float32Array(src.length);
  const tmp = new Float32Array(src.length);
  const n = Math.max(1, Math.round(radius));
  const size = 2 * n + 1;
  for (let y = 0; y < h; y++) {
    let sum = 0;
    for (let x = -n; x <= n; x++) sum += src[y * w + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) {
      tmp[y * w + x] = sum / size;
      sum += src[y * w + Math.min(w - 1, x + n + 1)] - src[y * w + Math.max(0, x - n)];
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let y = -n; y <= n; y++) sum += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = sum / size;
      sum += tmp[Math.min(h - 1, y + n + 1) * w + x] - tmp[Math.max(0, y - n) * w + x];
    }
  }
  return out;
}

function removeBackground(pixels: Uint8ClampedArray, w: number, h: number, opts: BgOptions): { data: Uint8ClampedArray<ArrayBuffer>; color: Rgb; removed: number } {
  const len = w * h;
  const bg = opts.color ?? estimateBorderColor(pixels, w, h);
  const alpha = new Float32Array(len).fill(1);
  const tolerance = opts.tolerance;
  const soft = Math.max(3, 0.5 * tolerance);
  const ramp = (d: number) => (d <= tolerance ? 0 : d >= tolerance + soft ? 1 : (d - tolerance) / soft);

  if (opts.mode === "chroma") {
    const idx = bg[2] > bg[1] ? 2 : 1;
    const lo = (100 - tolerance) * 0.9;
    const hi = lo + 40;
    for (let i = 0; i < len; i++) {
      const o = 4 * i;
      const d = pixels[o + idx] - Math.max(pixels[o], pixels[o + (idx === 1 ? 2 : 1)]);
      alpha[i] = d <= lo ? 1 : d >= hi ? 0 : 1 - (d - lo) / (hi - lo);
    }
  } else if (opts.mode === "global") {
    for (let i = 0; i < len; i++) {
      const o = 4 * i;
      alpha[i] = ramp(colorDistance(pixels[o], pixels[o + 1], pixels[o + 2], bg[0], bg[1], bg[2]));
    }
  } else {
    const dist = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      const o = 4 * i;
      dist[i] = colorDistance(pixels[o], pixels[o + 1], pixels[o + 2], bg[0], bg[1], bg[2]);
    }
    const threshold = tolerance + soft;
    const seen = new Uint8Array(len);
    const queue = new Int32Array(len);
    let head = 0;
    let tail = 0;
    const push = (i: number) => {
      if (!seen[i] && dist[i] < threshold) {
        seen[i] = 1;
        queue[tail++] = i;
      }
    };
    for (let x = 0; x < w; x++) {
      push(x);
      push((h - 1) * w + x);
    }
    for (let y = 0; y < h; y++) {
      push(y * w);
      push(y * w + w - 1);
    }
    while (head < tail) {
      const i = queue[head++];
      alpha[i] = ramp(dist[i]);
      if (dist[i] > tolerance) continue;
      const x = i % w;
      if (x > 0) push(i - 1);
      if (x < w - 1) push(i + 1);
      if (i >= w) push(i - w);
      if (i < len - w) push(i + w);
    }
  }

  const feathered = opts.feather > 0 ? boxBlur(alpha, w, h, Math.round(opts.feather)) : alpha;
  const out = new Uint8ClampedArray(new ArrayBuffer(pixels.length));
  out.set(pixels);
  let removed = 0;
  for (let i = 0; i < len; i++) {
    const o = 4 * i;
    const a = Math.min(alpha[i], feathered[i]);
    if (a < 0.5) removed++;
    if (a < 1 && a > 0.01) {
      if (opts.mode === "chroma") {
        const idx = bg[2] > bg[1] ? 2 : 1;
        const max = Math.max(out[o], out[o + (idx === 1 ? 2 : 1)]);
        if (out[o + idx] > max) out[o + idx] = max;
      } else if (opts.defringe) {
        for (let c = 0; c < 3; c++) out[o + c] = (pixels[o + c] - bg[c] * (1 - a)) / a;
      }
    }
    out[o + 3] = Math.round(pixels[o + 3] * a);
  }
  return { data: out, color: bg, removed };
}

function pixelsOf(src: ImageBitmap, max = Infinity): ImageData {
  const scale = Math.min(1, max / Math.max(src.width, src.height));
  const w = Math.max(1, Math.round(src.width * scale));
  const h = Math.max(1, Math.round(src.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(src, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h);
}

function imageDataToBlob(data: ImageData, type: string, quality = 0.92): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = data.width;
  canvas.height = data.height;
  canvas.getContext("2d")!.putImageData(data, 0, 0);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("encode"))), type, quality));
}

export default function BackgroundRemover({ preset }: { preset?: ToolPreset }) {
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<BgMode>(presetString(preset, "mode", MODES) ?? "flood");
  const [pickedColor, setPickedColor] = useState<string | null>(presetString(preset, "color") ?? null);
  const [tolerance, setTolerance] = useState(mode === "chroma" ? 50 : 12);
  const [feather, setFeather] = useState(1);
  const [defringe, setDefringe] = useState(true);
  const [replaceBg, setReplaceBg] = useState(false);
  const [bgColor, setBgColor] = useState("#FFFFFF");
  const [picking, setPicking] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState<{ color: string; pct: number } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const preview = useMemo(() => (bitmap ? pixelsOf(bitmap, 1200) : null), [bitmap]);
  const scale = bitmap && preview ? preview.width / bitmap.width : 1;

  const openFiles = async (files: File[]) => {
    const next = files[0];
    if (!next) return;
    try {
      const bmp = await createImageBitmap(next, { imageOrientation: "from-image" });
      setBitmap(bmp);
      setFile(next);
      setError(null);
      setInfo(null);
    } catch {
      setError("This file couldn’t be opened as an image.");
    }
  };
  useIncomingFiles((files) => void openFiles(files));

  const options = (scale: number): BgOptions => ({
    mode,
    color: pickedColor ? parseHex(pickedColor) : null,
    tolerance,
    feather: feather * scale,
    defringe,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!preview || !canvas) return;
    canvas.width = preview.width;
    canvas.height = preview.height;
    const ctx = canvas.getContext("2d")!;
    if (showOriginal) {
      ctx.putImageData(preview, 0, 0);
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      const result = removeBackground(preview.data, preview.width, preview.height, options(scale));
      if (!active) return;
      ctx.putImageData(new ImageData(result.data, preview.width, preview.height), 0, 0);
      setInfo({ color: hexOf(result.color), pct: Math.round((result.removed / (preview.width * preview.height)) * 100) });
    }, 60);
    return () => {
      active = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preview, mode, pickedColor, tolerance, feather, defringe, showOriginal, scale]);

  useToolStatus(error ? { text: error, tone: "error" } : busy ? { text: "Processing full size…", tone: "busy" } : info ? `Background ${info.color} · ${info.pct}% removed` : bitmap ? "Analysing…" : "Drop an image");

  const exportImage = async (type: "image/png" | "image/webp") => {
    if (!bitmap || !file) return;
    setBusy(true);
    try {
      const full = pixelsOf(bitmap);
      let data: Uint8ClampedArray<ArrayBuffer> = removeBackground(full.data, full.width, full.height, options(1)).data;
      if (replaceBg) {
        const base = document.createElement("canvas");
        base.width = full.width;
        base.height = full.height;
        const ctx = base.getContext("2d")!;
        ctx.fillStyle = bgColor;
        ctx.fillRect(0, 0, base.width, base.height);
        const layer = document.createElement("canvas");
        layer.width = full.width;
        layer.height = full.height;
        layer.getContext("2d")!.putImageData(new ImageData(data, full.width, full.height), 0, 0);
        ctx.drawImage(layer, 0, 0);
        data = ctx.getImageData(0, 0, base.width, base.height).data;
      }
      const blob = await imageDataToBlob(new ImageData(data, full.width, full.height), type);
      downloadBlob(blob, `${file.name.replace(/\.[^.]+$/, "")}-no-bg.${type === "image/png" ? "png" : "webp"}`);
    } catch {
      setError("The image is too large to process in this browser tab. Try a smaller image.");
    } finally {
      setBusy(false);
    }
  };

  if (!bitmap) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6">
        <FileDropZone
          onFiles={(files) => void openFiles(files)}
          accept="image/*"
          title="Drop an image with a plain background"
          hint="Logos, signatures, product shots on white, scans or green screen. Processed on this device, nothing is uploaded."
          icon={ImageIcon}
        />
        {error && <p className="text-sm font-bold text-danger">{error}</p>}
      </div>
    );
  }

  const panel = (
    <Fragment>
      <PanelSection title="Method">
        <SegmentedControl
          label="Method"
          size="xs"
          value={mode}
          onChange={(next) => {
            setMode(next);
            setTolerance(next === "chroma" ? 50 : 12);
          }}
          options={[
            { value: "flood", label: "From edges", title: "Removes background connected to the image border; keeps enclosed areas" },
            { value: "global", label: "Everywhere", title: "Removes every pixel close to the background colour, including holes" },
            { value: "chroma", label: "Green screen", title: "Keys out green or blue screen and removes colour spill" },
          ]}
        />
        <p className="text-xs text-secondary">
          {mode === "flood"
            ? "Removes the background connected to the image edges. Areas enclosed by the subject are kept."
            : mode === "global"
              ? "Removes every pixel close to the background colour, good for logos with holes, like the inside of an “O”."
              : "For green or blue screen footage stills. Colour spill on edges is suppressed."}
        </p>
      </PanelSection>
      <PanelSection title="Background colour">
        <div className="flex items-center gap-2">
          <span className="size-7 shrink-0 rounded border border-border" style={{ background: pickedColor ?? info?.color ?? "transparent" }} aria-hidden />
          <span className="font-mono text-xs">{pickedColor ? `${pickedColor} (picked)` : `${info?.color ?? "…"} (auto)`}</span>
        </div>
        <div className="flex gap-2">
          <Button size="sm" icon={Pipette} aria-pressed={picking} onClick={() => setPicking(!picking)}>
            {picking ? "Click the image…" : "Pick from image"}
          </Button>
          {pickedColor && (
            <Button size="sm" variant="ghost" onClick={() => setPickedColor(null)}>
              Auto
            </Button>
          )}
        </div>
      </PanelSection>
      <PanelSection title="Refine">
        <Slider label="Tolerance" min={1} max={mode === "chroma" ? 95 : 60} value={tolerance} onChange={setTolerance} />
        <Slider label="Edge softness" min={0} max={6} step={0.5} value={feather} onChange={setFeather} format={(v) => `${v}px`} />
        {mode !== "chroma" && <Checkbox label="Remove colour fringe" checked={defringe} onChange={setDefringe} />}
      </PanelSection>
      <PanelSection title="Export">
        <Checkbox label="Replace with a colour" checked={replaceBg} onChange={setReplaceBg} />
        {replaceBg && <ColorInput label="New background" value={bgColor} onChange={setBgColor} />}
        <Button size="sm" icon={Download} onClick={() => void exportImage("image/webp")}>
          Export WebP
        </Button>
      </PanelSection>
    </Fragment>
  );

  return (
    <ToolLayout panel={panel} panelTitle="Background">
      <ToolActions>
        <Button
          variant="ghost"
          icon={RotateCcw}
          aria-label="New image"
          onClick={() => {
            setBitmap(null);
            setFile(null);
            setInfo(null);
          }}
        >
          <span className="max-md:hidden">New image</span>
        </Button>
        <Button icon={Eye} aria-label="Hold for original" aria-pressed={showOriginal} onPointerDown={() => setShowOriginal(true)} onPointerUp={() => setShowOriginal(false)} onPointerLeave={() => setShowOriginal(false)}>
          <span className="max-md:hidden">Hold for original</span>
        </Button>
        <Button variant="primary" icon={Download} loading={busy} onClick={() => void exportImage("image/png")}>
          Export PNG
        </Button>
      </ToolActions>
      <div className="flex h-full min-h-0 items-center justify-center p-6" style={replaceBg ? { background: bgColor } : undefined}>
        <div className={cn(!replaceBg && "checker", "max-h-full max-w-full")}>
          <canvas
            ref={canvasRef}
            onClick={(e) => {
              if (!picking || !preview) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const x = Math.floor(((e.clientX - rect.left) / rect.width) * preview.width);
              const y = Math.floor(((e.clientY - rect.top) / rect.height) * preview.height);
              const i = (y * preview.width + x) * 4;
              setPickedColor(hexOf([preview.data[i], preview.data[i + 1], preview.data[i + 2]]));
              setPicking(false);
            }}
            aria-label="Background removal preview"
            className={cn("block max-h-[calc(100vh-220px)] max-w-full border border-border shadow-[var(--sh)]", picking && "cursor-crosshair")}
          />
        </div>
      </div>
    </ToolLayout>
  );
}
