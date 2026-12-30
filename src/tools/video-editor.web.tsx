"use client";

import { useEffect, useRef, useState } from "react";
import { Clapperboard, Download, Square, X } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ErrorNotice } from "@/components/tool/kit/display";
import { FileDropZone } from "@/components/tool/kit/files";
import { Field } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { PanelSection } from "@/components/tool/kit/panel";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Slider } from "@/components/tool/kit/slider";
import { toast } from "@/components/tool/kit/toast";
import { Progress, ProgressIndicator, ProgressTrack } from "@/components/ui/progress";
import { Toggle, ToggleGroup } from "@/components/ui/toggle";
import { ensureDuration, formatClock } from "@/lib/media/audio";
import { downloadBlob, presetString, type ToolPreset } from "@/lib/design/helpers";
import { formatBytes } from "@/lib/text/helpers";
import { useIncomingFiles } from "@/lib/use-files";

const RATIOS = [
  { label: "Original", v: null },
  { label: "1:1", v: 1 },
  { label: "9:16", v: 9 / 16 },
  { label: "4:5", v: 0.8 },
  { label: "16:9", v: 16 / 9 },
  { label: "4:3", v: 4 / 3 },
] as const;

const BITRATES = { high: 6e6, medium: 25e5, low: 9e5 } as const;
const WEBM = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
const MP4 = ["video/mp4;codecs=avc1,mp4a", "video/mp4"];

type Focus = "trim" | "crop" | "compress" | "rotate" | "speed" | "convert";
type VideoInfo = { w: number; h: number; duration: number };

function mimeFor(format: string) {
  const list = format === "mp4" ? [...MP4, ...WEBM] : [...WEBM, ...MP4];
  if (typeof MediaRecorder === "undefined") return null;
  return list.find((type) => MediaRecorder.isTypeSupported(type)) ?? null;
}

export default function VideoEditor({ preset }: { preset?: ToolPreset }) {
  const focus = (presetString(preset, "focus", ["trim", "crop", "compress", "rotate", "speed", "convert"] as const) ?? "trim") as Focus;
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [info, setInfo] = useState<VideoInfo | null>(null);
  const [range, setRange] = useState<[number, number]>([0, 0]);
  const [ratio, setRatio] = useState<number | null>(focus === "crop" ? 1 : null);
  const [posX, setPosX] = useState(50);
  const [posY, setPosY] = useState(50);
  const [scale, setScale] = useState(focus === "compress" ? 50 : 100);
  const [quality, setQuality] = useState<keyof typeof BITRATES>(focus === "compress" ? "medium" : "high");
  const [muted, setMuted] = useState(false);
  const [fps, setFps] = useState("30");
  const [rotate, setRotate] = useState(focus === "rotate" ? 90 : 0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [speed, setSpeed] = useState(focus === "speed" ? 2 : 1);
  const [format, setFormat] = useState<string>(
    presetString(preset, "format", ["webm", "mp4"] as const) ?? "webm",
  );
  const [progress, setProgress] = useState<number | null>(null);
  const [saved, setSaved] = useState<{ size: number; type: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const cancelRef = useRef<(() => void) | null>(null);
  const received = useRef(false);

  useIncomingFiles((files) => {
    if (!received.current && files[0]) {
      received.current = true;
      setFile(files[0]);
    }
  });

  useEffect(() => {
    if (!file) return;
    const next = URL.createObjectURL(file);
    setUrl(next);
    setInfo(null);
    setSaved(null);
    return () => URL.revokeObjectURL(next);
  }, [file]);

  const crop = (() => {
    if (!info) return { x: 0, y: 0, w: 0, h: 0 };
    let w = info.w;
    let h = info.h;
    if (ratio) {
      if (w / h > ratio) w = Math.round(h * ratio);
      else h = Math.round(w / ratio);
    }
    return { x: Math.round(((info.w - w) * posX) / 100), y: Math.round(((info.h - h) * posY) / 100), w, h };
  })();

  const outW = Math.max(2, 2 * Math.round((crop.w * scale) / 100 / 2));
  const outH = Math.max(2, 2 * Math.round((crop.h * scale) / 100 / 2));
  const [videoW, videoH] = rotate % 180 ? [outH, outW] : [outW, outH];
  const clipLength = Math.max(0, range[1] - range[0]);
  const outputLength = clipLength / speed;
  const mime = mimeFor(format);
  const formats = ["webm", "mp4"].filter((value) => {
    const list = value === "mp4" ? MP4 : WEBM;
    return typeof MediaRecorder !== "undefined" && list.some((type) => MediaRecorder.isTypeSupported(type));
  });

  useToolStatus(
    progress !== null
      ? `Encoding in real time… ${Math.round(100 * progress)}% (${formatClock(outputLength * (1 - progress))} left)`
      : info
        ? `${info.w}×${info.h} → ${videoW}×${videoH} · ${formatClock(clipLength)} clip${speed !== 1 ? ` → ${formatClock(outputLength)} at ${speed}×` : ""}${mime ? "" : " · this browser can't record video"}`
        : file
          ? "Loading…"
          : "Drop a video",
  );

  const exportVideo = async () => {
    if (!file || !info || !mime) return;
    setError(null);
    const video = document.createElement("video");
    video.src = url!;
    video.playsInline = true;
    video.preload = "auto";
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error("decode"));
    });
    await ensureDuration(video);
    const canvas = document.createElement("canvas");
    canvas.width = videoW;
    canvas.height = videoH;
    const ctx = canvas.getContext("2d")!;
    const [sw, sh] = rotate % 180 ? [videoH, videoW] : [videoW, videoH];
    const draw = () => {
      ctx.save();
      ctx.translate(videoW / 2, videoH / 2);
      ctx.rotate((rotate * Math.PI) / 180);
      ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
      ctx.drawImage(video, crop.x, crop.y, crop.w, crop.h, -sw / 2, -sh / 2, sw, sh);
      ctx.restore();
    };
    const stream = canvas.captureStream(Number(fps));
    let context: AudioContext | null = null;
    if (!muted) {
      try {
        context = new AudioContext();
        const destination = context.createMediaStreamDestination();
        context.createMediaElementSource(video).connect(destination);
        destination.stream.getAudioTracks().forEach((track) => stream.addTrack(track));
      } catch {}
    }
    const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: BITRATES[quality], audioBitsPerSecond: 128000 });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => event.data.size && chunks.push(event.data);
    const stopped = new Promise<void>((resolve) => (recorder.onstop = () => resolve()));
    video.currentTime = range[0];
    await new Promise<void>((resolve) => (video.onseeked = () => resolve()));
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      video.pause();
      if (recorder.state !== "inactive") recorder.stop();
    };
    cancelRef.current = finish;
    const tick = () => {
      if (done) return;
      draw();
      setProgress(Math.min(1, (video.currentTime - range[0]) / (clipLength || 1)));
      if (video.currentTime >= range[1] || video.ended) {
        finish();
        return;
      }
      if ("requestVideoFrameCallback" in video) video.requestVideoFrameCallback(tick);
      else requestAnimationFrame(tick);
    };
    recorder.start(250);
    draw();
    video.playbackRate = speed;
    try {
      await video.play();
    } catch {
      video.muted = true;
      await video.play();
    }
    tick();
    video.onended = finish;
    await stopped;
    context?.close();
    setProgress(null);
    cancelRef.current = null;
    const type = mime.split(";")[0];
    const blob = new Blob(chunks, { type });
    if (!blob.size) {
      toast("Nothing was recorded: try again", "error");
      return;
    }
    setSaved({ size: blob.size, type });
    downloadBlob(blob, `${file.name.replace(/\.[^.]+$/, "")}-edited.${type === "video/mp4" ? "mp4" : "webm"}`);
  };

  if (!file) {
    return (
      <div className="flex h-full min-h-[420px] items-center justify-center p-6">
        <FileDropZone
          onFiles={(files) => setFile(files[0])}
          accept={presetString(preset, "accept") ?? "video/*,.mp4,.webm,.mov,.mkv"}
          title={presetString(preset, "dropTitle") ?? "Drop a video"}
          hint={presetString(preset, "dropHint") ?? "Trim, crop, resize and re-encode in this browser. Encoding runs in real time."}
          icon={Clapperboard}
        />
      </div>
    );
  }

  const panel = (
    <>
      <PanelSection title="Trim">
        {info && (
          <>
            <Slider label="Start" min={0} max={info.duration} step={0.05} value={range[0]} onChange={(value) => (setRange([Math.min(value, range[1] - 0.1), range[1]]), videoRef.current && (videoRef.current.currentTime = value))} format={(value) => formatClock(value)} />
            <Slider label="End" min={0} max={info.duration} step={0.05} value={range[1]} onChange={(value) => (setRange([range[0], Math.max(value, range[0] + 0.1)]), videoRef.current && (videoRef.current.currentTime = value))} format={(value) => formatClock(value)} />
          </>
        )}
      </PanelSection>
      <PanelSection title="Crop">
        <ToggleGroup
          aria-label="Aspect ratio"
          value={[RATIOS.find((item) => item.v === ratio)?.label ?? "Original"]}
          onValueChange={(next) => {
            const label = next[0];
            if (!label) return;
            const found = RATIOS.find((item) => item.label === label);
            if (found) setRatio(found.v);
          }}
        >
          {RATIOS.map((item) => (
            <Toggle key={item.label} value={item.label} variant="solid" size="xs">
              {item.label}
            </Toggle>
          ))}
        </ToggleGroup>
        {ratio && (
          <>
            <Slider label="Horizontal position" min={0} max={100} value={posX} onChange={setPosX} format={(value) => `${value}%`} />
            <Slider label="Vertical position" min={0} max={100} value={posY} onChange={setPosY} format={(value) => `${value}%`} />
          </>
        )}
      </PanelSection>
      <PanelSection title="Rotate & speed">
        <Field label="Rotate">
          <SegmentedControl
            label="Rotate"
            size="xs"
            value={String(rotate)}
            onChange={(value) => setRotate(Number(value))}
            options={[
              { value: "0", label: "0°" },
              { value: "90", label: "90° ↻" },
              { value: "180", label: "180°" },
              { value: "270", label: "90° ↺" },
            ]}
          />
        </Field>
        <div className="flex gap-4">
          <Checkbox label="Flip horizontal" checked={flipH} onChange={setFlipH} />
          <Checkbox label="Flip vertical" checked={flipV} onChange={setFlipV} />
        </div>
        <Slider label="Speed" min={0.25} max={4} step={0.25} value={speed} onChange={setSpeed} format={(value) => `${value}×`} defaultValue={1} />
      </PanelSection>
      <PanelSection title="Output">
        <Slider label="Size" min={20} max={100} step={5} value={scale} onChange={setScale} format={(value) => `${value}% · ${videoW}×${videoH}`} />
        <Field label="Quality">
          <SegmentedControl
            label="Quality"
            size="xs"
            value={quality}
            onChange={setQuality}
            options={[
              { value: "high", label: "High" },
              { value: "medium", label: "Medium" },
              { value: "low", label: "Small file" },
            ]}
          />
        </Field>
        <Field label="Frame rate">
          <SegmentedControl
            label="Frame rate"
            size="xs"
            value={fps}
            onChange={setFps}
            options={[
              { value: "24", label: "24" },
              { value: "30", label: "30" },
              { value: "60", label: "60" },
            ]}
          />
        </Field>
        <Checkbox label="Remove audio" checked={muted} onChange={setMuted} />
        {formats.length > 1 && (
          <Field label="Format">
            <SegmentedControl label="Format" size="xs" value={format} onChange={setFormat} options={formats.map((value) => ({ value, label: value.toUpperCase() }))} />
          </Field>
        )}
        <p className="text-2xs text-secondary">
          Output: {mime ? (mime.startsWith("video/mp4") ? "MP4" : "WebM") : "not supported in this browser"}. Encoding takes as long as the clip plays ({formatClock(outputLength)}).
        </p>
      </PanelSection>
    </>
  );

  return (
    <ToolLayout panel={panel} panelTitle="Video">
      <ToolActions>
        <Button variant="ghost" icon={X} onClick={() => (cancelRef.current?.(), setFile(null))}>
          Close
        </Button>
        {progress !== null ? (
          <Button icon={Square} onClick={() => cancelRef.current?.()}>
            Stop early
          </Button>
        ) : (
          <Button variant="primary" icon={Download} disabled={!info || !mime || clipLength <= 0} onClick={() => void exportVideo().catch(() => (setProgress(null), toast("This video couldn't be re-encoded in this browser", "error")))}>
            Export
          </Button>
        )}
      </ToolActions>
      <div className="flex h-full min-h-0 flex-col items-center justify-center gap-3 bg-[#111] p-4">
        <div className="relative max-h-full">
          {url && (
            <video
              ref={videoRef}
              src={url}
              controls
              playsInline
              className="max-h-[70vh] max-w-full"
              onLoadedMetadata={(event) => {
                const video = event.currentTarget;
                void ensureDuration(video).then((duration) => {
                  setInfo({ w: video.videoWidth, h: video.videoHeight, duration });
                  setRange([0, duration]);
                });
              }}
              onError={() => setError("This browser can't decode this video's codec.")}
            />
          )}
          {info && ratio && (
            <div
              className="pointer-events-none absolute border-2 border-dashed border-[var(--yellow)] shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]"
              style={{ left: `${(crop.x / info.w) * 100}%`, top: `${(crop.y / info.h) * 100}%`, width: `${(crop.w / info.w) * 100}%`, height: `${(crop.h / info.h) * 100}%` }}
              aria-hidden
            />
          )}
        </div>
        {error && <ErrorNotice error={{ title: "Couldn't play this video.", reason: error }} />}
        {progress !== null && (
          <Progress
            value={Math.round(100 * progress)}
            max={100}
            aria-label="Export progress"
            className="max-w-xl"
          >
            <ProgressTrack className="h-3 bg-white/20">
              <ProgressIndicator className="bg-[var(--yellow)]" />
            </ProgressTrack>
          </Progress>
        )}
        {saved && (
          <p className="rounded-md border border-success/30 bg-success-muted px-3 py-1.5 text-sm font-semibold text-success">
            Saved {formatBytes(saved.size)} ({file.size ? `${Math.round((saved.size / file.size) * 100)}% of the original` : ""})
          </p>
        )}
      </div>
    </ToolLayout>
  );
}
