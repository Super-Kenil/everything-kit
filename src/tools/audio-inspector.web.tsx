"use client";

import { useEffect, useRef, useState } from "react";
import { Download, FileAudio, X } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ColorInput } from "@/components/tool/kit/color-input";
import { ErrorNotice } from "@/components/tool/kit/display";
import { FileDropZone } from "@/components/tool/kit/files";
import { useObjectUrl } from "@/components/tool/kit/hooks";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { Waveform } from "@/components/media/Waveform";
import { channelsOf, computePeaks, decodeAudio, formatTime, levels, parseId3, type Id3Tags } from "@/lib/media/audio";
import { detectFile } from "@/lib/files/detect";
import { formatBytes } from "@/lib/text/helpers";
import { downloadBlob, presetString, type ToolPreset } from "@/lib/design/helpers";
import { useIncomingFiles } from "@/lib/use-files";

type Info = { buffer: AudioBuffer; format: string; tags: Id3Tags | null; peakDb: number; rmsDb: number };

export default function AudioInspector({ preset }: { preset?: ToolPreset }) {
  const focus = presetString(preset, "focus");
  const [file, setFile] = useState<File | null>(null);
  const [info, setInfo] = useState<Info | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [waveColor, setWaveColor] = useState("#111111");
  const [bgColor, setBgColor] = useState("#ffffff");
  const url = useObjectUrl(file);
  const artUrl = useObjectUrl(info?.tags?.picture ? new Blob([info.tags.picture.data as BlobPart], { type: info.tags.picture.mime }) : null);
  const received = useRef(false);

  useIncomingFiles((files) => {
    if (!received.current && files[0]) {
      received.current = true;
      setFile(files[0]);
    }
  });

  useEffect(() => {
    if (!file) return;
    let active = true;
    setInfo(null);
    setError(null);
    (async () => {
      const [buffer, format, head] = await Promise.all([decodeAudio(file), detectFile(file), file.slice(0, 1048576).arrayBuffer()]);
      if (!active) return;
      const stats = levels(channelsOf(buffer));
      setInfo({ buffer, format: format.format, tags: parseId3(new Uint8Array(head)), ...stats });
    })().catch(
      () => active && setError("This browser can’t decode this audio file. MP3, WAV, AAC/M4A, Ogg and FLAC usually work."),
    );
    return () => {
      active = false;
    };
  }, [file]);

  useToolStatus(
    info
      ? `${formatTime(info.buffer.duration)} · ${info.buffer.sampleRate.toLocaleString()} Hz · ${info.buffer.numberOfChannels === 1 ? "mono" : info.buffer.numberOfChannels === 2 ? "stereo" : `${info.buffer.numberOfChannels} channels`}`
      : file
        ? { text: "Decoding…", tone: "busy" }
        : "Drop an audio file",
  );

  if (!file) {
    return (
      <ToolPage>
        <FileDropZone
          onFiles={(files) => setFile(files[0])}
          accept="audio/*,.mp3,.wav,.flac,.ogg,.m4a,.aac,.opus"
          title="Drop an audio file"
          hint="See format, duration, sample rate, loudness, tags and the waveform. Decoded by this browser."
          icon={FileAudio}
        />
      </ToolPage>
    );
  }

  const bitrate = info ? (8 * file.size) / info.buffer.duration / 1000 : 0;
  const tags = info?.tags;

  return (
    <ToolPage wide>
      <ToolActions>
        <Button size="sm" variant="ghost" icon={X} onClick={() => setFile(null)}>
          Close
        </Button>
        <Button
          variant={focus === "waveform" ? "primary" : "secondary"}
          icon={Download}
          disabled={!info}
          onClick={() => {
            if (!info) return;
            const canvas = document.createElement("canvas");
            canvas.width = 2000;
            canvas.height = 400;
            const ctx = canvas.getContext("2d")!;
            ctx.fillStyle = bgColor;
            ctx.fillRect(0, 0, 2000, 400);
            const { min, max } = computePeaks(channelsOf(info.buffer), 500);
            ctx.fillStyle = waveColor;
            for (let index = 0; index < min.length; index++) {
              const top = 200 - 192 * max[index];
              const bottom = 200 - 192 * min[index];
              ctx.fillRect(4 * index, top, 3, Math.max(2, bottom - top));
            }
            canvas.toBlob((blob) => blob && downloadBlob(blob, `${file.name.replace(/\.[^.]+$/, "")}-waveform.png`), "image/png");
          }}
        >
          Waveform PNG
        </Button>
      </ToolActions>
      {error && <ErrorNotice error={{ title: "Couldn’t open this audio.", reason: error, action: "Try a different file or format." }} />}
      <div className="card flex flex-col gap-3 p-4">
        <div className="flex items-center gap-3">
          {artUrl && <img src={artUrl} alt="Album art" className="size-14 border border-border object-cover" />}
          <div className="min-w-0 flex-1">
            <p className="truncate text-[18px] font-black">{tags?.title || file.name}</p>
            <p className="truncate text-sm text-secondary">{[tags?.artist, tags?.album, tags?.year].filter(Boolean).join(" · ") || formatBytes(file.size)}</p>
          </div>
        </div>
        {info ? <Waveform channels={channelsOf(info.buffer)} duration={info.buffer.duration} height={focus === "waveform" ? 240 : 160} /> : <div className="h-40 animate-pulse bg-[var(--surface-2)]" />}
        {url && <audio controls src={url} className="w-full" />}
      </div>
      {info && (
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {(
            [
              ["Duration", formatTime(info.buffer.duration, true)],
              ["Format", info.format],
              ["Sample rate", `${(info.buffer.sampleRate / 1000).toFixed(1)} kHz`],
              ["Channels", info.buffer.numberOfChannels === 1 ? "Mono" : info.buffer.numberOfChannels === 2 ? "Stereo" : String(info.buffer.numberOfChannels)],
              ["Avg. bitrate", `${Math.round(bitrate)} kbps`],
              ["Size", formatBytes(file.size)],
              ["Peak", `${info.peakDb.toFixed(1)} dBFS`],
              ["RMS loudness", `${info.rmsDb.toFixed(1)} dBFS`],
            ] as [string, string][]
          ).map(([label, value]) => (
            <div className="card p-4" key={label}>
              <span className="label">{label}</span>
              <p className="mt-1 font-mono text-[18px] font-bold">{value}</p>
            </div>
          ))}
        </div>
      )}
      {info && info.peakDb > -0.1 && <p className="text-sm font-semibold text-danger">Peaks reach 0 dBFS, this audio is probably clipping.</p>}
      {tags && (
        <section className="card p-4">
          <h2 className="label mb-2">Tags ({tags.version})</h2>
          <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[140px_1fr]">
            {(
              [
                ["Title", tags.title],
                ["Artist", tags.artist],
                ["Album", tags.album],
                ["Year", tags.year],
                ["Genre", tags.genre],
                ["Track", tags.track],
                ["Comment", tags.comment],
                ...tags.other,
              ] as [string, string | undefined][]
            )
              .filter(([, value]) => value)
              .map(([label, value]) => (
                <div className="contents" key={label}>
                  <dt className="text-secondary">{label}</dt>
                  <dd className="break-all">{value}</dd>
                </div>
              ))}
          </dl>
        </section>
      )}
      {focus === "waveform" && info && (
        <div className="flex flex-wrap gap-4">
          <ColorInput label="Waveform color" value={waveColor} onChange={setWaveColor} />
          <ColorInput label="Background" value={bgColor} onChange={setBgColor} />
        </div>
      )}
    </ToolPage>
  );
}
