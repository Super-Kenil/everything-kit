"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  AppWindow,
  ArrowUpRight,
  Download,
  EyeOff,
  Grid3x3,
  Highlighter,
  MousePointer2,
  Palette,
  Redo2,
  Square,
  Type,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { Button, IconButton, RailButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ColorInput } from "@/components/tool/kit/color-input";
import { Divider, ErrorNotice, type ErrorInfo } from "@/components/tool/kit/display";
import { FileDropZone, usePasteFiles } from "@/components/tool/kit/files";
import { useHistory, useHotkey } from "@/components/tool/kit/hooks";
import { Field, Input } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { PanelSection } from "@/components/tool/kit/panel";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Slider } from "@/components/tool/kit/slider";
import { cn } from "@/lib/utils";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Toggle, ToggleGroup } from "@/components/ui/toggle";
import { ExportDialog } from "@/components/tool/export-dialog";
import { LayerProps, type EditorStyles } from "@/components/tool/photo-panels";
import { DEFAULT_STYLES, fitView, Viewport, type ViewTransform } from "@/components/tool/viewport";
import { parseColor } from "@/lib/design/color";
import { GRADIENT_PRESETS } from "@/lib/design/gradient";
import { presetString } from "@/lib/design/helpers";
import { baseName } from "@/lib/files";
import { COMMON_ERRORS, describeError } from "@/lib/files/helpers";
import { DEFAULT_ADJUSTMENTS } from "@/lib/images/adjustments";
import { canvasToBlob, createCanvas, ctx2d, resizeCanvas, type AnyCtx2D } from "@/lib/images/core";
import { DEFAULT_FRAME, type PhotoDocument } from "@/lib/images/document";
import { DEFAULT_GEOMETRY, tiltQuad, warpToQuad } from "@/lib/images/geometry";
import { drawLayers, LAYER_TYPE_LABEL, roundRect, type EditorLayer } from "@/lib/images/layers";

type FrameKind = "none" | "browser" | "macos" | "phone" | "windows" | "laptop";
type BgKind = "gradient" | "solid" | "blur" | "transparent";
type AnnotateMode = "design" | "select" | "arrow" | "text" | "rect" | "highlight" | "redact" | "pixelate";

interface ShotDoc {
  background: {
    kind: BgKind;
    color: string;
    stops: Array<[string, number]>;
    angle: number;
  };
  padding: number;
  frame: FrameKind;
  frameTheme: "dark" | "light";
  url: string;
  radius: number;
  shadow: number;
  rotation: number;
  tiltX: number;
  tiltY: number;
  aspect: "auto" | number;
  layers: EditorLayer[];
}

const DEFAULT_SHOT: ShotDoc = {
  background: {
    kind: "gradient",
    color: "#1d1f24",
    stops: [
      ["#7c3aed", 0],
      ["#2563eb", 50],
      ["#06b6d4", 100],
    ],
    angle: 135,
  },
  padding: 9,
  frame: "macos",
  frameTheme: "dark",
  url: "example.com",
  radius: 14,
  shadow: 55,
  rotation: 0,
  tiltX: 0,
  tiltY: 0,
  aspect: "auto",
  layers: [],
};

const TOOLS: Array<{ mode: Exclude<AnnotateMode, "design">; icon: LucideIcon; label: string; key: string }> = [
  { mode: "select", icon: MousePointer2, label: "Select & move", key: "v" },
  { mode: "arrow", icon: ArrowUpRight, label: "Arrow", key: "a" },
  { mode: "text", icon: Type, label: "Text", key: "t" },
  { mode: "rect", icon: Square, label: "Box", key: "r" },
  { mode: "highlight", icon: Highlighter, label: "Highlight", key: "h" },
  { mode: "redact", icon: EyeOff, label: "Redact", key: "x" },
  { mode: "pixelate", icon: Grid3x3, label: "Pixelate", key: "p" },
];

const EMPTY_ASSETS = new Map<string, HTMLImageElement | ImageBitmap>();
const SOLID_SWATCHES = ["#0d0e10", "#f5f5f7", "#1e293b", "#fef3c7", "#e0e7ff", "#fce7f3"];
const ASPECT_OPTIONS: Array<{ label: string; value: "auto" | number }> = [
  { label: "Auto", value: "auto" },
  { label: "16:9", value: 16 / 9 },
  { label: "4:3", value: 4 / 3 },
  { label: "1:1", value: 1 },
  { label: "4:5", value: 0.8 },
  { label: "9:16", value: 9 / 16 },
];

function frameMetrics(doc: ShotDoc, shotWidth: number) {
  const radiusPx = (shotWidth * doc.radius) / 1000;
  if (doc.frame === "browser") {
    return { top: Math.round(Math.max(28, 0.045 * shotWidth)), side: 0, bottom: 0, outerRadius: radiusPx };
  }
  if (doc.frame === "macos") {
    return { top: Math.round(Math.max(22, 0.032 * shotWidth)), side: 0, bottom: 0, outerRadius: radiusPx };
  }
  if (doc.frame === "phone") {
    const pad = Math.round(Math.max(10, 0.035 * shotWidth));
    return { top: pad, side: pad, bottom: pad, outerRadius: Math.max(radiusPx, 0.13 * shotWidth) };
  }
  if (doc.frame === "windows") {
    return { top: Math.round(Math.max(24, 0.034 * shotWidth)), side: 0, bottom: 0, outerRadius: Math.min(radiusPx, 0.008 * shotWidth) };
  }
  if (doc.frame === "laptop") {
    const top = Math.round(Math.max(12, 0.028 * shotWidth));
    return {
      top,
      side: top + Math.round(0.07 * shotWidth),
      bottom: Math.round(1.4 * top + 0.045 * shotWidth),
      outerRadius: 0,
    };
  }
  return { top: 0, side: 0, bottom: 0, outerRadius: radiusPx };
}

function outputDimensions(shotW: number, shotH: number, doc: ShotDoc) {
  const m = frameMetrics(doc, shotW);
  let w = shotW + 2 * m.side;
  let h = shotH + m.top + m.bottom;
  if (doc.tiltX || doc.tiltY) {
    const q = tiltQuad(w, h, doc.tiltX, doc.tiltY);
    w = q.w;
    h = q.h;
  }
  if (doc.rotation) {
    const rad = (Math.abs(doc.rotation) * Math.PI) / 180;
    [w, h] = [w * Math.cos(rad) + h * Math.sin(rad), w * Math.sin(rad) + h * Math.cos(rad)];
  }
  const pad = ((shotW + 2 * m.side) * doc.padding) / 100;
  let outW = w + 2 * pad;
  let outH = h + 2 * pad;
  if (doc.aspect !== "auto") {
    if (outW / outH > doc.aspect) outH = outW / doc.aspect;
    else outW = outH * doc.aspect;
  }
  return { w: Math.round(outW), h: Math.round(outH) };
}

function drawFramedShot(shot: ImageBitmap, doc: ShotDoc) {
  const w = shot.width;
  const h = shot.height;
  const m = frameMetrics(doc, w);
  const totalW = w + 2 * m.side;
  const totalH = h + m.top + m.bottom;
  const canvas = createCanvas(totalW, totalH);
  const ctx = ctx2d(canvas);
  const dark = doc.frameTheme === "dark";

  ctx.save();
  roundRect(ctx, 0, 0, totalW, totalH, m.outerRadius);
  ctx.clip();

  if (doc.frame === "phone") {
    ctx.fillStyle = dark ? "#0b0b0c" : "#e8e8ea";
    ctx.fillRect(0, 0, totalW, totalH);
  } else if (doc.frame === "laptop") {
    const bezel = m.top;
    const screenX = m.side - bezel;
    const bodyH = h + 2.4 * bezel;
    ctx.fillStyle = dark ? "#151517" : "#2a2b2e";
    roundRect(ctx, screenX, 0, totalW - 2 * screenX, bodyH, 1.2 * bezel);
    ctx.fill();
    ctx.fillStyle = "#3d3f44";
    ctx.beginPath();
    ctx.arc(totalW / 2, bezel / 2, Math.max(2, 0.16 * bezel), 0, 2 * Math.PI);
    ctx.fill();

    const baseH = totalH - bodyH;
    const grad = ctx.createLinearGradient(0, bodyH, 0, totalH);
    grad.addColorStop(0, dark ? "#4a4b50" : "#d9dadd");
    grad.addColorStop(1, dark ? "#2b2c30" : "#a9abb0");
    ctx.fillStyle = grad;
    roundRect(ctx, 0, bodyH, totalW, baseH, 0.45 * baseH);
    ctx.fill();

    ctx.fillStyle = dark ? "#3a3b40" : "#bfc1c5";
    roundRect(ctx, totalW / 2 - 0.07 * totalW, bodyH, 0.14 * totalW, 0.35 * baseH, 0.2 * baseH);
    ctx.fill();
  } else if (doc.frame === "windows") {
    ctx.fillStyle = dark ? "#202020" : "#f3f3f3";
    ctx.fillRect(0, 0, totalW, m.top);
    const bar = m.top;
    ctx.strokeStyle = dark ? "#e6e6e6" : "#1f1f1f";
    ctx.lineWidth = Math.max(1, 0.045 * bar);
    const btnX = (slot: number) => totalW - bar * (0.95 + 1.55 * slot);
    const cy = bar / 2;
    const arm = 0.17 * bar;
    ctx.beginPath();
    ctx.moveTo(btnX(2) - arm, cy);
    ctx.lineTo(btnX(2) + arm, cy);
    ctx.stroke();
    ctx.strokeRect(btnX(1) - arm, cy - arm, 2 * arm, 2 * arm);
    ctx.beginPath();
    ctx.moveTo(btnX(0) - arm, cy - arm);
    ctx.lineTo(btnX(0) + arm, cy + arm);
    ctx.moveTo(btnX(0) + arm, cy - arm);
    ctx.lineTo(btnX(0) - arm, cy + arm);
    ctx.stroke();
    if (doc.url) {
      ctx.fillStyle = dark ? "#e6e6e6" : "#1f1f1f";
      ctx.font = `${Math.round(0.4 * bar)}px "Segoe UI", ui-sans-serif, sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(doc.url.slice(0, 80), 0.45 * bar, cy + 0.5, totalW - 6 * bar);
    }
  } else if (doc.frame !== "none") {
    ctx.fillStyle = dark ? "#26272b" : "#ececee";
    ctx.fillRect(0, 0, totalW, m.top);
    const dotSize = 0.36 * m.top;
    const startX = 0.55 * m.top;
    const cy = m.top / 2;
    ["#ff5f57", "#febc2e", "#28c840"].forEach((color, idx) => {
      ctx.beginPath();
      ctx.fillStyle = color;
      ctx.arc(startX + idx * dotSize * 1.7, cy, dotSize / 2, 0, 2 * Math.PI);
      ctx.fill();
    });
    if (doc.frame === "browser") {
      const pillW = Math.min(0.5 * totalW, Math.max(160, 0.36 * totalW));
      const pillH = 0.58 * m.top;
      const pillX = (totalW - pillW) / 2;
      const pillY = (m.top - pillH) / 2;
      ctx.fillStyle = dark ? "#3a3c42" : "#ffffff";
      roundRect(ctx, pillX, pillY, pillW, pillH, pillH / 2);
      ctx.fill();
      ctx.fillStyle = dark ? "#a3a6ad" : "#5b5f67";
      ctx.font = `${Math.round(0.52 * pillH)}px ui-sans-serif, -apple-system, "Segoe UI", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(doc.url.slice(0, 80), totalW / 2, m.top / 2 + 0.5, pillW - pillH);
    }
  }

  const inner = createCanvas(w, h);
  const innerCtx = ctx2d(inner);
  innerCtx.drawImage(shot, 0, 0);
  drawLayers(innerCtx, doc.layers, { assets: EMPTY_ASSETS, base: shot, width: w, height: h });

  ctx.save();
  if (doc.frame === "phone") {
    roundRect(ctx, m.side, m.top, w, h, Math.max(0, m.outerRadius - m.side));
    ctx.clip();
  }
  ctx.drawImage(inner, m.side, doc.frame === "laptop" ? 1.2 * m.top : m.top);
  ctx.restore();

  if (doc.frame === "phone") {
    const islandW = 0.28 * w;
    const islandH = Math.max(8, 0.07 * w);
    ctx.fillStyle = "#000";
    roundRect(ctx, (totalW - islandW) / 2, m.top + 0.35 * islandH, islandW, islandH, islandH / 2);
    ctx.fill();
  }

  ctx.restore();

  if (doc.frame === "browser" || doc.frame === "macos" || doc.frame === "windows") {
    ctx.save();
    roundRect(ctx, 0.5, 0.5, totalW - 1, totalH - 1, m.outerRadius);
    ctx.strokeStyle = dark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.12)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }
  return canvas;
}

function drawBackground(ctx: AnyCtx2D, doc: ShotDoc, w: number, h: number, shot: ImageBitmap) {
  const bg = doc.background;
  if (bg.kind === "transparent") return;
  if (bg.kind === "solid") {
    ctx.fillStyle = bg.color;
    ctx.fillRect(0, 0, w, h);
    return;
  }
  if (bg.kind === "blur") {
    const small = createCanvas(24, Math.max(2, Math.round((24 * h) / w)));
    const sctx = ctx2d(small);
    const scale = Math.max(small.width / shot.width, small.height / shot.height);
    sctx.drawImage(
      shot,
      (small.width - shot.width * scale) / 2,
      (small.height - shot.height * scale) / 2,
      shot.width * scale,
      shot.height * scale,
    );
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(small, 0, 0, w, h);
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.fillRect(0, 0, w, h);
    return;
  }
  const rad = (bg.angle * Math.PI) / 180;
  const sin = Math.sin(rad);
  const cos = -Math.cos(rad);
  const len = Math.abs(w * sin) + Math.abs(h * cos);
  const grad = ctx.createLinearGradient(
    w / 2 - (sin * len) / 2,
    h / 2 - (cos * len) / 2,
    w / 2 + (sin * len) / 2,
    h / 2 + (cos * len) / 2,
  );
  for (const [color, pct] of bg.stops) {
    const parsed = parseColor(color);
    grad.addColorStop(
      Math.min(1, Math.max(0, pct / 100)),
      parsed ? `rgba(${parsed.r},${parsed.g},${parsed.b},${parsed.a})` : color,
    );
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
}

function renderComposition(shot: ImageBitmap, doc: ShotDoc, scale = 1) {
  let framed = drawFramedShot(shot, doc);
  if (scale !== 1) {
    const scaled = createCanvas(Math.max(1, Math.round(framed.width * scale)), Math.max(1, Math.round(framed.height * scale)));
    const sctx = ctx2d(scaled);
    sctx.imageSmoothingQuality = "high";
    sctx.drawImage(framed, 0, 0, scaled.width, scaled.height);
    framed = scaled;
  }
  if (doc.tiltX || doc.tiltY) {
    const quad = tiltQuad(framed.width, framed.height, doc.tiltX, doc.tiltY);
    const data = ctx2d(framed).getImageData(0, 0, framed.width, framed.height);
    const warped = warpToQuad(data.data, framed.width, framed.height, quad.quad, quad.w, quad.h);
    const next = createCanvas(quad.w, quad.h);
    ctx2d(next).putImageData(new ImageData(warped, quad.w, quad.h), 0, 0);
    framed = next;
  }
  const dims = outputDimensions(shot.width, shot.height, doc);
  const outW = Math.max(1, Math.round(dims.w * scale));
  const outH = Math.max(1, Math.round(dims.h * scale));
  const canvas = createCanvas(outW, outH);
  const ctx = ctx2d(canvas);
  drawBackground(ctx, doc, outW, outH, shot);

  ctx.save();
  ctx.translate(outW / 2, outH / 2);
  if (doc.rotation) ctx.rotate((doc.rotation * Math.PI) / 180);
  if (doc.shadow > 0) {
    const s = doc.shadow / 100;
    ctx.shadowColor = `rgba(0,0,0,${0.15 + 0.45 * s})`;
    ctx.shadowBlur = 0.06 * Math.max(framed.width, framed.height) * s;
    ctx.shadowOffsetY = 0.025 * Math.max(framed.width, framed.height) * s;
  }
  ctx.drawImage(framed, -framed.width / 2, -framed.height / 2);
  ctx.restore();
  return canvas;
}

function ShotPreview({ shot, doc }: { shot: ImageBitmap; doc: ShotDoc }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [box, setBox] = useState({ w: 800, h: 600 });

  useLayoutEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const obs = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const dims = outputDimensions(shot.width, shot.height, doc);
    const dpr = window.devicePixelRatio || 1;
    const scale = Math.max(0.05, Math.min((box.w - 48) / dims.w, (box.h - 48) / dims.h, 1) * dpr);
    const raf = requestAnimationFrame(() => {
      const rendered = renderComposition(shot, doc, Math.min(1, scale));
      const c = canvasRef.current;
      if (!c) return;
      c.width = rendered.width;
      c.height = rendered.height;
      c.style.width = `${Math.round(rendered.width / dpr)}px`;
      c.style.height = `${Math.round(rendered.height / dpr)}px`;
      c.getContext("2d")?.drawImage(rendered, 0, 0);
    });
    return () => cancelAnimationFrame(raf);
  }, [shot, doc, box]);

  return (
    <div ref={hostRef} className="checker absolute inset-0 flex items-center justify-center overflow-hidden">
      <canvas ref={canvasRef} className="max-h-full max-w-full rounded-sm" role="img" aria-label="Screenshot preview" />
    </div>
  );
}

export default function ScreenshotStudioTool({
  initial,
  preset,
}: {
  initial?: { files?: File[] };
  preset?: Record<string, unknown>;
}) {
  const presetFrame = presetString(preset, "frame", ["none", "browser", "macos", "phone", "windows", "laptop"] as const);
  const [shot, setShot] = useState<{ bmp: ImageBitmap; name: string } | null>(null);
  const [error, setError] = useState<ErrorInfo | null>(null);
  const history = useHistory<ShotDoc>(presetFrame ? { ...DEFAULT_SHOT, frame: presetFrame } : DEFAULT_SHOT);
  const doc = history.present;
  const [mode, setMode] = useState<AnnotateMode>("design");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [view, setView] = useState<ViewTransform>({ zoom: 1, x: 0, y: 0 });
  const [styles, setStyles] = useState<EditorStyles>({
    ...DEFAULT_STYLES,
    shape: { ...DEFAULT_STYLES.shape, stroke: "#ff3b30", strokeWidth: 4, radius: 8 },
    line: { color: "#ff3b30", width: 6 },
    text: { ...DEFAULT_STYLES.text, color: "#ff3b30", fontSize: 32, shadow: false },
  });
  const [exportOpen, setExportOpen] = useState(false);
  const [focusText, setFocusText] = useState(0);
  const stageRef = useRef<HTMLDivElement>(null);

  const openFile = useCallback(
    async (file: File) => {
      try {
        setError(null);
        const bmp = await createImageBitmap(file);
        setShot((prev) => {
          prev?.bmp.close();
          return { bmp, name: file.name };
        });
        history.set((curr) => ({ ...curr, layers: [] }), true);
      } catch (err) {
        setError(describeError(err, COMMON_ERRORS.imageDecode));
      }
    },
    [history],
  );

  const initRef = useRef(false);
  useEffect(() => {
    if (!initRef.current && initial?.files?.[0]) {
      initRef.current = true;
      void openFile(initial.files[0]);
    }
  }, [initial, openFile]);

  usePasteFiles((files) => {
    if (files[0]?.type.startsWith("image/")) void openFile(files[0]);
  }, !!shot);

  const setDoc = (patch: Partial<ShotDoc>, commit = true) => history.set((curr) => ({ ...curr, ...patch }), commit);
  const setBg = (patch: Partial<ShotDoc["background"]>, commit = true) =>
    history.set((curr) => ({ ...curr, background: { ...curr.background, ...patch } }), commit);

  const photoDoc = useMemo<PhotoDocument | null>(
    () =>
      shot
        ? {
            version: 1,
            source: { width: shot.bmp.width, height: shot.bmp.height, name: shot.name, mime: "image/png" },
            geometry: DEFAULT_GEOMETRY,
            adjust: DEFAULT_ADJUSTMENTS,
            filter: "original",
            filterAmount: 100,
            layers: doc.layers,
            frame: DEFAULT_FRAME,
          }
        : null,
    [shot, doc.layers],
  );

  const handlePhotoDocChange = (next: PhotoDocument, commit?: boolean) =>
    history.set((curr) => ({ ...curr, layers: next.layers }), commit ?? true);

  const annotating = mode !== "design";

  useEffect(() => {
    if (annotating && shot && stageRef.current) {
      setView(fitView({ x: 0, y: 0, w: shot.bmp.width, h: shot.bmp.height }, stageRef.current.clientWidth, stageRef.current.clientHeight, 32));
    }
  }, [annotating, shot]);

  useHotkey("mod+z", history.undo, { enabled: !!shot });
  useHotkey(["mod+shift+z", "mod+y"], history.redo, { enabled: !!shot });
  useHotkey("mod+e", () => setExportOpen(true), { enabled: !!shot });
  useHotkey(
    ["delete", "backspace"],
    () => {
      if (!selectedId) return;
      history.set((curr) => ({ ...curr, layers: curr.layers.filter((l) => l.id !== selectedId) }), true);
      setSelectedId(null);
    },
    { enabled: !!selectedId },
  );
  useHotkey("esc", () => (selectedId ? setSelectedId(null) : setMode("design")), { enabled: !!shot });
  for (const item of TOOLS) {
    // Fixed length constant array
    useHotkey(item.key, () => setMode(item.mode), { enabled: !!shot });
  }

  const outSize = shot ? outputDimensions(shot.bmp.width, shot.bmp.height, doc) : { w: 0, h: 0 };
  useToolStatus(
    shot
      ? `${shot.bmp.width} × ${shot.bmp.height} screenshot → ${outSize.w} × ${outSize.h} output${
          doc.layers.length ? ` · ${doc.layers.length} annotation${doc.layers.length === 1 ? "" : "s"}` : ""
        }`
      : "Drop or paste a screenshot",
  );

  const renderForExport = useCallback(
    async (opts: { format: string; quality: number; width: number; height: number }) => {
      if (!shot) throw new Error("No screenshot loaded");
      await new Promise((r) => setTimeout(r, 0));
      let rendered = renderComposition(shot.bmp, history.get(), 1);
      if (rendered.width !== opts.width || rendered.height !== opts.height) {
        rendered = resizeCanvas(rendered, opts.width, opts.height, opts.format === "image/jpeg" ? "#ffffff" : undefined);
      }
      return canvasToBlob(rendered, opts.format, opts.quality);
    },
    [shot, history],
  );

  if (!shot) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6">
        <FileDropZone
          onFiles={(files) => files[0] && void openFile(files[0])}
          accept="image/*"
          title="Drop or paste a screenshot"
          hint="Add a window frame, background, shadow and annotations"
          icon={AppWindow}
          className="w-full max-w-xl"
        />
        {error && <ErrorNotice error={error} className="w-full max-w-xl" onDismiss={() => setError(null)} />}
      </div>
    );
  }

  const selectedLayer = doc.layers.find((l) => l.id === selectedId) ?? null;

  const designPanel = (
    <>
      <PanelSection title="Background">
        <SegmentedControl
          label="Background type"
          value={doc.background.kind}
          onChange={(kind) => setBg({ kind })}
          options={[
            { value: "gradient", label: "Gradient" },
            { value: "solid", label: "Solid" },
            { value: "blur", label: "Blur" },
            { value: "transparent", label: "None" },
          ]}
        />
        {doc.background.kind === "gradient" && (
          <>
            <div className="grid grid-cols-6 gap-1.5">
              {GRADIENT_PRESETS.map((g) => (
                <ShadcnButton
                  key={g.name}
                  type="button"
                  variant="outline"
                  title={g.name}
                  aria-label={`${g.name} gradient`}
                  onClick={() => setBg({ stops: g.stops, angle: g.angle })}
                  className="aspect-square h-auto w-full border-black/30 p-0 hover:ring-1 hover:ring-ring"
                  style={{
                    background: `linear-gradient(${g.angle}deg, ${g.stops.map(([c, p]) => `${c} ${p}%`).join(",")})`,
                  }}
                />
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <ColorInput
                label="Start color"
                value={doc.background.stops[0][0]}
                onChange={(c) => setBg({ stops: [[c, 0], ...doc.background.stops.slice(1)] })}
              />
              <ColorInput
                label="End color"
                value={doc.background.stops[doc.background.stops.length - 1][0]}
                onChange={(c) => setBg({ stops: [...doc.background.stops.slice(0, -1), [c, 100]] })}
              />
            </div>
            <Slider
              label="Angle"
              min={0}
              max={360}
              value={doc.background.angle}
              onChange={(angle) => setBg({ angle }, false)}
              onCommit={(angle) => setBg({ angle })}
              format={(v) => `${v}°`}
            />
          </>
        )}
        {doc.background.kind === "solid" && (
          <>
            <ToggleGroup
              aria-label="Solid background color"
              className="grid grid-cols-6 gap-1.5"
              value={[doc.background.color]}
              onValueChange={(next) => {
                if (next[0]) setBg({ color: next[0] });
              }}
            >
              {SOLID_SWATCHES.map((swatch) => (
                <Toggle
                  key={swatch}
                  value={swatch}
                  variant="outline"
                  size="xs"
                  aria-label={swatch}
                  className="aspect-square h-auto w-full min-w-0 border-black/30 p-0 data-[pressed]:ring-2 data-[pressed]:ring-ring"
                  style={{ background: swatch }}
                />
              ))}
            </ToggleGroup>
            <ColorInput label="Background color" value={doc.background.color} onChange={(c) => setBg({ color: c })} />
          </>
        )}
      </PanelSection>
      <PanelSection title="Frame">
        <SegmentedControl
          label="Frame"
          value={doc.frame}
          onChange={(frame) => setDoc({ frame })}
          options={[
            { value: "none", label: "None" },
            { value: "macos", label: "macOS" },
            { value: "windows", label: "Windows" },
            { value: "browser", label: "Browser" },
            { value: "phone", label: "Phone" },
            { value: "laptop", label: "Laptop" },
          ]}
        />
        {doc.frame !== "none" && (
          <SegmentedControl
            label="Theme"
            size="xs"
            value={doc.frameTheme}
            onChange={(frameTheme) => setDoc({ frameTheme })}
            options={[
              { value: "dark", label: "Dark" },
              { value: "light", label: "Light" },
            ]}
          />
        )}
        {doc.frame === "browser" && (
          <Field label="Address bar">
            {(id) => (
              <Input
                id={id}
                value={doc.url}
                onChange={(e) => setDoc({ url: e.target.value }, false)}
                onBlur={() => history.commit()}
              />
            )}
          </Field>
        )}
        <Slider
          label="Corner radius"
          min={0}
          max={40}
          value={doc.radius}
          onChange={(radius) => setDoc({ radius }, false)}
          onCommit={(radius) => setDoc({ radius })}
        />
      </PanelSection>
      <PanelSection title="Layout">
        <Slider
          label="Padding"
          min={0}
          max={30}
          value={doc.padding}
          onChange={(padding) => setDoc({ padding }, false)}
          onCommit={(padding) => setDoc({ padding })}
          format={(v) => `${v}%`}
        />
        <Slider
          label="Shadow"
          min={0}
          max={100}
          value={doc.shadow}
          onChange={(shadow) => setDoc({ shadow }, false)}
          onCommit={(shadow) => setDoc({ shadow })}
        />
        <Field label="Canvas aspect">
          <SegmentedControl
            label="Canvas aspect"
            size="xs"
            value={String(doc.aspect)}
            onChange={(v) => setDoc({ aspect: v === "auto" ? "auto" : Number(v) })}
            options={ASPECT_OPTIONS.map((o) => ({ value: String(o.value), label: o.label }))}
          />
        </Field>
      </PanelSection>
      <PanelSection title="Perspective">
        <Slider
          label="Rotate"
          min={-20}
          max={20}
          step={0.5}
          value={doc.rotation}
          defaultValue={0}
          onChange={(rotation) => setDoc({ rotation }, false)}
          onCommit={(rotation) => setDoc({ rotation })}
          format={(v) => `${v}°`}
        />
        <Slider
          label="Tilt vertical"
          min={-35}
          max={35}
          value={doc.tiltX}
          defaultValue={0}
          onChange={(tiltX) => setDoc({ tiltX }, false)}
          onCommit={(tiltX) => setDoc({ tiltX })}
          format={(v) => `${v}°`}
        />
        <Slider
          label="Tilt horizontal"
          min={-35}
          max={35}
          value={doc.tiltY}
          defaultValue={0}
          onChange={(tiltY) => setDoc({ tiltY }, false)}
          onCommit={(tiltY) => setDoc({ tiltY })}
          format={(v) => `${v}°`}
        />
      </PanelSection>
    </>
  );

  const annotatePanel = photoDoc && (
    <>
      <LayerProps
        layer={selectedLayer}
        doc={photoDoc}
        onChange={handlePhotoDocChange}
        styles={styles}
        setStyles={setStyles}
        toolKind={mode === "text" ? "text" : mode === "rect" ? "shape" : mode === "arrow" ? "line" : null}
        focusText={focusText}
      />
      {selectedLayer && (selectedLayer.type === "highlight" || selectedLayer.type === "redact") && (
        <PanelSection title="Color">
          <ColorInput
            label="Color"
            value={selectedLayer.color}
            onChange={(color) =>
              history.set(
                (curr) => ({
                  ...curr,
                  layers: curr.layers.map((l) => (l.id === selectedLayer.id ? { ...l, color } : l)),
                }),
                true,
              )
            }
          />
        </PanelSection>
      )}
      {selectedLayer?.type === "pixelate" && (
        <PanelSection title="Pixel size">
          <Slider
            label="Block size"
            min={4}
            max={80}
            value={selectedLayer.block}
            onChange={(block) =>
              history.set(
                (curr) => ({
                  ...curr,
                  layers: curr.layers.map((l) => (l.id === selectedLayer.id ? { ...l, block } : l)),
                }),
                false,
              )
            }
            onCommit={() => history.commit()}
            format={(v) => `${v}px`}
          />
        </PanelSection>
      )}
      <PanelSection title={`Annotations (${doc.layers.length})`}>
        {doc.layers.length === 0 ? (
          <p className="text-xs text-muted">
            Choose a tool, then drag on the screenshot. Redact and pixelate permanently hide content in the exported image.
          </p>
        ) : (
          <ul className="flex flex-col gap-0.5">
            {[...doc.layers].reverse().map((layer) => (
              <li key={layer.id}>
                <ShadcnButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSelectedId(layer.id);
                    setMode("select");
                  }}
                  className={cn(
                    "flex h-7 w-full justify-start rounded-md px-2 text-left text-sm font-normal",
                    layer.id === selectedId ? "bg-muted font-medium text-foreground" : "text-secondary hover:bg-muted/60",
                  )}
                >
                  {LAYER_TYPE_LABEL[layer.type as EditorLayer["type"]]}
                  {layer.type === "text" && <span className="ml-2 truncate text-xs text-muted">{layer.text}</span>}
                </ShadcnButton>
              </li>
            ))}
          </ul>
        )}
      </PanelSection>
    </>
  );

  const rail = (
    <>
      <RailButton icon={Palette} label="Design" active={mode === "design"} onClick={() => setMode("design")} />
      <Divider className="my-1 w-6 max-md:mx-1 max-md:h-6 max-md:w-px" />
      {TOOLS.map((t) => (
        <RailButton
          key={t.mode}
          icon={t.icon}
          label={t.label}
          active={mode === t.mode}
          onClick={() => setMode(t.mode)}
          shortcut={t.key}
        />
      ))}
    </>
  );

  return (
    <ToolLayout
      rail={rail}
      panel={annotating ? annotatePanel : designPanel}
      panelTitle={annotating ? "Annotate" : "Design"}
      workspaceClassName="overflow-hidden"
    >
      <ToolActions>
        <IconButton icon={Undo2} label="Undo" shortcut="mod+z" onClick={history.undo} disabled={!history.canUndo} />
        <IconButton
          icon={Redo2}
          label="Redo"
          shortcut="mod+shift+z"
          onClick={history.redo}
          disabled={!history.canRedo}
        />
        <Button size="sm" variant="ghost" onClick={() => setShot(null)} className="max-sm:hidden">
          New
        </Button>
        <Button variant="primary" icon={Download} onClick={() => setExportOpen(true)} shortcut="mod+e">
          Export
        </Button>
      </ToolActions>
      <div ref={stageRef} className="absolute inset-0">
        {annotating && photoDoc ? (
          <Viewport
            base={shot.bmp}
            pixelSource={shot.bmp}
            plain
            doc={photoDoc}
            onChange={handlePhotoDocChange}
            tool={mode}
            selectedId={selectedId}
            onSelect={setSelectedId}
            view={view}
            setView={setView}
            styles={styles}
            assets={EMPTY_ASSETS}
            cropAspect={null}
            onCreated={(layer) => {
              setSelectedId(layer.id);
              if (layer.type === "text") setFocusText((n) => n + 1);
              setMode(layer.type === "text" ? "text" : "select");
            }}
            spacePan={false}
          />
        ) : (
          <ShotPreview shot={shot.bmp} doc={doc} />
        )}
      </div>
      <ExportDialog
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        size={outSize}
        name={`${baseName(shot.name)}-framed`}
        render={renderForExport}
        formats={["image/png", "image/webp", "image/jpeg"]}
      />
    </ToolLayout>
  );
}
