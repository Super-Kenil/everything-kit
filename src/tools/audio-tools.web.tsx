"use client";

import { useEffect, useRef, useState } from "react";
import { AudioLines, Download, Pause, Play, X } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ErrorNotice } from "@/components/tool/kit/display";
import { FileDropZone } from "@/components/tool/kit/files";
import { useDebounced } from "@/components/tool/kit/hooks";
import { Field } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Select } from "@/components/tool/kit/select";
import { Slider } from "@/components/tool/kit/slider";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { Waveform } from "@/components/media/Waveform";
import { applyAudioOp, decodeAudio, encodeWav, formatTime, pcmOf, toAudioBuffer, type AudioOp, type Pcm } from "@/lib/media/audio";
import { formatBytes } from "@/lib/text/helpers";
import { downloadBlob, presetString, type ToolPreset } from "@/lib/design/helpers";
import { useIncomingFiles } from "@/lib/use-files";

const EFFECTS = [
  { value: "speed", label: "Speed" },
  { value: "tempo", label: "Tempo (keep pitch)" },
  { value: "pitch", label: "Pitch" },
  { value: "reverse", label: "Reverse" },
  { value: "normalize", label: "Normalize" },
  { value: "silence", label: "Remove silence" },
  { value: "channels", label: "Channels" },
  { value: "convert", label: "Convert / resample" },
] as const;

const RATES = [8000, 16000, 22050, 32000, 44100, 48000, 96000];

type Effect = (typeof EFFECTS)[number]["value"];

export default function AudioTools({ preset }: { preset?: ToolPreset }) {
  const [effect, setEffect] = useState<Effect>(presetString(preset, "op", EFFECTS.map((item) => item.value)) ?? "speed");
  const [file, setFile] = useState<File | null>(null);
  const [buffer, setBuffer] = useState<AudioBuffer | null>(null);
  const [result, setResult] = useState<Pcm | null>(null);
  const [busy, setBusy] = useState(false);
  const [playing, setPlaying] = useState<null | "in" | "out">(null);
  const [error, setError] = useState<string | null>(null);
  const [speed, setSpeed] = useState(1.25);
  const [semitones, setSemitones] = useState(2);
  const [peakDb, setPeakDb] = useState(-1);
  const [thresholdDb, setThresholdDb] = useState(-45);
  const [minGap, setMinGap] = useState(0.6);
  const [edgesOnly, setEdgesOnly] = useState(presetString(preset, "edges") === "true");
  const [channelMode, setChannelMode] = useState<"mono" | "stereo" | "swap" | "left" | "right">("mono");
  const [rate, setRate] = useState(0);
  const [bits, setBits] = useState(16);
  const contextRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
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
    setResult(null);
    setError(null);
    decodeAudio(file).then(
      (decoded) => {
        if (!active) return;
        setBuffer(decoded);
        setRate(decoded.sampleRate);
      },
      () => active && setError("This browser can't decode this file's audio."),
    );
    return () => {
      active = false;
    };
  }, [file]);

  const op: AudioOp =
    effect === "speed" || effect === "tempo"
      ? { kind: effect, factor: speed }
      : effect === "pitch"
        ? { kind: "pitch", semitones }
        : effect === "normalize"
          ? { kind: "normalize", peakDb }
          : effect === "silence"
            ? { kind: "silence", thresholdDb, minGap, keep: 0.12, edgesOnly }
            : effect === "channels"
              ? { kind: "channels", to: channelMode }
              : effect === "convert"
                ? { kind: "resample", rate: rate || buffer?.sampleRate || 44100 }
                : { kind: effect };
  const key = useDebounced(JSON.stringify(op), 300);

  const stop = () => {
    try {
      sourceRef.current?.stop();
    } catch {}
    sourceRef.current = null;
    setPlaying(null);
  };

  useEffect(() => {
    if (!buffer) return;
    let active = true;
    setBusy(true);
    stop();
    const handle = setTimeout(() => {
      try {
        const output = applyAudioOp(pcmOf(buffer), JSON.parse(key) as AudioOp);
        if (active) setResult(output);
      } catch {
        if (active) setError("This audio couldn't be processed.");
      } finally {
        if (active) setBusy(false);
      }
    }, 0);
    return () => {
      active = false;
      clearTimeout(handle);
    };
  }, [buffer, key]);

  useEffect(() => () => stop(), []);

  const toggle = (target: "in" | "out") => {
    if (playing === target) {
      stop();
      return;
    }
    stop();
    const audioBuffer = target === "in" ? buffer : result && toAudioBuffer(result);
    if (!audioBuffer) return;
    const context = (contextRef.current ??= new AudioContext());
    void context.resume();
    const source = context.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(context.destination);
    source.onended = () => sourceRef.current === source && setPlaying(null);
    source.start();
    sourceRef.current = source;
    setPlaying(target);
  };

  const outDuration = result ? (result.channels[0]?.length ?? 0) / result.sampleRate : 0;

  useToolStatus(
    error
      ? { text: error, tone: "error" }
      : busy
        ? { text: "Processing…", tone: "busy" }
        : buffer && result
          ? `${formatTime(buffer.duration, true)} → ${formatTime(outDuration, true)} · ${result.channels.length === 1 ? "mono" : `${result.channels.length} ch`} · ${(result.sampleRate / 1000).toFixed(1)} kHz`
          : file
            ? { text: "Decoding…", tone: "busy" }
            : "Drop an audio or video file",
  );

  const save = () => {
    if (!result || !file) return;
    const wav = encodeWav(result.channels.map((channel) => channel.slice()), result.sampleRate, bits);
    downloadBlob(new Blob([wav as BlobPart], { type: "audio/wav" }), `${file.name.replace(/\.[^.]+$/, "")}-${effect}.wav`);
  };

  if (!file) {
    return (
      <ToolPage>
        <FileDropZone
          onFiles={(files) => setFile(files[0])}
          accept={presetString(preset, "accept") ?? "audio/*,video/*,.mp3,.wav,.flac,.ogg,.m4a,.aac,.opus,.mp4,.webm,.mov"}
          title={presetString(preset, "dropTitle") ?? "Drop an audio file"}
          hint={presetString(preset, "dropHint") ?? "MP3, WAV, M4A, FLAC, Ogg, or a video's soundtrack. Decoded and processed in this browser; saved as WAV."}
          icon={AudioLines}
        />
      </ToolPage>
    );
  }

  const empty = !!result && !result.channels[0]?.length;

  return (
    <ToolPage wide>
      <ToolActions>
        <Button variant="ghost" icon={X} onClick={() => (stop(), setFile(null))}>
          <span className="max-md:hidden">Close</span>
        </Button>
        <Button variant="primary" icon={Download} disabled={!result || busy || empty} onClick={save}>
          Save WAV
        </Button>
      </ToolActions>
      {error && <ErrorNotice error={{ title: "Couldn't process this audio.", reason: error, action: "Try MP3, WAV, M4A, Ogg or FLAC." }} />}
      <section className="card flex flex-col gap-4 p-4">
        <Field label="Effect">
          {(id) => (
            <Select id={id} value={effect} onChange={(event) => setEffect(event.target.value as Effect)} className="max-w-xs">
              {EFFECTS.map((item) => (
                <option value={item.value} key={item.value}>
                  {item.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {(effect === "speed" || effect === "tempo") && (
          <Slider label={effect === "speed" ? "Speed (pitch changes too)" : "Tempo (pitch stays the same)"} min={0.25} max={4} step={0.05} value={speed} onChange={setSpeed} format={(value) => `${value.toFixed(2)}×`} defaultValue={1} />
        )}
        {effect === "pitch" && <Slider label="Pitch shift (length stays the same)" min={-12} max={12} step={0.5} value={semitones} onChange={setSemitones} format={(value) => `${value > 0 ? "+" : ""}${value} semitones`} defaultValue={0} />}
        {effect === "normalize" && <Slider label="Target peak" min={-12} max={0} step={0.5} value={peakDb} onChange={setPeakDb} format={(value) => `${value} dBFS`} />}
        {effect === "silence" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Slider label="Silence below" min={-70} max={-20} value={thresholdDb} onChange={setThresholdDb} format={(value) => `${value} dB`} />
            {!edgesOnly && <Slider label="Shorten pauses longer than" min={0.2} max={3} step={0.1} value={minGap} onChange={setMinGap} format={(value) => `${value.toFixed(1)} s`} />}
            <Checkbox label="Only trim the start and end" checked={edgesOnly} onChange={setEdgesOnly} />
          </div>
        )}
        {effect === "channels" && (
          <SegmentedControl
            label="Channels"
            value={channelMode}
            onChange={setChannelMode}
            options={[
              { value: "mono", label: "Mix to mono" },
              { value: "stereo", label: "Mono → stereo" },
              { value: "swap", label: "Swap L/R" },
              { value: "left", label: "Left only" },
              { value: "right", label: "Right only" },
            ]}
          />
        )}
        {effect === "convert" && buffer && (
          <Field label="Sample rate">
            {(id) => (
              <Select id={id} value={String(rate)} onChange={(event) => setRate(Number(event.target.value))} className="max-w-xs">
                {[...new Set([buffer.sampleRate, ...RATES])]
                  .sort((a, b) => a - b)
                  .map((value) => (
                    <option value={value} key={value}>
                      {(value / 1000).toFixed(value % 1000 ? 2 : 0)}
                      {" kHz"}
                      {value === buffer.sampleRate ? " (original)" : ""}
                    </option>
                  ))}
              </Select>
            )}
          </Field>
        )}
        <Field label="WAV bit depth">
          <SegmentedControl
            label="WAV bit depth"
            size="xs"
            value={String(bits)}
            onChange={(value) => setBits(Number(value))}
            options={[
              { value: "16", label: "16-bit" },
              { value: "24", label: "24-bit" },
              { value: "32", label: "32-bit float" },
            ]}
          />
        </Field>
      </section>
      {buffer && (
        <section className="card flex flex-col gap-3 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Button icon={playing === "in" ? Pause : Play} onClick={() => toggle("in")}>
              Original {formatTime(buffer.duration, true)}
            </Button>
            <Button variant="primary" icon={playing === "out" ? Pause : Play} disabled={!result || busy || empty} onClick={() => toggle("out")}>
              Result {result ? formatTime(outDuration, true) : "…"}
            </Button>
            {result && <span className="ml-auto font-mono text-xs">≈ {formatBytes((result.channels[0]?.length ?? 0) * result.channels.length * (bits / 8) + 44)}</span>}
          </div>
          {result && !empty && <Waveform channels={result.channels} duration={outDuration} height={140} />}
          {empty && <p className="text-sm font-semibold">Everything was below the silence threshold, lower it to keep some audio.</p>}
        </section>
      )}
    </ToolPage>
  );
}
