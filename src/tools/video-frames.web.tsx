"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Download, Film, LayoutGrid, X } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ErrorNotice } from "@/components/tool/kit/display";
import { FileDropZone } from "@/components/tool/kit/files";
import { useObjectUrl } from "@/components/tool/kit/hooks";
import { Field } from "@/components/tool/kit/inputs";
import { NumberInput } from "@/components/tool/kit/number-input";
import { ProgressCard, type Progress } from "@/components/tool/kit/progress";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { toast } from "@/components/tool/kit/toast";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { ensureDuration, formatClock, grabFrame, loadVideo, seek, toBlob } from "@/lib/media/audio";
import { buildZip, downloadBlob, presetString, type ToolPreset } from "@/lib/design/helpers";
import { formatBytes } from "@/lib/text/helpers";
import { useIncomingFiles } from "@/lib/use-files";

type VideoInfo = { w: number; h: number; duration: number };

export default function VideoFrames({ preset }: { preset?: ToolPreset }) {
  const focus = presetString(preset, "focus");
  const [file, setFile] = useState<File | null>(null);
  const [info, setInfo] = useState<VideoInfo | null>(null);
  const [mode, setMode] = useState<"single" | "interval" | "sheet">(focus === "sheet" ? "sheet" : "single");
  const [count, setCount] = useState(12);
  const [columns, setColumns] = useState(4);
  const [format, setFormat] = useState("image/jpeg");
  const [progress, setProgress] = useState<Progress | null>(null);
  const [previews, setPreviews] = useState<{ t: number; url: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const cancelled = useRef(false);
  const url = useObjectUrl(file);
  const received = useRef(false);

  useIncomingFiles((files) => {
    if (!received.current && files[0]) {
      received.current = true;
      setFile(files[0]);
    }
  });

  useEffect(() => () => previews.forEach((preview) => URL.revokeObjectURL(preview.url)), [previews]);

  useToolStatus(progress ? { text: progress.label ?? "Extracting…", tone: "busy" } : info ? `${info.w} × ${info.h} · ${formatClock(info.duration)}` : file ? "Loading video…" : "Drop a video");

  if (!file) {
    return (
      <ToolPage>
        <FileDropZone onFiles={(files) => setFile(files[0])} accept="video/*,.mp4,.webm,.mov,.mkv,.m4v" title="Drop a video" hint="Save stills at any moment, extract evenly spaced frames, or make a thumbnail sheet. Decoded by this browser." icon={Film} />
      </ToolPage>
    );
  }

  const ext = format === "image/png" ? "png" : "jpg";
  const stem = file.name.replace(/\.[^.]+$/, "");

  const saveCurrent = async () => {
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    const blob = await toBlob(grabFrame(video), format, 0.92);
    downloadBlob(blob, `${stem}-${video.currentTime.toFixed(2)}s.${ext}`);
    toast(`Saved frame at ${formatClock(video.currentTime)}`);
  };

  const extract = async () => {
    if (!url || !info) return;
    cancelled.current = false;
    const video = await loadVideo(url);
    const times = Array.from({ length: count }, (_, index) => (info.duration * (index + 0.5)) / count);
    const frames: { t: number; blob: Blob; canvas: HTMLCanvasElement }[] = [];
    try {
      for (let index = 0; index < times.length && !cancelled.current; index++) {
        setProgress({ done: index, total: times.length, label: `Frame ${index + 1} of ${times.length}` });
        await seek(video, times[index]);
        const canvas = grabFrame(video, mode === "sheet" ? Math.min(640, video.videoWidth) : video.videoWidth);
        frames.push({ t: times[index], blob: await toBlob(canvas, format, 0.9), canvas });
      }
      if (cancelled.current) return;
      if (mode === "sheet") {
        const fw = frames[0].canvas.width;
        const fh = frames[0].canvas.height;
        const rows = Math.ceil(frames.length / columns);
        const sheet = document.createElement("canvas");
        sheet.width = columns * fw + (columns + 1) * 8;
        sheet.height = rows * (fh + 22) + (rows + 1) * 8;
        const ctx = sheet.getContext("2d")!;
        ctx.fillStyle = "#111";
        ctx.fillRect(0, 0, sheet.width, sheet.height);
        ctx.font = "600 14px ui-monospace, monospace";
        ctx.fillStyle = "#f5f2ea";
        frames.forEach((frame, index) => {
          const x = 8 + (index % columns) * (fw + 8);
          const y = 8 + Math.floor(index / columns) * (fh + 22 + 8);
          ctx.drawImage(frame.canvas, x, y);
          ctx.fillText(formatClock(frame.t), x + 4, y + fh + 16);
        });
        const blob = await toBlob(sheet, format, 0.9);
        downloadBlob(blob, `${stem}-thumbnails.${ext}`);
        toast(`Saved a ${columns}-column thumbnail sheet (${formatBytes(blob.size)})`);
      } else {
        downloadBlob(await buildZip(frames.map((frame, index) => ({ name: `${stem}-${String(index + 1).padStart(3, "0")}-${frame.t.toFixed(2)}s.${ext}`, data: frame.blob }))), `${stem}-frames.zip`);
        toast(`Extracted ${frames.length} frames`);
      }
      setPreviews((current) => {
        current.forEach((preview) => URL.revokeObjectURL(preview.url));
        return frames.slice(0, 24).map((frame) => ({ t: frame.t, url: URL.createObjectURL(frame.blob) }));
      });
    } finally {
      setProgress(null);
      video.removeAttribute("src");
      video.load();
    }
  };

  return (
    <ToolPage wide>
      <ToolActions>
        <Button size="sm" variant="ghost" icon={X} onClick={() => (setFile(null), setInfo(null), setPreviews([]))}>
          Close
        </Button>
      </ToolActions>
      {error && <ErrorNotice error={{ title: "Couldn’t play this video.", reason: error, action: "MP4 (H.264) and WebM work in most browsers. HEVC/ProRes may not." }} />}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="card overflow-hidden p-0">
          {url && (
            <video
              ref={videoRef}
              src={url}
              controls
              playsInline
              className="aspect-video w-full bg-black"
              onLoadedMetadata={(event) => {
                const video = event.currentTarget;
                void ensureDuration(video).then((duration) => setInfo({ w: video.videoWidth, h: video.videoHeight, duration }));
              }}
              onError={() => setError("This browser can’t decode this video’s codec.")}
            />
          )}
        </div>
        <div className="flex flex-col gap-3">
          {info && (
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  ["Resolution", `${info.w} × ${info.h}`],
                  ["Duration", formatClock(info.duration)],
                  ["Aspect", (info.w / info.h).toFixed(3)],
                  ["Size", formatBytes(file.size)],
                  ["Avg. bitrate", `${Math.round((8 * file.size) / info.duration / 1000).toLocaleString()} kbps`],
                  ["Type", file.type || "unknown"],
                ] as [string, string][]
              ).map(([label, value]) => (
                <div className={focus === "info" ? "card card-accent p-3" : "card p-3"} key={label}>
                  <span className="label">{label}</span>
                  <p className="mt-0.5 truncate font-mono text-[15px] font-bold">{value}</p>
                </div>
              ))}
            </div>
          )}
          <section className="card flex flex-col gap-3 p-4">
            <SegmentedControl
              label="Mode"
              value={mode}
              onChange={setMode}
              options={[
                { value: "single", label: "Current frame" },
                { value: "interval", label: "Many frames" },
                { value: "sheet", label: "Thumbnail sheet" },
              ]}
            />
            <SegmentedControl
              label="Format"
              size="xs"
              value={format}
              onChange={setFormat}
              options={[
                { value: "image/jpeg", label: "JPEG" },
                { value: "image/png", label: "PNG" },
              ]}
            />
            {mode === "single" ? (
              <Button variant="primary" icon={Camera} onClick={() => void saveCurrent()} disabled={!info}>
                Save current frame
              </Button>
            ) : (
              <>
                <div className="flex gap-3">
                  <Field label="Frames">{(id) => <NumberInput id={id} value={count} min={2} max={300} onChange={setCount} />}</Field>
                  {mode === "sheet" && <Field label="Columns">{(id) => <NumberInput id={id} value={columns} min={1} max={10} onChange={setColumns} />}</Field>}
                </div>
                <p className="text-xs text-secondary">Evenly spaced every {info ? formatClock(info.duration / count) : "-"}.</p>
                <Button variant="primary" icon={mode === "sheet" ? LayoutGrid : Download} onClick={() => void extract()} disabled={!info || !!progress}>
                  {mode === "sheet" ? "Make thumbnail sheet" : `Extract ${count} frames`}
                </Button>
              </>
            )}
          </section>
        </div>
      </div>
      {progress && <ProgressCard title="Extracting frames" progress={progress} onCancel={() => (cancelled.current = true)} className="max-w-none" />}
      {previews.length > 0 && (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {previews.map((preview) => (
            <li className="card overflow-hidden p-0" key={preview.url}>
              <img src={preview.url} alt={`Frame at ${formatClock(preview.t)}`} className="aspect-video w-full object-cover" />
              <p className="px-2 py-1 font-mono text-2xs">{formatClock(preview.t)}</p>
            </li>
          ))}
        </ul>
      )}
    </ToolPage>
  );
}
