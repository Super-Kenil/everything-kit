"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, FileArchive, Image as ImageIcon, RotateCcw, Type } from "lucide-react";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ColorInput } from "@/components/tool/kit/color-input";
import { FileDropZone } from "@/components/tool/kit/files";
import { Field, Input } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { PanelSection } from "@/components/tool/kit/panel";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Slider } from "@/components/tool/kit/slider";
import { toast } from "@/components/tool/kit/toast";
import { buildZip, downloadBlob, downloadText, presetString, type ToolPreset } from "@/lib/design/helpers";
import { formatBytes } from "@/lib/store";
import { useIncomingFiles } from "@/lib/use-files";

interface IconEntry {
  name: string;
  size: number;
  opaque?: boolean;
  pad?: number;
}

const FAVICON_FILES: IconEntry[] = [
  { name: "favicon-16x16.png", size: 16 },
  { name: "favicon-32x32.png", size: 32 },
  { name: "favicon-48x48.png", size: 48 },
  { name: "apple-touch-icon.png", size: 180, opaque: true },
  { name: "android-chrome-192x192.png", size: 192 },
  { name: "android-chrome-512x512.png", size: 512 },
  { name: "maskable-512x512.png", size: 512, opaque: true, pad: 0.1 },
];

const APP_FILES: IconEntry[] = [
  ...[1024, 180, 167, 152, 120, 87, 80, 76, 60, 58, 40, 29, 20].map((size) => ({
    name: `ios/AppIcon-${size}.png`,
    size,
    opaque: true,
  })),
  ...([
    ["mdpi", 48],
    ["hdpi", 72],
    ["xhdpi", 96],
    ["xxhdpi", 144],
    ["xxxhdpi", 192],
  ] as const).map(([density, size]) => ({
    name: `android/mipmap-${density}/ic_launcher.png`,
    size,
  })),
  { name: "android/play-store-512.png", size: 512 },
];

const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256];

const HTML_SNIPPET = `<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">`;

function buildManifest(name: string, theme: string, bg: string): string {
  return JSON.stringify(
    {
      name,
      short_name: name.slice(0, 12),
      icons: [
        { src: "/android-chrome-192x192.png", sizes: "192x192", type: "image/png" },
        { src: "/android-chrome-512x512.png", sizes: "512x512", type: "image/png" },
        { src: "/maskable-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
      theme_color: theme,
      background_color: bg,
      display: "standalone",
    },
    null,
    2
  );
}

async function decodeFileImage(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

function resizeDownCanvas(src: HTMLCanvasElement, targetW: number, targetH: number): HTMLCanvasElement {
  let cur = src;
  let w = src.width;
  let h = src.height;
  while (w / 2 >= 1.0001 * targetW && h / 2 >= 1.0001 * targetH) {
    const nw = Math.round(w / 2);
    const nh = Math.round(h / 2);
    const step = makeCanvas(nw, nh);
    const sctx = step.getContext("2d")!;
    sctx.imageSmoothingQuality = "high";
    sctx.drawImage(cur, 0, 0, nw, nh);
    cur = step;
    w = nw;
    h = nh;
  }
  const out = makeCanvas(targetW, targetH);
  const octx = out.getContext("2d")!;
  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = "high";
  octx.drawImage(cur, 0, 0, targetW, targetH);
  return out;
}

interface DrawOpts {
  source: "image" | "text";
  img: HTMLImageElement | null;
  text: string;
  fg: string;
  bg: string;
  fill: boolean;
  shape: "square" | "rounded" | "circle";
  padding: number;
  weight: number;
}

function renderIconCanvas(opts: DrawOpts, size: number, entry: { opaque?: boolean; pad?: number } = {}) {
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext("2d")!;
  const radius = opts.shape === "circle" ? size / 2 : opts.shape === "rounded" ? 0.22 * size : 0;
  const fillBg = opts.fill || entry.opaque;

  ctx.save();
  if (radius && !entry.opaque) {
    ctx.beginPath();
    ctx.roundRect(0, 0, size, size, radius);
    ctx.clip();
  }
  if (fillBg) {
    ctx.fillStyle = opts.bg;
    ctx.fillRect(0, 0, size, size);
  }

  const inset = size * (opts.padding / 100 + (entry.pad ?? 0));
  const inner = size - 2 * inset;

  if (opts.source === "image" && opts.img) {
    const nw = opts.img.naturalWidth || 512;
    const nh = opts.img.naturalHeight || 512;
    const ratio = Math.min(inner / nw, inner / nh);
    const dw = Math.max(1, Math.round(nw * ratio));
    const dh = Math.max(1, Math.round(nh * ratio));
    if (ratio < 0.5) {
      const tmp = makeCanvas(nw, nh);
      tmp.getContext("2d")!.drawImage(opts.img, 0, 0, nw, nh);
      ctx.drawImage(resizeDownCanvas(tmp, dw, dh), (size - dw) / 2, (size - dh) / 2);
    } else {
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(opts.img, (size - dw) / 2, (size - dh) / 2, dw, dh);
    }
  } else if (opts.text) {
    const glyphs = [...opts.text].length;
    ctx.fillStyle = opts.fg;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    let fontSize = inner * (glyphs <= 1 ? 0.8 : glyphs === 2 ? 0.62 : 0.46);
    ctx.font = `${opts.weight} ${fontSize}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;
    const measured = ctx.measureText(opts.text).width;
    if (measured > inner) {
      fontSize *= inner / measured;
      ctx.font = `${opts.weight} ${fontSize}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;
    }
    ctx.fillText(opts.text, size / 2, size / 2 + 0.04 * fontSize);
  }

  ctx.restore();
  return canvas;
}

async function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode"))), "image/png")
  );
  return new Uint8Array(await blob.arrayBuffer());
}

export default function FaviconGenerator({ preset }: { preset?: ToolPreset }) {
  const mode = presetString(preset, "mode", ["favicon", "ico", "app"]) ?? "favicon";
  const initialSource = presetString(preset, "source", ["text"]) ?? "image";

  const [source, setSource] = useState<"image" | "text">(initialSource);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [fileBase, setFileBase] = useState("icon");
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("E");
  const [fg, setFg] = useState("#111111");
  const [bg, setBg] = useState("#FFD84D");
  const [fillBg, setFillBg] = useState(initialSource === "text");
  const [shape, setShape] = useState<"square" | "rounded" | "circle">("rounded");
  const [padding, setPadding] = useState(initialSource === "text" ? 6 : 0);
  const [weight, setWeight] = useState(800);
  const [icoSizes, setIcoSizes] = useState<number[]>([16, 32, 48]);
  const [siteName, setSiteName] = useState("My site");
  const [busy, setBusy] = useState(false);

  const previewRef = useRef<HTMLDivElement | null>(null);

  const drawOpts = useMemo<DrawOpts>(
    () => ({
      source,
      img,
      text,
      fg,
      bg,
      fill: fillBg || source === "text",
      shape,
      padding,
      weight,
    }),
    [source, img, text, fg, bg, fillBg, shape, padding, weight]
  );

  const openFiles = useCallback(async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    try {
      setImg(await decodeFileImage(file));
      setFileBase(file.name.replace(/\.[^.]+$/, "") || "icon");
      setSource("image");
      setError(null);
    } catch {
      setError("This file couldn't be opened as an image.");
    }
  }, []);

  useIncomingFiles(openFiles);

  const ready = source === "text" ? Boolean(text.trim()) : Boolean(img);

  useEffect(() => {
    const root = previewRef.current;
    if (!root || !ready) return;
    root.querySelectorAll<HTMLCanvasElement>("canvas[data-size]").forEach((canvas) => {
      const targetSize = Number(canvas.dataset.size) * Math.min(2, window.devicePixelRatio || 1);
      const rendered = renderIconCanvas(drawOpts, targetSize);
      canvas.width = targetSize;
      canvas.height = targetSize;
      canvas.getContext("2d")!.drawImage(rendered, 0, 0);
    });
  }, [drawOpts, ready]);

  useToolStatus(
    error
      ? { text: error, tone: "error" }
      : busy
        ? { text: "Encoding…", tone: "busy" }
        : ready
          ? mode === "app"
            ? `${APP_FILES.length} app icons`
            : mode === "ico"
              ? `ICO with ${icoSizes.length} sizes`
              : `${FAVICON_FILES.length + 1} favicon files`
          : "Drop an image or switch to Text"
  );

  const buildIco = async (sizes: number[]): Promise<Uint8Array> => {
    const pngs = await Promise.all(
      sizes.map(async (s) => ({ size: s, png: await canvasToPngBytes(renderIconCanvas(drawOpts, s)) }))
    );
    const headerLen = 6 + 16 * pngs.length;
    const totalLen = headerLen + pngs.reduce((sum, item) => sum + item.png.length, 0);
    const out = new Uint8Array(totalLen);
    const view = new DataView(out.buffer);
    view.setUint16(2, 1, true);
    view.setUint16(4, pngs.length, true);

    let offset = headerLen;
    pngs.forEach((item, idx) => {
      if (item.size < 1 || item.size > 256) throw new Error("ICO images must be 1–256 px.");
      const dir = 6 + 16 * idx;
      out[dir] = item.size === 256 ? 0 : item.size;
      out[dir + 1] = item.size === 256 ? 0 : item.size;
      view.setUint16(dir + 4, 1, true);
      view.setUint16(dir + 6, 32, true);
      view.setUint32(dir + 8, item.png.length, true);
      view.setUint32(dir + 12, offset, true);
      out.set(item.png, offset);
      offset += item.png.length;
    });

    return out;
  };

  const handleDownload = async () => {
    if (!ready) return;
    setBusy(true);
    try {
      if (mode === "ico") {
        const bytes = await buildIco([...icoSizes].sort((a, b) => a - b));
        downloadBlob(new Blob([new Uint8Array(bytes)], { type: "image/x-icon" }), "favicon.ico");
        toast(`favicon.ico saved (${formatBytes(bytes.length)})`);
        return;
      }

      const list = mode === "app" ? APP_FILES : FAVICON_FILES;
      const files: { name: string; data: Uint8Array }[] = await Promise.all(
        list.map(async (entry) => ({
          name: entry.name,
          data: await canvasToPngBytes(renderIconCanvas(drawOpts, entry.size, entry)),
        }))
      );

      if (mode === "favicon") {
        files.unshift({ name: "favicon.ico", data: await buildIco([16, 32, 48]) });
        files.push({
          name: "site.webmanifest",
          data: new TextEncoder().encode(buildManifest(siteName, bg, bg)),
        });
        files.push({
          name: "favicon-snippet.html",
          data: new TextEncoder().encode(`${HTML_SNIPPET}\n`),
        });
      }

      const zipBlob = await buildZip(files);
      downloadBlob(zipBlob, mode === "app" ? `${fileBase}-app-icons.zip` : "favicons.zip");
      toast(`${files.length} files saved as ZIP`);
    } catch {
      setError("The icons couldn't be encoded in this browser.");
    } finally {
      setBusy(false);
    }
  };

  if (source === "image" && !img) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 p-6">
        <FileDropZone
          onFiles={openFiles}
          accept={presetString(preset, "accept") ?? "image/*,.svg"}
          title={presetString(preset, "dropTitle") ?? "Drop a logo or image"}
          hint={presetString(preset, "dropHint") ?? "PNG, SVG, JPG or WebP. Square images with some padding work best."}
          icon={ImageIcon}
        />
        <Button
          icon={Type}
          onClick={() => {
            setSource("text");
            setFillBg(true);
            setPadding(6);
          }}
        >
          Make one from a letter or emoji instead
        </Button>
        {error && <p className="text-sm font-bold text-danger">{error}</p>}
      </div>
    );
  }

  const previewSizes = mode === "app" ? [29, 40, 60, 120, 180] : [16, 32, 48, 96, 180];

  const panel = (
    <>
      <PanelSection title="Source">
        <SegmentedControl
          label="Source"
          value={source}
          onChange={setSource}
          options={[
            { value: "image", label: "Image" },
            { value: "text", label: "Letter / emoji" },
          ]}
        />
        {source === "text" && (
          <>
            <Field label="Text">
              {(id) => (
                <Input
                  id={id}
                  value={text}
                  onChange={(e) => setText(e.target.value.slice(0, 4))}
                  placeholder="A or E"
                  className="text-lg"
                />
              )}
            </Field>
            <ColorInput label="Text colour" value={fg} onChange={setFg} />
            <Slider label="Weight" min={400} max={900} step={100} value={weight} onChange={setWeight} />
          </>
        )}
        {source === "image" && img && (
          <Button size="sm" icon={ImageIcon} onClick={() => setImg(null)}>
            Choose another image
          </Button>
        )}
      </PanelSection>

      <PanelSection title="Shape">
        <SegmentedControl
          label="Shape"
          value={shape}
          onChange={setShape}
          options={[
            { value: "square", label: "Square" },
            { value: "rounded", label: "Rounded" },
            { value: "circle", label: "Circle" },
          ]}
        />
        <Slider
          label="Padding"
          min={0}
          max={30}
          value={padding}
          onChange={setPadding}
          format={(v) => `${v}%`}
        />
        {source === "image" && <Checkbox label="Fill background" checked={fillBg} onChange={setFillBg} />}
        {(fillBg || source === "text") && <ColorInput label="Background" value={bg} onChange={setBg} />}
      </PanelSection>

      {mode === "ico" && (
        <PanelSection title="Sizes in the .ico">
          <div className="grid grid-cols-3 gap-2">
            {ICO_SIZES.map((s) => (
              <Checkbox
                key={s}
                label={`${s}px`}
                checked={icoSizes.includes(s)}
                onChange={(checked) =>
                  setIcoSizes(checked ? [...icoSizes, s] : icoSizes.filter((n) => n !== s))
                }
              />
            ))}
          </div>
        </PanelSection>
      )}

      {mode === "favicon" && (
        <PanelSection title="Web app manifest">
          <Field label="Site name">
            {(id) => <Input id={id} value={siteName} onChange={(e) => setSiteName(e.target.value)} />}
          </Field>
        </PanelSection>
      )}
    </>
  );

  return (
    <ToolLayout panel={panel} panelTitle="Icon">
      <ToolActions>
        <Button
          variant="ghost"
          icon={RotateCcw}
          onClick={() => {
            setImg(null);
            setSource("image");
          }}
        >
          Start over
        </Button>
        <Button
          variant="primary"
          icon={mode === "ico" ? Download : FileArchive}
          loading={busy}
          disabled={!ready || (mode === "ico" && !icoSizes.length)}
          onClick={() => void handleDownload()}
        >
          {mode === "ico" ? "Download .ico" : "Download ZIP"}
        </Button>
      </ToolActions>

      <div ref={previewRef} className="flex flex-col gap-6 p-6">
        <section className="card p-5" aria-label="Icon preview">
          <span className="label">Preview</span>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {["#ffffff", "#1d1d1f"].map((surfaceBg) => (
              <div
                key={surfaceBg}
                className="flex flex-wrap items-end gap-4 rounded-md border border-border p-4"
                style={{ background: surfaceBg }}
              >
                {previewSizes.map((s) => (
                  <div key={s} className="flex flex-col items-center gap-1">
                    <canvas
                      data-size={s}
                      style={{ width: s > 96 ? 96 : s, height: s > 96 ? 96 : s }}
                      aria-label={`${s} pixel icon`}
                    />
                    <span className="font-mono text-[10px]" style={{ color: surfaceBg === "#ffffff" ? "#555" : "#bbb" }}>
                      {s}
                    </span>
                  </div>
                ))}
              </div>
            ))}
          </div>

          <div
            className="mt-4 flex max-w-sm items-center gap-2 rounded-t-lg border border-b-0 border-border bg-surface-2 px-3 py-2"
            aria-hidden
          >
            <canvas data-size={16} style={{ width: 16, height: 16 }} />
            <span className="truncate text-xs font-semibold">{siteName}</span>
          </div>
        </section>

        {mode === "favicon" && (
          <section className="card flex flex-col gap-3 p-5">
            <div className="flex items-center justify-between">
              <span className="label">Add to your &lt;head&gt;</span>
              <div className="flex gap-2">
                <CopyButton text={HTML_SNIPPET} />
                <Button
                  size="sm"
                  icon={Download}
                  onClick={() =>
                    downloadText(buildManifest(siteName, bg, bg), "site.webmanifest", "application/manifest+json")
                  }
                >
                  Manifest
                </Button>
              </div>
            </div>
            <pre className="overflow-x-auto rounded-md border border-border bg-field p-3 font-mono text-xs">
              {HTML_SNIPPET}
            </pre>
            <p className="text-xs text-secondary">
              The ZIP has favicon.ico (16/32/48), PNG favicons, an Apple touch icon, Android/PWA icons
              including a maskable one, the manifest and this snippet.
            </p>
          </section>
        )}

        {mode === "app" && (
          <p className="text-xs text-secondary">
            iOS icons are opaque squares (iOS rounds the corners itself); Android launcher icons keep your
            shape. 1024 px is the App Store size.
          </p>
        )}
      </div>
    </ToolLayout>
  );
}
