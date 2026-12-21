"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Download, ImagePlus, Trash2 } from "lucide-react";
import { Button, IconButton } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { FileDropZone, useFilePicker } from "@/components/tool/kit/files";
import { ToolLayout } from "@/components/tool/kit/layout";
import { PanelSection } from "@/components/tool/kit/panel";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Slider } from "@/components/tool/kit/slider";
import { encodeGif } from "@/lib/media/gif";
import { downloadBlob } from "@/lib/design/helpers";
import { formatBytes } from "@/lib/text/helpers";
import { useIncomingFiles } from "@/lib/use-files";

type Item = { file: File; bmp: ImageBitmap };

export default function GifMaker() {
  const [items, setItems] = useState<Item[]>([]);
  const [width, setWidth] = useState(480);
  const [delay, setDelay] = useState(500);
  const [loop, setLoop] = useState(true);
  const [fit, setFit] = useState<"contain" | "cover">("contain");
  const [colors, setColors] = useState("256");
  const [busy, setBusy] = useState(false);
  const [output, setOutput] = useState<{ url: string; size: number; blob: Blob } | null>(null);
  const [tick, setTick] = useState(0);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const received = useRef(false);

  const add = async (files: File[]) => {
    const images = files.filter((file) => file.type.startsWith("image/"));
    const decoded = await Promise.all(
      images.map((file) =>
        createImageBitmap(file).then(
          (bmp) => ({ file, bmp }),
          () => null,
        ),
      ),
    );
    setItems((current) => [...current, ...decoded.filter((item): item is Item => !!item)]);
  };

  useIncomingFiles((files) => {
    if (!received.current && files.length) {
      received.current = true;
      void add(files);
    }
  });

  const picker = useFilePicker({ accept: "image/*", multiple: true, onFiles: (files) => void add(files) });
  const first = items[0]?.bmp;
  const height = first ? Math.max(2, Math.round((width * first.height) / first.width)) : 0;

  const paint = (ctx: CanvasRenderingContext2D, image: ImageBitmap) => {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    const scale = fit === "contain" ? Math.min(width / image.width, height / image.height) : Math.max(width / image.width, height / image.height);
    ctx.drawImage(image, (width - image.width * scale) / 2, (height - image.height * scale) / 2, image.width * scale, image.height * scale);
  };

  useEffect(() => {
    if (!items.length) return;
    const id = setInterval(() => setTick((value) => (value + 1) % items.length), delay);
    return () => clearInterval(id);
  }, [items.length, delay]);

  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas || !items.length || !items[tick % items.length]) return;
    canvas.width = width;
    canvas.height = height;
    paint(canvas.getContext("2d")!, items[tick % items.length].bmp);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, tick, width, height, fit]);

  useToolStatus(busy ? "Encoding…" : items.length ? `${items.length} frames · ${width}×${height} · ${((items.length * delay) / 1000).toFixed(1)}s${output ? ` · ${formatBytes(output.size)}` : ""}` : "Add images");

  const make = async () => {
    if (!items.length) return;
    setBusy(true);
    await new Promise((resolve) => setTimeout(resolve, 30));
    try {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d")!;
      const frames = items.map((item) => {
        paint(ctx, item.bmp);
        return ctx.getImageData(0, 0, width, height).data;
      });
      const bytes = encodeGif({ frames, width, height, delayMs: delay, loop, colors: Number(colors) });
      const blob = new Blob([bytes as BlobPart], { type: "image/gif" });
      if (output) URL.revokeObjectURL(output.url);
      setOutput({ url: URL.createObjectURL(blob), size: blob.size, blob });
    } finally {
      setBusy(false);
    }
  };

  const move = (index: number, delta: number) =>
    setItems((current) => {
      const copy = [...current];
      [copy[index], copy[index + delta]] = [copy[index + delta], copy[index]];
      return copy;
    });

  if (!items.length) {
    return (
      <div className="flex h-full min-h-[420px] items-center justify-center p-6">
        <FileDropZone onFiles={(files) => void add(files)} multiple accept="image/*" title="Drop images in order" hint="Each image becomes a frame of an animated GIF." icon={ImagePlus} />
      </div>
    );
  }

  const panel = (
    <>
      <PanelSection title="Timing">
        <Slider label="Frame duration" min={20} max={3000} step={10} value={delay} onChange={setDelay} format={(value) => `${value} ms`} />
        <Checkbox label="Loop forever" checked={loop} onChange={setLoop} />
      </PanelSection>
      <PanelSection title="Size">
        <Slider label="Width" min={80} max={1200} step={10} value={width} onChange={setWidth} format={(value) => `${value}px × ${height}px`} />
        <SegmentedControl
          label="Fit"
          size="xs"
          value={fit}
          onChange={setFit}
          options={[
            { value: "contain", label: "Fit" },
            { value: "cover", label: "Fill" },
          ]}
        />
        <SegmentedControl
          label="Colors"
          size="xs"
          value={colors}
          onChange={setColors}
          options={[
            { value: "64", label: "64" },
            { value: "128", label: "128" },
            { value: "256", label: "256" },
          ]}
        />
      </PanelSection>
      <PanelSection title={`Frames · ${items.length}`}>
        <ol className="flex flex-col gap-1">
          {items.map((item, index) => (
            <li className="flex items-center gap-1 text-xs" key={`${item.file.name}-${index}`}>
              <span className="w-5 font-mono">{index + 1}</span>
              <span className="min-w-0 flex-1 truncate">{item.file.name}</span>
              <IconButton icon={ArrowUp} size="xs" label="Move up" disabled={index === 0} onClick={() => move(index, -1)} />
              <IconButton icon={ArrowDown} size="xs" label="Move down" disabled={index === items.length - 1} onClick={() => move(index, 1)} />
              <IconButton icon={Trash2} size="xs" label={`Remove frame ${index + 1}`} onClick={() => setItems(items.filter((_, itemIndex) => itemIndex !== index))} />
            </li>
          ))}
        </ol>
      </PanelSection>
    </>
  );

  return (
    <ToolLayout panel={panel} panelTitle="GIF">
      {picker.input}
      <ToolActions>
        <Button icon={ImagePlus} onClick={picker.open}>
          Add frames
        </Button>
        {output && (
          <Button icon={Download} onClick={() => downloadBlob(output.blob, "animation.gif")}>
            GIF ({formatBytes(output.size)})
          </Button>
        )}
        <Button variant="primary" loading={busy} onClick={() => void make()}>
          Make GIF
        </Button>
      </ToolActions>
      <div className="checker flex h-full min-h-0 flex-col items-center justify-center gap-4 p-6">
        <div className="grid gap-4 md:grid-cols-2">
          <figure className="flex flex-col items-center gap-1">
            <canvas ref={previewRef} aria-label="Live preview" className="max-h-[50vh] max-w-full border border-border bg-white" />
            <figcaption className="label">Preview</figcaption>
          </figure>
          {output && (
            <figure className="flex flex-col items-center gap-1">
              <img src={output.url} alt="Generated GIF" className="max-h-[50vh] max-w-full border border-border" />
              <figcaption className="label">GIF · {formatBytes(output.size)}</figcaption>
            </figure>
          )}
        </div>
      </div>
    </ToolLayout>
  );
}
