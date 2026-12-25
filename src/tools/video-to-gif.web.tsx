"use client";

import { useEffect, useRef, useState } from "react";
import { Download, ImagePlay, X } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ErrorNotice } from "@/components/tool/kit/display";
import { FileDropZone } from "@/components/tool/kit/files";
import { useObjectUrl } from "@/components/tool/kit/hooks";
import { Field, Input } from "@/components/tool/kit/inputs";
import { ProgressCard, type Progress } from "@/components/tool/kit/progress";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Slider } from "@/components/tool/kit/slider";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { ensureDuration, formatClock, loadVideo, seek } from "@/lib/media/audio";
import { encodeGif } from "@/lib/media/gif";
import { downloadBlob } from "@/lib/design/helpers";
import { formatBytes } from "@/lib/text/helpers";
import { useIncomingFiles } from "@/lib/use-files";

type VideoInfo = { w: number; h: number; duration: number };

export default function VideoToGif() {
  const [file, setFile] = useState<File | null>(null);
  const [info, setInfo] = useState<VideoInfo | null>(null);
  const [start, setStart] = useState(0);
  const [length, setLength] = useState(4);
  const [fps, setFps] = useState(12);
  const [width, setWidth] = useState(480);
  const [loop, setLoop] = useState(true);
  const [colors, setColors] = useState("256");
  const [output, setOutput] = useState<Blob | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const cancelled = useRef(false);
  const url = useObjectUrl(file);
  const outputUrl = useObjectUrl(output);
  const received = useRef(false);

  useIncomingFiles((files) => {
    if (!received.current && files[0]) {
      received.current = true;
      setFile(files[0]);
    }
  });

  const frameCount = Math.max(1, Math.round(fps * length));
  const height = info ? Math.round((width / info.w) * info.h) : 0;
  const estimate = frameCount * width * height * 0.35;

  useToolStatus(progress ? { text: progress.label ?? "Working…", tone: "busy" } : output ? `GIF ${formatBytes(output.size)} · ${frameCount} frames` : info ? `${frameCount} frames at ${width} × ${height}` : "Drop a video");

  const make = async () => {
    if (!url || !info) return;
    cancelled.current = false;
    setOutput(null);
    setError(null);
    const video = await loadVideo(url);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    const frames: Uint8ClampedArray[] = [];
    try {
      for (let index = 0; index < frameCount; index++) {
        if (cancelled.current) return;
        setProgress({ done: index, total: 2 * frameCount, label: `Capturing frame ${index + 1} of ${frameCount}` });
        await seek(video, start + index / fps);
        ctx.drawImage(video, 0, 0, width, height);
        frames.push(ctx.getImageData(0, 0, width, height).data);
      }
      setProgress({ done: frameCount, total: 2 * frameCount, label: "Encoding GIF…" });
      await new Promise((resolve) => setTimeout(resolve, 30));
      const bytes = encodeGif({ frames, width, height, delayMs: Math.round(1000 / fps), loop, colors: Number(colors) });
      setOutput(new Blob([bytes as BlobPart], { type: "image/gif" }));
    } catch {
      setError("The GIF couldn't be created. Try a shorter clip or a smaller width.");
    } finally {
      setProgress(null);
      video.removeAttribute("src");
      video.load();
    }
  };

  if (!file) {
    return (
      <ToolPage>
        <FileDropZone onFiles={(files) => setFile(files[0])} accept="video/*,.mp4,.webm,.mov" title="Drop a video" hint="Turn a clip (up to 20s) into an animated GIF. Frames are captured and encoded in this browser." icon={ImagePlay} />
      </ToolPage>
    );
  }

  return (
    <ToolPage wide>
      <ToolActions>
        <Button size="sm" variant="ghost" icon={X} onClick={() => (cancelled.current = true, setFile(null), setInfo(null), setOutput(null))}>
          Close
        </Button>
        <Button variant="primary" icon={Download} disabled={!output} onClick={() => output && downloadBlob(output, `${file.name.replace(/\.[^.]+$/, "")}.gif`)}>
          Download GIF
        </Button>
      </ToolActions>
      {error && <ErrorNotice error={{ title: "GIF failed.", reason: error, action: "Lower the frame rate or width and try again." }} />}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card overflow-hidden p-0">
          {url && (
            <video
              ref={videoRef}
              src={url}
              controls
              playsInline
              muted
              className="aspect-video w-full bg-black"
              onLoadedMetadata={(event) => {
                const video = event.currentTarget;
                void ensureDuration(video).then((duration) => {
                  setInfo({ w: video.videoWidth, h: video.videoHeight, duration });
                  setWidth(Math.min(480, video.videoWidth));
                  setLength(Math.max(0.5, Math.min(4, duration)));
                });
              }}
              onError={() => setError("This browser can't decode this video.")}
            />
          )}
        </div>
        <div className="card checker flex min-h-[240px] items-center justify-center overflow-hidden p-0">
          {outputUrl ? <img src={outputUrl} alt="GIF preview" className="max-h-full max-w-full" /> : <p className="bg-surface px-3 py-1.5 text-sm">The GIF preview appears here</p>}
        </div>
      </div>
      {info && (
        <section className="card grid gap-5 p-5 md:grid-cols-2">
          <div className="flex items-end gap-2">
            <Field label="Start (seconds)" className="flex-1">
              {(id) => <Input id={id} inputMode="decimal" value={String(start)} onChange={(event) => setStart(Math.max(0, Math.min(info.duration - 0.1, Number(event.target.value) || 0)))} className="font-mono" />}
            </Field>
            <Button size="sm" variant="ghost" onClick={() => videoRef.current && setStart(Number(videoRef.current.currentTime.toFixed(2)))}>
              Use current time
            </Button>
          </div>
          <Slider label="Length" min={0.5} max={Math.min(20, Math.max(0.5, info.duration - start))} step={0.1} value={Math.min(length, info.duration - start)} onChange={setLength} format={(value) => `${value.toFixed(1)}s`} />
          <Slider label="Frame rate" min={4} max={25} value={fps} onChange={setFps} format={(value) => `${value} fps`} />
          <Slider label="Width" min={120} max={Math.min(960, info.w)} step={10} value={width} onChange={setWidth} format={(value) => `${value}px`} />
          <Field label="Colors">
            <SegmentedControl
              label="Colors"
              value={colors}
              onChange={setColors}
              options={[
                { value: "256", label: "256" },
                { value: "128", label: "128" },
                { value: "64", label: "64 (smaller)" },
              ]}
            />
          </Field>
          <Checkbox label="Loop forever" checked={loop} onChange={setLoop} />
          <div className="flex items-center gap-3 md:col-span-2">
            <Button variant="primary" icon={ImagePlay} onClick={() => void make()} disabled={!!progress}>
              Make GIF
            </Button>
            <span className="text-xs text-secondary">
              {formatClock(start)} → {formatClock(start + length)} · {frameCount} frames · roughly {formatBytes(estimate)}
            </span>
          </div>
        </section>
      )}
      {progress && <ProgressCard title="Creating GIF" progress={progress} onCancel={() => (cancelled.current = true)} className="max-w-none" />}
    </ToolPage>
  );
}
