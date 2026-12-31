"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ClipboardPaste, Download, Film, ImagePlay, Link2, RotateCcw } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { Badge, ErrorNotice } from "@/components/tool/kit/display";
import { useObjectUrl } from "@/components/tool/kit/hooks";
import { Field, Input } from "@/components/tool/kit/inputs";
import { ProgressCard, type Progress } from "@/components/tool/kit/progress";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Slider } from "@/components/tool/kit/slider";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { downloadBlob } from "@/lib/design/helpers";
import { ensureDuration, formatClock, loadVideo } from "@/lib/media/audio";
import { gifWorker } from "@/lib/media/gif-worker";
import { parseXPostUrl, pickGifPreset, resolveXPostMedia, XMediaError, type XMediaItem, type XPostMedia } from "@/lib/media/x-media";
import { formatBytes } from "@/lib/text/helpers";
import { isAbortError } from "@/lib/workers/client";

type Notice = { title: string; reason: string; action: string };
type VideoInfo = { w: number; h: number; duration: number };

function seekWithTimeout(video: HTMLVideoElement, time: number, timeoutMs = 4000): Promise<void> {
  return new Promise((resolve, reject) => {
    const target = Math.max(0, Math.min(Math.max(0, video.duration - 0.005), time));
    if (Math.abs(video.currentTime - target) < 5e-4 && video.readyState >= 2) {
      resolve();
      return;
    }
    const timer = setTimeout(() => {
      video.removeEventListener("seeked", done);
      reject(new Error("Video frame seek timed out. Try a smaller width or shorter clip."));
    }, timeoutMs);
    const done = () => {
      clearTimeout(timer);
      video.removeEventListener("seeked", done);
      resolve();
    };
    video.addEventListener("seeked", done);
    video.currentTime = target;
  });
}

async function saveMediaBlob(blob: Blob, filename: string): Promise<"shared" | "saved" | "cancelled"> {
  if (typeof navigator !== "undefined" && /iPhone|iPad/i.test(navigator.userAgent)) {
    const file = new File([blob], filename, { type: blob.type });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        return "shared";
      } catch (err) {
        if ((err as { name?: string } | null)?.name === "AbortError") return "cancelled";
      }
    }
  }
  downloadBlob(blob, filename);
  return "saved";
}

function toNotice(error: unknown, fallback: Notice): Notice {
  if (error instanceof XMediaError) {
    return { title: error.title, reason: error.message, action: error.action };
  }
  if (error instanceof Error && error.message) {
    return { ...fallback, reason: error.message };
  }
  return fallback;
}

export default function XGifSaver() {
  const [link, setLink] = useState("");
  const [post, setPost] = useState<XPostMedia | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [loadingPost, setLoadingPost] = useState(false);
  const [loadingVideo, setLoadingVideo] = useState(false);
  const [mp4Blob, setMp4Blob] = useState<Blob | null>(null);
  const [info, setInfo] = useState<VideoInfo | null>(null);
  const [start, setStart] = useState(0);
  const [length, setLength] = useState(4);
  const [fps, setFps] = useState(12);
  const [width, setWidth] = useState(480);
  const [loop, setLoop] = useState(true);
  const [colors, setColors] = useState("256");
  const [gifBlob, setGifBlob] = useState<Blob | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState<Notice | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const lookupAbort = useRef<AbortController | null>(null);
  const mediaAbort = useRef<AbortController | null>(null);
  const encodeAbort = useRef<AbortController | null>(null);
  const cancelledEncode = useRef(false);

  const mp4Url = useObjectUrl(mp4Blob);
  const gifUrl = useObjectUrl(gifBlob);
  const selectedItem: XMediaItem | null = post?.videos[selectedIndex] ?? null;

  useEffect(() => {
    return () => {
      lookupAbort.current?.abort();
      mediaAbort.current?.abort();
      encodeAbort.current?.abort();
    };
  }, []);

  const cancelEncode = useCallback(() => {
    cancelledEncode.current = true;
    encodeAbort.current?.abort();
    setProgress(null);
  }, []);

  const downloadVideoBlob = useCallback(async (item: XMediaItem) => {
    mediaAbort.current?.abort();
    const controller = new AbortController();
    mediaAbort.current = controller;
    setLoadingVideo(true);
    setMp4Blob(null);
    setInfo(null);
    setGifBlob(null);
    setError(null);
    try {
      // video.twimg.com returns 403 when a third-party Referer header is sent.
      const response = await fetch(item.url, { signal: controller.signal, referrerPolicy: "no-referrer" });
      if (!response.ok) {
        setError({
          title: "Could not download the X video.",
          reason: `video.twimg.com returned HTTP ${response.status}.`,
          action: "Try again in a moment, or check if the post still plays on X.",
        });
        return;
      }
      const blob = await response.blob();
      if (controller.signal.aborted) return;
      setMp4Blob(blob.type ? blob : new Blob([blob], { type: "video/mp4" }));
    } catch (err) {
      if (isAbortError(err) || controller.signal.aborted) return;
      setError({
        title: "Could not download the X video.",
        reason: "The request to video.twimg.com failed or was blocked by CORS/network rules.",
        action: "Try again in a moment, or check if the post still plays on X.",
      });
    } finally {
      if (mediaAbort.current === controller) setLoadingVideo(false);
    }
  }, []);

  const fetchPost = useCallback(
    async (rawInput?: string) => {
      const target = (rawInput ?? link).trim();
      if (!target) {
        setError({
          title: "Paste an X post link first.",
          reason: "The link field is empty.",
          action: "Copy a public x.com or twitter.com post URL and paste it above.",
        });
        return;
      }

      cancelEncode();
      lookupAbort.current?.abort();
      mediaAbort.current?.abort();
      const controller = new AbortController();
      lookupAbort.current = controller;

      setLoadingPost(true);
      setLoadingVideo(false);
      setPost(null);
      setSelectedIndex(0);
      setMp4Blob(null);
      setInfo(null);
      setGifBlob(null);
      setError(null);

      try {
        const result = await resolveXPostMedia(target, { signal: controller.signal });
        if (controller.signal.aborted) return;
        setPost(result);
        setSelectedIndex(0);
        void downloadVideoBlob(result.videos[0]);
      } catch (err) {
        if (isAbortError(err) || controller.signal.aborted) return;
        setError(
          toNotice(err, {
            title: "Could not load that post.",
            reason: "The X lookup failed.",
            action: "Check the link and try again.",
          }),
        );
      } finally {
        if (lookupAbort.current === controller) setLoadingPost(false);
      }
    },
    [cancelEncode, downloadVideoBlob, link],
  );

  const selectMedia = useCallback(
    (index: number) => {
      if (!post || index === selectedIndex || !post.videos[index]) return;
      cancelEncode();
      setSelectedIndex(index);
      void downloadVideoBlob(post.videos[index]);
    },
    [cancelEncode, downloadVideoBlob, post, selectedIndex],
  );

  const reset = useCallback(() => {
    cancelEncode();
    lookupAbort.current?.abort();
    mediaAbort.current?.abort();
    setLink("");
    setPost(null);
    setSelectedIndex(0);
    setLoadingPost(false);
    setLoadingVideo(false);
    setMp4Blob(null);
    setInfo(null);
    setGifBlob(null);
    setError(null);
  }, [cancelEncode]);

  const handlePasteButton = useCallback(async () => {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (!text) {
        setError({
          title: "Clipboard is empty.",
          reason: "Nothing was found in your clipboard.",
          action: "Copy an X post link first, then click Paste.",
        });
        return;
      }
      setLink(text);
      setError(null);
      if (parseXPostUrl(text)) {
        void fetchPost(text);
      }
    } catch {
      setError({
        title: "Clipboard access blocked.",
        reason: "Your browser prevented reading the clipboard automatically.",
        action: "Focus the input box and press Ctrl+V / Cmd+V (or long-press and Paste).",
      });
    }
  }, [fetchPost]);

  const makeGif = useCallback(async () => {
    if (!mp4Url || !info) return;
    cancelledEncode.current = false;
    encodeAbort.current?.abort();
    const controller = new AbortController();
    encodeAbort.current = controller;

    setGifBlob(null);
    setError(null);

    const safeLength = Math.max(0.5, Math.min(info.duration - start, length));
    const frameCount = Math.max(1, Math.round(fps * safeLength));
    const targetWidth = Math.max(2, Math.round(width / 2) * 2);
    const targetHeight = Math.max(2, Math.round(((targetWidth / info.w) * info.h) / 2) * 2);

    let video: HTMLVideoElement | null = null;
    try {
      setProgress({ done: 0, total: frameCount + 1, label: "Loading video frames…" });
      video = await loadVideo(mp4Url);
      const canvas = document.createElement("canvas");
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("Canvas 2D context is unavailable in this browser.");

      const buffers: ArrayBuffer[] = [];
      for (let index = 0; index < frameCount; index++) {
        if (cancelledEncode.current || controller.signal.aborted) return;
        setProgress({ done: index, total: frameCount + 1, label: `Capturing frame ${index + 1} of ${frameCount}` });
        await seekWithTimeout(video, start + index / fps);
        ctx.drawImage(video, 0, 0, targetWidth, targetHeight);
        buffers.push(ctx.getImageData(0, 0, targetWidth, targetHeight).data.buffer);
      }

      if (cancelledEncode.current || controller.signal.aborted) return;
      setProgress({ done: frameCount, total: frameCount + 1, label: "Encoding GIF in background…" });

      const bytes = await gifWorker.call<Uint8Array>(
        "encode",
        {
          frames: buffers,
          width: targetWidth,
          height: targetHeight,
          delayMs: Math.round(1000 / fps),
          loop,
          colors: Number(colors),
        },
        {
          signal: controller.signal,
          hardCancel: true,
          timeoutMs: 120000,
          transfer: buffers,
          onProgress: (p) => {
            if (!cancelledEncode.current) {
              setProgress({ done: frameCount + Math.min(0.99, p.done / Math.max(1, p.total)), total: frameCount + 1, label: p.label });
            }
          },
        },
      );

      if (cancelledEncode.current || controller.signal.aborted) return;
      setGifBlob(new Blob([bytes as BlobPart], { type: "image/gif" }));
    } catch (err) {
      if (isAbortError(err) || cancelledEncode.current || controller.signal.aborted) return;
      setError(
        toNotice(err, {
          title: "GIF encoding failed.",
          reason: "Could not convert this clip into a GIF.",
          action: "Try a shorter clip, lower frame rate, or smaller width.",
        }),
      );
    } finally {
      if (encodeAbort.current === controller) {
        setProgress(null);
      }
      if (video) {
        video.removeAttribute("src");
        video.load();
      }
    }
  }, [colors, fps, info, length, loop, mp4Url, start, width]);

  const effectiveLength = info ? Math.max(0.5, Math.min(length, info.duration - start)) : length;
  const frameCount = Math.max(1, Math.round(fps * effectiveLength));
  const outWidth = Math.max(2, Math.round(width / 2) * 2);
  const outHeight = info ? Math.max(2, Math.round(((outWidth / info.w) * info.h) / 2) * 2) : 0;
  const estimate = frameCount * outWidth * outHeight * 0.35;
  const baseFilename = `x-${post?.id || "post"}${post && post.videos.length > 1 ? `-${selectedIndex + 1}` : ""}`;

  const qualityPreset = width <= 480 ? "480" : width <= 720 ? "720" : "960";

  useToolStatus(
    progress
      ? { text: progress.label ?? "Encoding GIF…", tone: "busy" }
      : loadingPost
        ? { text: "Looking up X post…", tone: "busy" }
        : loadingVideo
          ? { text: "Downloading video…", tone: "busy" }
          : gifBlob
            ? `GIF ${formatBytes(gifBlob.size)} · ${frameCount} frames`
            : info
              ? `${outWidth} × ${outHeight} · ${frameCount} frames`
              : "Paste an X post link",
  );

  return (
    <ToolPage wide>
      <ToolActions>
        {post && (
          <Button size="sm" variant="ghost" icon={RotateCcw} onClick={reset}>
            New link
          </Button>
        )}
        <Button
          size="sm"
          variant="secondary"
          icon={Film}
          disabled={!mp4Blob}
          onClick={() => mp4Blob && void saveMediaBlob(mp4Blob, `${baseFilename}.mp4`)}
        >
          Save MP4
        </Button>
        <Button
          variant="primary"
          icon={Download}
          disabled={!gifBlob}
          onClick={() => gifBlob && void saveMediaBlob(gifBlob, `${baseFilename}.gif`)}
        >
          Download GIF
        </Button>
      </ToolActions>

      <section className="card space-y-3 p-5">
        <form
          className="flex flex-col gap-2 sm:flex-row sm:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            void fetchPost();
          }}
        >
          <Field label="X / Twitter post link or ID" className="flex-1">
            {(id) => (
              <Input
                id={id}
                value={link}
                onChange={(event) => setLink(event.target.value)}
                onPaste={(event) => {
                  const pasted = event.clipboardData.getData("text").trim();
                  if (parseXPostUrl(pasted)) {
                    event.preventDefault();
                    setLink(pasted);
                    void fetchPost(pasted);
                  }
                }}
                placeholder="https://x.com/user/status/..."
                autoComplete="off"
                className="font-mono"
              />
            )}
          </Field>
          <div className="flex gap-2">
            <Button type="button" variant="secondary" icon={ClipboardPaste} onClick={() => void handlePasteButton()}>
              Paste
            </Button>
            <Button type="submit" variant="primary" icon={Link2} disabled={loadingPost}>
              {loadingPost ? "Loading…" : "Load"}
            </Button>
          </div>
        </form>
        <p className="text-xs leading-relaxed text-secondary">
          Links are sent directly to <span className="font-mono">api.fxtwitter.com</span> (with{" "}
          <span className="font-mono">api.vxtwitter.com</span> fallback). Video loads from{" "}
          <span className="font-mono">video.twimg.com</span> and converts to GIF in this browser.
          Public posts only; <span className="font-mono">t.co</span> short links are not supported.
        </p>
      </section>

      {error && <ErrorNotice error={error} />}

      {post && post.videos.length > 1 && (
        <section className="card flex flex-wrap items-center gap-2 p-3">
          <span className="px-1 text-xs font-medium text-secondary">
            {post.videos.length} items found:
          </span>
          {post.videos.map((item, idx) => (
            <button
              key={`${item.id}-${idx}`}
              type="button"
              onClick={() => selectMedia(idx)}
              className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                idx === selectedIndex
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border bg-surface text-secondary hover:text-ink"
              }`}
            >
              {item.thumb && <img src={item.thumb} alt="" referrerPolicy="no-referrer" className="h-7 w-7 rounded object-cover" />}
              <span>
                {item.type === "gif" ? "GIF" : "Video"} {idx + 1}
              </span>
            </button>
          ))}
        </section>
      )}

      {(post || loadingVideo) && (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="card overflow-hidden p-0">
              {mp4Url ? (
                <video
                  ref={videoRef}
                  src={mp4Url}
                  poster={selectedItem?.thumb ?? undefined}
                  controls
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="aspect-video w-full bg-black"
                  onLoadedMetadata={(event) => {
                    const video = event.currentTarget;
                    void ensureDuration(video).then((duration) => {
                      if (!video.videoWidth || !Number.isFinite(duration) || duration <= 0) {
                        setError({
                          title: "Video could not be read.",
                          reason: "Metadata was missing or duration was zero.",
                          action: "Try saving the MP4 directly or test a different post.",
                        });
                        return;
                      }
                      const preset = pickGifPreset(duration, video.videoWidth, video.videoHeight, Math.min(720, video.videoWidth));
                      setInfo({ w: video.videoWidth, h: video.videoHeight, duration });
                      setStart(0);
                      setLength(preset.length);
                      setFps(preset.fps);
                      setWidth(preset.width);
                    });
                  }}
                  onError={() =>
                    setError({
                      title: "This browser can't decode this video.",
                      reason: "The MP4 loaded, but the video element failed to play it.",
                      action: "Click Save MP4 to download the original file instead.",
                    })
                  }
                />
              ) : (
                <div className="flex aspect-video items-center justify-center bg-surface text-sm text-secondary">
                  {loadingVideo ? "Downloading video from video.twimg.com…" : "Waiting for video…"}
                </div>
              )}
              {post && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-3 py-2 text-xs text-secondary">
                  <div className="flex items-center gap-2">
                    {post.author && <span className="font-medium text-ink">@{post.author}</span>}
                    <Badge tone="default">{selectedItem?.type === "gif" ? "X GIF" : "X Video"}</Badge>
                    <Badge tone="default">{post.source}</Badge>
                  </div>
                  {mp4Blob && <span className="font-mono">{formatBytes(mp4Blob.size)} MP4</span>}
                </div>
              )}
            </div>

            <div className="card checker flex min-h-[240px] flex-col items-center justify-center overflow-hidden p-0">
              {gifUrl ? (
                <div className="flex h-full w-full flex-col items-center justify-center">
                  <img src={gifUrl} alt="Converted GIF preview" className="max-h-[360px] max-w-full" />
                </div>
              ) : (
                <p className="bg-surface px-3 py-1.5 text-sm text-secondary">
                  {progress ? "Converting to GIF…" : "Your converted GIF preview appears here"}
                </p>
              )}
            </div>
          </div>

          {info && (
            <section className="card grid gap-5 p-5 md:grid-cols-2">
              <Field label="Quick width">
                <SegmentedControl
                  label="Quick width"
                  value={qualityPreset}
                  onChange={(value) => {
                    const max = Math.min(Number(value), info.w);
                    const even = Math.max(120, Math.round(max / 2) * 2);
                    setWidth(even);
                    if (even <= 480) setFps((current) => Math.min(current, 12));
                  }}
                  options={[
                    { value: "480", label: "480px (small)" },
                    { value: "720", label: "720px" },
                    { value: "960", label: "960px (HD)" },
                  ]}
                />
              </Field>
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
              <div className="flex items-end gap-2">
                <Field label="Start (seconds)" className="flex-1">
                  {(id) => (
                    <Input
                      id={id}
                      inputMode="decimal"
                      value={String(start)}
                      onChange={(event) => {
                        const raw = Number(event.target.value);
                        setStart(Number.isFinite(raw) ? Math.max(0, Math.min(Math.max(0, info.duration - 0.1), raw)) : 0);
                      }}
                      className="font-mono"
                    />
                  )}
                </Field>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => videoRef.current && setStart(Number(videoRef.current.currentTime.toFixed(2)))}
                >
                  Use current time
                </Button>
              </div>
              <Slider
                label="Length"
                min={0.5}
                max={Math.min(20, Math.max(0.5, info.duration - start))}
                step={0.1}
                value={effectiveLength}
                onChange={setLength}
                format={(value) => `${value.toFixed(1)}s`}
              />
              <Slider
                label="Frame rate"
                min={4}
                max={25}
                value={fps}
                onChange={setFps}
                format={(value) => `${value} fps`}
              />
              <Slider
                label="Width"
                min={120}
                max={Math.max(120, Math.min(960, info.w))}
                step={2}
                value={Math.min(width, Math.max(120, Math.min(960, info.w)))}
                onChange={setWidth}
                format={(value) => `${value}px`}
              />
              <Checkbox label="Loop forever" checked={loop} onChange={setLoop} />
              <div className="flex flex-wrap items-center gap-3 md:col-span-2">
                <Button variant="primary" icon={ImagePlay} onClick={() => void makeGif()} disabled={!!progress}>
                  Make GIF
                </Button>
                <span className="text-xs text-secondary">
                  {formatClock(start)} → {formatClock(start + effectiveLength)} · {outWidth} × {outHeight} ·{" "}
                  {frameCount} frames · roughly {formatBytes(estimate)}
                </span>
              </div>
            </section>
          )}

          {progress && <ProgressCard title="Creating GIF" progress={progress} onCancel={cancelEncode} className="max-w-none" />}
        </>
      )}
    </ToolPage>
  );
}
