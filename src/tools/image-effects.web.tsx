"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Eye, ImageIcon, RotateCcw } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ColorInput } from "@/components/tool/kit/color-input";
import { FileDropZone } from "@/components/tool/kit/files";
import { ToolLayout } from "@/components/tool/kit/layout";
import { PanelSection } from "@/components/tool/kit/panel";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Slider } from "@/components/tool/kit/slider";
import { cn } from "@/lib/utils";
import { Radio, RadioGroup } from "@/components/ui/radio-group";
import { presetString } from "@/lib/design/helpers";
import { downloadBlob } from "@/lib/files/helpers";
import { EFFECTS } from "@/lib/images/effects";
import { imageDataToBlob, pixelsOf, runEffect } from "@/lib/images/effects-worker";

type ExportFormat = "image/png" | "image/jpeg" | "image/webp";

export default function ImageEffectsTool({
  initial,
  preset,
}: {
  initial?: { files?: File[] };
  preset?: Record<string, unknown>;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const effectIds = EFFECTS.map((item) => item.id);
  const [effectId, setEffectId] = useState<string>(presetString(preset, "effect", effectIds) ?? "duotone");
  const activeEffect = EFFECTS.find((item) => item.id === effectId) ?? EFFECTS[0];
  const [value, setValue] = useState(activeEffect.value?.default ?? 0);
  const [strength, setStrength] = useState(100);
  const [color1, setColor1] = useState("#111111");
  const [color2, setColor2] = useState("#FFD84D");
  const [showOriginal, setShowOriginal] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [format, setFormat] = useState<ExportFormat>("image/png");
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const previewData = useMemo(() => (bitmap ? pixelsOf(bitmap, 1400) : null), [bitmap]);

  const loadFiles = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    try {
      setBitmap(await createImageBitmap(f));
      setFile(f);
      setErrMsg(null);
    } catch {
      setErrMsg("This file couldn't be opened as an image. It may be corrupted or a format this browser can't decode.");
    }
  };

  const initRef = useRef(false);
  useEffect(() => {
    if (!initRef.current && initial?.files?.length) {
      initRef.current = true;
      void loadFiles(initial.files);
    }
  }, [initial]);

  const buildParams = (img: ImageData) => ({
    amount: strength,
    value: ["pixelate", "halftone", "blur"].includes(effectId)
      ? Math.max(1, value * (bitmap ? img.width / bitmap.width : 1))
      : value,
    color1,
    color2,
    seed: 9,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!previewData || !canvas) return;
    let alive = true;
    canvas.width = previewData.width;
    canvas.height = previewData.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    if (showOriginal) {
      ctx.putImageData(previewData, 0, 0);
      return;
    }
    const timer = setTimeout(() => {
      runEffect(previewData, effectId, buildParams(previewData)).then((out) => {
        if (alive) ctx.putImageData(out, 0, 0);
      });
    }, 30);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [previewData, effectId, value, strength, color1, color2, showOriginal]); // eslint-disable-line react-hooks/exhaustive-deps

  useToolStatus(
    errMsg
      ? { text: errMsg, tone: "error" }
      : bitmap
        ? `${bitmap.width} × ${bitmap.height} · ${activeEffect.label}${exporting ? " · rendering full size…" : ""}`
        : "",
  );

  const handleExport = async () => {
    if (!bitmap || !file) return;
    setExporting(true);
    try {
      const full = pixelsOf(bitmap);
      const processed = await runEffect(full, effectId, buildParams(full));
      const ext = format === "image/png" ? "png" : format === "image/jpeg" ? "jpg" : "webp";
      downloadBlob(await imageDataToBlob(processed, format), `${file.name.replace(/\.[^.]+$/, "")}-${effectId}.${ext}`);
    } catch {
      setErrMsg("The image is too large to process in this browser tab. Try a smaller image.");
    } finally {
      setExporting(false);
    }
  };

  if (!bitmap) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6">
        <FileDropZone
          onFiles={loadFiles}
          accept="image/*"
          title="Drop an image"
          hint="Effects run on this device in a background thread."
          icon={ImageIcon}
        />
        {errMsg && <p className="text-sm font-bold text-danger">{errMsg}</p>}
      </div>
    );
  }

  const panel = (
    <>
      <PanelSection title="Effect">
        <RadioGroup
          aria-label="Effect"
          className="grid grid-cols-2 gap-1.5"
          value={effectId}
          onValueChange={(next) => {
            if (!next) return;
            setEffectId(next);
            const found = EFFECTS.find((item) => item.id === next);
            setValue(found?.value?.default ?? 0);
          }}
        >
          {EFFECTS.map((item) => (
            <Radio
              key={item.id}
              value={item.id}
              className="h-auto w-full aspect-auto justify-start rounded-md border border-input bg-background px-2.5 py-1.5 text-left text-xs font-medium text-foreground shadow-xs hover:bg-accent hover:text-accent-foreground data-[checked]:border-primary data-[checked]:bg-primary data-[checked]:text-primary-foreground"
            >
              {item.label}
            </Radio>
          ))}
        </RadioGroup>
      </PanelSection>
      <PanelSection title="Adjust">
        {activeEffect.value && (
          <Slider
            label={activeEffect.value.label}
            min={activeEffect.value.min}
            max={activeEffect.value.max}
            value={value}
            onChange={setValue}
            format={(v) => `${v}${activeEffect.value?.unit ?? ""}`}
          />
        )}
        {activeEffect.colors && (
          <ColorInput label={activeEffect.colors === 2 ? "Shadows" : "Color"} value={color1} onChange={setColor1} />
        )}
        {activeEffect.colors === 2 && <ColorInput label="Highlights" value={color2} onChange={setColor2} />}
        <Slider label="Strength" min={0} max={100} value={strength} onChange={setStrength} format={(v) => `${v}%`} />
      </PanelSection>
      <PanelSection title="Export">
        <SegmentedControl
          label="Format"
          size="xs"
          value={format}
          onChange={setFormat}
          options={[
            { value: "image/png", label: "PNG" },
            { value: "image/jpeg", label: "JPG" },
            { value: "image/webp", label: "WebP" },
          ]}
        />
      </PanelSection>
    </>
  );

  return (
    <ToolLayout panel={panel} panelTitle="Effects">
      <ToolActions>
        <Button
          variant="ghost"
          icon={RotateCcw}
          onClick={() => {
            setBitmap(null);
            setFile(null);
          }}
        >
          New image
        </Button>
        <Button
          icon={Eye}
          aria-pressed={showOriginal}
          onPointerDown={() => setShowOriginal(true)}
          onPointerUp={() => setShowOriginal(false)}
          onPointerLeave={() => setShowOriginal(false)}
          onKeyDown={(e) => e.key === " " && setShowOriginal(true)}
          onKeyUp={() => setShowOriginal(false)}
        >
          Hold for original
        </Button>
        <Button variant="primary" icon={Download} loading={exporting} onClick={() => void handleExport()}>
          Export
        </Button>
      </ToolActions>
      <div className="checker flex h-full min-h-0 items-center justify-center p-6">
        <canvas
          ref={canvasRef}
          aria-label={`${activeEffect.label} preview`}
          className="max-h-full max-w-full border border-border shadow-[var(--sh)]"
        />
      </div>
    </ToolLayout>
  );
}
