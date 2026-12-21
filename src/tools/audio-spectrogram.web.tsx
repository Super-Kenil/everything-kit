"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AudioLines, Download, X } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { FileDropZone } from "@/components/tool/kit/files";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Slider } from "@/components/tool/kit/slider";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { channelsOf, decodeAudio, formatTime } from "@/lib/media/audio";
import { downloadBlob } from "@/lib/design/helpers";
import { useIncomingFiles } from "@/lib/use-files";

function fft(re: Float32Array, im: Float32Array) {
  const size = re.length;
  if (size & (size - 1)) throw new Error("FFT size must be a power of two");
  for (let i = 1, j = 0; i < size; i++) {
    let bit = size >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= size; len <<= 1) {
    const angle = (-2 * Math.PI) / len;
    const wRe = Math.cos(angle);
    const wIm = Math.sin(angle);
    for (let start = 0; start < size; start += len) {
      let curRe = 1;
      let curIm = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = start + k;
        const b = a + len / 2;
        const tRe = re[b] * curRe - im[b] * curIm;
        const tIm = re[b] * curIm + im[b] * curRe;
        re[b] = re[a] - tRe;
        im[b] = im[a] - tIm;
        re[a] += tRe;
        im[a] += tIm;
        const nextRe = curRe * wRe - curIm * wIm;
        curIm = curRe * wIm + curIm * wRe;
        curRe = nextRe;
      }
    }
  }
}

const COLORS = [
  [10, 10, 18],
  [60, 20, 110],
  [180, 40, 120],
  [255, 107, 94],
  [255, 216, 77],
  [255, 255, 230],
];

function colorAt(value: number) {
  const position = Math.max(0, Math.min(1, value)) * (COLORS.length - 1);
  const index = Math.min(COLORS.length - 2, Math.floor(position));
  const fraction = position - index;
  return [0, 1, 2].map((channel) => COLORS[index][channel] + (COLORS[index + 1][channel] - COLORS[index][channel]) * fraction);
}

export default function AudioSpectrogram() {
  const [file, setFile] = useState<File | null>(null);
  const [buffer, setBuffer] = useState<AudioBuffer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fftSize, setFftSize] = useState("2048");
  const [scale, setScale] = useState<"log" | "linear">("log");
  const [floor, setFloor] = useState(-90);
  const canvasRef = useRef<HTMLCanvasElement>(null);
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
    setBuffer(null);
    setError(null);
    decodeAudio(file).then(
      (decoded) => active && setBuffer(decoded),
      () => active && setError("This file couldn’t be decoded. The browser may not support its codec."),
    );
    return () => {
      active = false;
    };
  }, [file]);

  const mono = useMemo(() => {
    if (!buffer) return null;
    const channels = channelsOf(buffer);
    if (channels.length === 1) return channels[0];
    const mixed = new Float32Array(buffer.length);
    for (const channel of channels) for (let index = 0; index < mixed.length; index++) mixed[index] += channel[index] / channels.length;
    return mixed;
  }, [buffer]);

  const dominant = useMemo(() => {
    if (!mono || !buffer) return 0;
    const size = Math.min(16384, 2 ** Math.floor(Math.log2(Math.max(2, Math.min(mono.length, 10 * buffer.sampleRate)))));
    const re = Float32Array.from(mono.subarray(0, size));
    const im = new Float32Array(size);
    fft(re, im);
    let best = 1;
    for (let index = 1; index < size / 2; index++) if (Math.hypot(re[index], im[index]) > Math.hypot(re[best], im[best])) best = index;
    return (best * buffer.sampleRate) / size;
  }, [mono, buffer]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!mono || !buffer || !canvas) return;
    canvas.width = 1200;
    canvas.height = 420;
    const size = Number(fftSize);
    const half = size / 2;
    const windowFn = Float32Array.from({ length: size }, (_, index) => 0.5 - 0.5 * Math.cos((2 * Math.PI * index) / (size - 1)));
    const step = Math.max(1, Math.floor((mono.length - size) / 1199));
    const re = new Float32Array(size);
    const im = new Float32Array(size);
    const columns: Float32Array[] = [];
    for (let column = 0; column < 1200; column++) {
      const offset = column * step;
      for (let index = 0; index < size; index++) {
        re[index] = (mono[offset + index] ?? 0) * windowFn[index];
        im[index] = 0;
      }
      fft(re, im);
      const magnitudes = new Float32Array(half);
      for (let index = 0; index < half; index++) magnitudes[index] = 20 * Math.log10((2 * Math.hypot(re[index], im[index])) / (size / 2) + 1e-12);
      columns.push(magnitudes);
    }
    const image = canvas.getContext("2d")!.createImageData(1200, 420);
    const nyquist = buffer.sampleRate / 2;
    for (let row = 0; row < 420; row++) {
      const fraction = 1 - row / 419;
      const bin = Math.min(half - 1, Math.round((((scale === "log" ? 20 * (nyquist / 20) ** fraction : fraction * nyquist) / nyquist) * half)));
      for (let column = 0; column < 1200; column++) {
        const [r, g, b] = colorAt(-((columns[column][bin] - floor) / floor));
        const offset = (1200 * row + column) * 4;
        image.data[offset] = r;
        image.data[offset + 1] = g;
        image.data[offset + 2] = b;
        image.data[offset + 3] = 255;
      }
    }
    canvas.getContext("2d")!.putImageData(image, 0, 0);
  }, [mono, buffer, fftSize, scale, floor]);

  const labels = buffer
    ? scale === "log"
      ? [50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000].filter((value) => value < buffer.sampleRate / 2)
      : [0.25, 0.5, 0.75].map((value) => Math.round((value * buffer.sampleRate) / 2))
    : [];

  useToolStatus(
    error
      ? { text: error, tone: "error" }
      : buffer
        ? `${formatTime(buffer.duration, true)} · ${(buffer.sampleRate / 1000).toFixed(1)} kHz · strongest frequency ≈ ${Math.round(dominant)} Hz`
        : file
          ? { text: "Decoding…", tone: "busy" }
          : "Drop an audio file",
  );

  if (!file) {
    return (
      <ToolPage>
        <FileDropZone onFiles={(files) => setFile(files[0])} accept="audio/*,video/*,.mp3,.wav,.flac,.ogg,.m4a,.opus" title="Drop an audio file" hint="See its frequencies over time. Analysed in this browser." icon={AudioLines} />
      </ToolPage>
    );
  }

  return (
    <ToolPage wide>
      <ToolActions>
        <Button variant="ghost" icon={X} onClick={() => setFile(null)}>
          Close
        </Button>
        <Button variant="primary" icon={Download} disabled={!buffer} onClick={() => canvasRef.current?.toBlob((blob) => blob && downloadBlob(blob, `${file.name.replace(/\.[^.]+$/, "")}-spectrogram.png`), "image/png")}>
          PNG
        </Button>
      </ToolActions>
      {error && <p className="card p-4 font-bold text-danger">{error}</p>}
      <section className="card flex flex-col gap-2 p-3">
        <div className="relative">
          <canvas ref={canvasRef} aria-label={`Spectrogram of ${file.name}`} className="block h-[420px] w-full border border-border bg-[#0a0a12]" />
          {labels.map((value) => (
            <span
              className="pointer-events-none absolute left-1 -translate-y-1/2 rounded-[2px] bg-black/60 px-1 font-mono text-[10px] text-white"
              style={{ top: `${100 * (buffer ? (scale === "log" ? 1 - Math.log(value / 20) / Math.log(buffer.sampleRate / 2 / 20) : 1 - value / (buffer.sampleRate / 2)) : 0)}%` }}
              key={value}
            >
              {value >= 1000 ? `${value / 1000}k` : value} Hz
            </span>
          ))}
        </div>
        {buffer && (
          <div className="flex justify-between font-mono text-[11px]">
            <span>0:00</span>
            <span>{formatTime(buffer.duration / 2)}</span>
            <span>{formatTime(buffer.duration)}</span>
          </div>
        )}
      </section>
      <section className="card grid gap-4 p-4 md:grid-cols-3">
        <SegmentedControl
          label="Frequency scale"
          value={scale}
          onChange={setScale}
          options={[
            { value: "log", label: "Logarithmic" },
            { value: "linear", label: "Linear" },
          ]}
        />
        <SegmentedControl
          label="Resolution"
          value={fftSize}
          onChange={setFftSize}
          options={[
            { value: "1024", label: "Fast" },
            { value: "2048", label: "Balanced" },
            { value: "4096", label: "Fine" },
          ]}
        />
        <Slider label="Noise floor" min={-140} max={-30} value={floor} onChange={setFloor} format={(value) => `${value} dB`} />
      </section>
    </ToolPage>
  );
}
