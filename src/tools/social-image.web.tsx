"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { Download, ImagePlus, X } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ColorInput } from "@/components/tool/kit/color-input";
import { useDropTarget, useFilePicker, usePasteFiles } from "@/components/tool/kit/files";
import { Field, Input, Textarea } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { PanelSection } from "@/components/tool/kit/panel";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Select } from "@/components/tool/kit/select";
import { Slider } from "@/components/tool/kit/slider";
import { BACKGROUND_KINDS, paintBackground, type BackgroundKind } from "@/lib/design/background";
import { downloadBlob, presetFlag, presetString, type ToolPreset } from "@/lib/design/helpers";
import { useIncomingFiles } from "@/lib/use-files";

type SafeArea = { top: number; bottom: number; side: number; avatar?: boolean };
type SocialSize = { label: string; w: number; h: number; safe?: SafeArea };

const SOCIAL_SIZES: Record<string, SocialSize> = {
  "instagram-post": { label: "Instagram post", w: 1080, h: 1080 },
  "instagram-portrait": { label: "Instagram portrait", w: 1080, h: 1350 },
  "instagram-story": { label: "Instagram story / Reel", w: 1080, h: 1920, safe: { top: 250, bottom: 340, side: 64 } },
  "x-post": { label: "X / Twitter post", w: 1600, h: 900 },
  "x-header": { label: "X / Twitter header", w: 1500, h: 500, safe: { top: 0, bottom: 0, side: 0, avatar: true } },
  "linkedin-post": { label: "LinkedIn post", w: 1200, h: 627 },
  "linkedin-banner": { label: "LinkedIn banner", w: 1584, h: 396 },
  "youtube-thumbnail": { label: "YouTube thumbnail", w: 1280, h: 720 },
  "youtube-banner": { label: "YouTube channel banner", w: 2560, h: 1440, safe: { top: 508, bottom: 508, side: 507 } },
  "facebook-cover": { label: "Facebook cover", w: 1640, h: 624 },
  "og-image": { label: "Open Graph / link preview", w: 1200, h: 630 },
  pinterest: { label: "Pinterest pin", w: 1000, h: 1500 },
  profile: { label: "Profile picture", w: 800, h: 800 },
};

export { SOCIAL_SIZES };

export default function SocialImageTool({ preset }: { preset?: ToolPreset }) {
  const [size, setSize] = useState(() => presetString(preset, "size", Object.keys(SOCIAL_SIZES)) ?? "instagram-post");
  const resizeOnly = presetFlag(preset, "resize");
  const [photo, setPhoto] = useState<ImageBitmap | null>(null);
  const [fit, setFit] = useState<"cover" | "contain">("cover");
  const [offsetX, setOffsetX] = useState(50);
  const [offsetY, setOffsetY] = useState(50);
  const [zoom, setZoom] = useState(100);
  const [darken, setDarken] = useState(resizeOnly ? 0 : 25);
  const [bgKind, setBgKind] = useState<BackgroundKind>("mesh");
  const [colors, setColors] = useState(["#4D6FFF", "#FFD84D", "#FF6B5E", "#111111"]);
  const [headline, setHeadline] = useState(resizeOnly || size === "profile" ? "" : "Everything you need.\nRight in your browser.");
  const [subtitle, setSubtitle] = useState(resizeOnly || size === "profile" ? "" : "everything-kit");
  const [align, setAlign] = useState<"left" | "center">("left");
  const [textColor, setTextColor] = useState("#111111");
  const [panel, setPanel] = useState<"brutal" | "shadow" | "none">("brutal");
  const [textSize, setTextSize] = useState(100);
  const [showSafe, setShowSafe] = useState(true);
  const [round, setRound] = useState(size === "profile");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const spec = SOCIAL_SIZES[size];
  const safe = spec.safe ?? null;

  const addPhoto = async (files: File[]) => {
    const file = files.find((f) => f.type.startsWith("image/"));
    if (!file) return;
    try {
      setPhoto(await createImageBitmap(file));
    } catch {}
  };

  const { open, input } = useFilePicker({ accept: "image/*", onFiles: addPhoto });
  const { over, handlers } = useDropTarget(addPhoto);
  usePasteFiles(addPhoto);
  useIncomingFiles(addPhoto);

  const draw = (canvas: HTMLCanvasElement, withGuides: boolean) => {
    const { w, h } = spec;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    paintBackground(ctx, w, h, {
      kind: bgKind,
      colors,
      scale: Math.round(w / 24),
      angle: 135,
      seed: 11,
      weight: 0.3,
    });

    if (photo) {
      const scale = (fit === "cover" ? Math.max(w / photo.width, h / photo.height) : Math.min(w / photo.width, h / photo.height)) * (zoom / 100);
      const dw = photo.width * scale;
      const dh = photo.height * scale;
      ctx.drawImage(photo, (offsetX / 100) * (w - dw), (offsetY / 100) * (h - dh), dw, dh);
      if (darken) {
        ctx.fillStyle = `rgba(0,0,0,${darken / 100})`;
        ctx.fillRect(0, 0, w, h);
      }
    }

    const lines = headline.split("\n").filter(Boolean);
    if (lines.length || subtitle) {
      const margin = Math.round(0.08 * Math.min(w, h)) + (safe?.side ?? 0) * 0.4;
      const safeTop = safe?.top ?? 0;
      const safeBottom = safe?.bottom ?? 0;
      const fontSize = Math.round((textSize / 100) * Math.min(0.075 * w, (h - safeTop - safeBottom) * 0.14));
      const font = (px: number, weight = 900) => `${weight} ${px}px "Inter Variable", Inter, "Helvetica Neue", Arial, sans-serif`;
      ctx.font = font(fontSize);
      const textWidth = Math.max(...lines.map((line) => ctx.measureText(line).width), 0);
      const subSize = Math.round(0.36 * fontSize);
      const blockHeight = lines.length * fontSize * 1.02 + (subtitle ? 1.8 * subSize : 0);
      const pad = Math.round(0.45 * fontSize);
      const left = align === "center" ? (w - textWidth) / 2 : margin;
      const top = safeTop + (h - safeTop - safeBottom - blockHeight) / 2;

      if (panel !== "none") {
        ctx.font = font(subSize, 700);
        const panelW = Math.max(textWidth, subtitle ? ctx.measureText(subtitle).width : 0) + 2 * pad;
        const panelX = align === "center" ? (w - panelW) / 2 : left - pad;
        const offset = Math.round(0.12 * fontSize);
        if (panel === "brutal") {
          ctx.fillStyle = "#111";
          ctx.fillRect(panelX + offset, top - pad + offset, panelW, blockHeight + 2 * pad);
          ctx.fillStyle = "#fffdf8";
          ctx.fillRect(panelX, top - pad, panelW, blockHeight + 2 * pad);
          ctx.lineWidth = Math.max(3, Math.round(0.06 * fontSize));
          ctx.strokeStyle = "#111";
          ctx.strokeRect(panelX, top - pad, panelW, blockHeight + 2 * pad);
        } else {
          ctx.fillStyle = "rgba(0,0,0,0.45)";
          ctx.fillRect(panelX, top - pad, panelW, blockHeight + 2 * pad);
        }
      }

      ctx.textBaseline = "top";
      ctx.textAlign = align;
      ctx.fillStyle = panel === "shadow" ? "#ffffff" : textColor;
      ctx.font = font(fontSize);
      const x = align === "center" ? w / 2 : left;
      lines.forEach((line, i) => ctx.fillText(line, x, top + i * fontSize * 1.02));
      if (subtitle) {
        ctx.font = font(subSize, 700);
        ctx.fillText(subtitle, x, top + lines.length * fontSize * 1.02 + 0.6 * subSize);
      }
    }

    if (withGuides && safe && showSafe) {
      ctx.save();
      ctx.setLineDash([16, 12]);
      ctx.lineWidth = Math.max(3, w / 400);
      ctx.strokeStyle = "#ff2d55";
      if (safe.avatar) {
        ctx.beginPath();
        ctx.arc(0.135 * w, 0.95 * h, 0.4 * h, 0, 2 * Math.PI);
        ctx.stroke();
      } else {
        ctx.strokeRect(safe.side, safe.top, w - 2 * safe.side, h - safe.top - safe.bottom);
      }
      ctx.restore();
    }

    if (round) {
      ctx.globalCompositeOperation = "destination-in";
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, Math.min(w, h) / 2, 0, 2 * Math.PI);
      ctx.fill();
      ctx.globalCompositeOperation = "source-over";
    }
  };

  useEffect(() => {
    if (canvasRef.current) draw(canvasRef.current, true);
  });

  useToolStatus(`${spec.label} · ${spec.w} × ${spec.h}${safe ? " · dashed line = safe area (not exported)" : ""}`);

  const download = (mime: string) => {
    const canvas = document.createElement("canvas");
    draw(canvas, false);
    canvas.toBlob((blob) => blob && downloadBlob(blob, `${size}-${spec.w}x${spec.h}.${mime === "image/png" ? "png" : "jpg"}`), mime, 0.92);
  };

  const panelUi = (
    <Fragment>
      <PanelSection title="Format">
        <Select aria-label="Platform size" value={size} onChange={(e) => setSize(e.target.value)}>
          {Object.entries(SOCIAL_SIZES).map(([key, s]) => (
            <option value={key} key={key}>
              {s.label}: {s.w}×{s.h}
            </option>
          ))}
        </Select>
        {safe && <Checkbox label="Show safe area" checked={showSafe} onChange={setShowSafe} />}
        <Checkbox label="Round (circle crop, transparent PNG)" checked={round} onChange={setRound} />
      </PanelSection>
      <PanelSection title="Photo">
        <div className="flex gap-2">
          <Button variant="secondary" icon={ImagePlus} onClick={open}>
            {photo ? "Replace" : "Add photo"}
          </Button>
          {photo && (
            <Button variant="ghost" icon={X} onClick={() => setPhoto(null)}>
              Remove
            </Button>
          )}
        </div>
        {photo && (
          <Fragment>
            <SegmentedControl
              label="Fit"
              size="xs"
              value={fit}
              onChange={setFit}
              options={[
                { value: "cover", label: "Fill" },
                { value: "contain", label: "Fit" },
              ]}
            />
            <Slider label="Zoom" min={50} max={300} value={zoom} onChange={setZoom} format={(v) => `${v}%`} />
            <Slider label="Horizontal" min={0} max={100} value={offsetX} onChange={setOffsetX} format={(v) => `${v}%`} />
            <Slider label="Vertical" min={0} max={100} value={offsetY} onChange={setOffsetY} format={(v) => `${v}%`} />
            <Slider label="Darken" min={0} max={80} value={darken} onChange={setDarken} format={(v) => `${v}%`} />
          </Fragment>
        )}
      </PanelSection>
      <PanelSection title="Background">
        <Select aria-label="Background style" value={bgKind} onChange={(e) => setBgKind(e.target.value as BackgroundKind)}>
          {BACKGROUND_KINDS.map((kind) => (
            <option value={kind.value} key={kind.value}>
              {kind.label}
            </option>
          ))}
        </Select>
        <div className="grid grid-cols-2 gap-2">
          {colors.slice(0, 4).map((color, i) => (
            <ColorInput label={`Color ${i + 1}`} value={color} onChange={(v) => setColors(colors.map((c, j) => (j === i ? v : c)))} key={i} />
          ))}
        </div>
      </PanelSection>
      <PanelSection title="Text">
        <Field label="Headline">{(id) => <Textarea id={id} rows={3} value={headline} onChange={(e) => setHeadline(e.target.value)} />}</Field>
        <Field label="Subtitle">{(id) => <Input id={id} value={subtitle} onChange={(e) => setSubtitle(e.target.value)} />}</Field>
        <SegmentedControl
          label="Align"
          size="xs"
          value={align}
          onChange={setAlign}
          options={[
            { value: "left", label: "Left" },
            { value: "center", label: "Center" },
          ]}
        />
        <SegmentedControl
          label="Panel"
          size="xs"
          value={panel}
          onChange={setPanel}
          options={[
            { value: "brutal", label: "Card" },
            { value: "shadow", label: "Dark" },
            { value: "none", label: "None" },
          ]}
        />
        <Slider label="Text size" min={40} max={180} value={textSize} onChange={setTextSize} format={(v) => `${v}%`} />
        {panel !== "shadow" && <ColorInput label="Text color" value={textColor} onChange={setTextColor} />}
      </PanelSection>
    </Fragment>
  );

  return (
    <ToolLayout panel={panelUi} panelTitle="Social image" panelWidth={320}>
      {input}
      <ToolActions>
        <Button icon={Download} onClick={() => download("image/jpeg")} disabled={round}>
          JPG
        </Button>
        <Button variant="primary" icon={Download} onClick={() => download("image/png")}>
          PNG
        </Button>
      </ToolActions>
      <div
        {...handlers}
        data-over={over || undefined}
        className="checker flex h-full min-h-0 items-center justify-center p-6 data-[over]:outline-4 data-[over]:outline-[var(--cat)]"
      >
        <canvas
          ref={canvasRef}
          aria-label={`${spec.label} preview`}
          className="max-h-full max-w-full border border-border shadow-[var(--sh)]"
          style={{ aspectRatio: `${spec.w} / ${spec.h}`, borderRadius: round ? "50%" : undefined }}
        />
      </div>
    </ToolLayout>
  );
}
