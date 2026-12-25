"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Download, ListMusic, Pause, Play, Plus, Trash2 } from "lucide-react";
import { Button, IconButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { FileDropZone, useFilePicker } from "@/components/tool/kit/files";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Slider } from "@/components/tool/kit/slider";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { Waveform } from "@/components/media/Waveform";
import { decodeAudio, encodeWav, formatTime, joinClips, pcmOf, toAudioBuffer, type Pcm } from "@/lib/media/audio";
import { downloadBlob } from "@/lib/design/helpers";
import { useIncomingFiles } from "@/lib/use-files";

type Clip = { id: number; name: string; buf: AudioBuffer };

let nextId = 1;

export default function AudioJoiner() {
  const [clips, setClips] = useState<Clip[]>([]);
  const [failed, setFailed] = useState<string[]>([]);
  const [mode, setMode] = useState<"gap" | "crossfade">("gap");
  const [amount, setAmount] = useState(0.5);
  const [result, setResult] = useState<Pcm | null>(null);
  const [joining, setJoining] = useState(false);
  const [playing, setPlaying] = useState(false);
  const contextRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const received = useRef(false);

  const add = async (files: File[]) => {
    const decoded: Clip[] = [];
    const bad: string[] = [];
    for (const file of files) {
      try {
        decoded.push({ id: nextId++, name: file.name, buf: await decodeAudio(file) });
      } catch {
        bad.push(file.name);
      }
    }
    setFailed(bad);
    setClips((current) => [...current, ...decoded]);
  };

  useIncomingFiles((files) => {
    if (!received.current && files.length) {
      received.current = true;
      void add(files);
    }
  });

  const picker = useFilePicker({ accept: "audio/*,video/*", multiple: true, onFiles: (files) => void add(files) });
  const rate = clips.length ? Math.max(...clips.map((clip) => clip.buf.sampleRate)) : 44100;

  const stop = () => {
    try {
      sourceRef.current?.stop();
    } catch {}
    sourceRef.current = null;
    setPlaying(false);
  };

  useEffect(() => {
    stop();
    if (clips.length < 2) {
      setResult(null);
      return;
    }
    let active = true;
    setJoining(true);
    const handle = setTimeout(() => {
      try {
        const joined = joinClips(clips.map((clip) => pcmOf(clip.buf)), rate, mode === "gap" ? amount : 0, mode === "crossfade" ? amount : 0);
        if (active) setResult({ channels: joined, sampleRate: rate });
      } finally {
        if (active) setJoining(false);
      }
    }, 0);
    return () => {
      active = false;
      clearTimeout(handle);
    };
  }, [clips, mode, amount]);

  useEffect(() => () => stop(), []);

  const move = (index: number, delta: number) =>
    setClips((current) => {
      const copy = current.slice();
      [copy[index], copy[index + delta]] = [copy[index + delta], copy[index]];
      return copy;
    });

  const duration = result ? (result.channels[0]?.length ?? 0) / result.sampleRate : 0;

  useToolStatus(
    joining
      ? { text: "Joining…", tone: "busy" }
      : result
        ? `${clips.length} clips → ${formatTime(duration, true)} · ${(rate / 1000).toFixed(1)} kHz`
        : clips.length
          ? "Add at least two clips"
          : "Drop audio files",
  );

  const save = () => {
    if (!result) return;
    const wav = encodeWav(result.channels, result.sampleRate, 16);
    downloadBlob(new Blob([wav as BlobPart], { type: "audio/wav" }), "joined.wav");
  };

  if (!clips.length) {
    return (
      <ToolPage>
        <FileDropZone
          onFiles={(files) => void add(files)}
          multiple
          accept="audio/*,video/*"
          title="Drop audio files to join"
          hint="Order them, choose a gap or crossfade, and save one WAV. Different sample rates are converted automatically."
          icon={ListMusic}
        />
        {failed.length > 0 && <p className="text-sm font-bold text-danger">Couldn't decode: {failed.join(", ")}</p>}
      </ToolPage>
    );
  }

  return (
    <ToolPage wide>
      <ToolActions>
        <Button variant="ghost" icon={Trash2} onClick={() => (stop(), setClips([]), setResult(null))}>
          Clear
        </Button>
        <Button variant="primary" icon={Download} disabled={!result || joining} onClick={save}>
          Save WAV
        </Button>
      </ToolActions>
      <section className="card flex flex-col gap-2 p-4">
        <ol className="flex flex-col gap-1.5">
          {clips.map((clip, index) => (
            <li className="flex items-center gap-2 rounded-md border border-border bg-surface px-2 py-1.5" key={clip.id}>
              <span className="w-6 text-center font-mono text-xs font-bold">{index + 1}</span>
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">{clip.name}</span>
              <span className="font-mono text-xs">{formatTime(clip.buf.duration, true)}</span>
              <IconButton icon={ArrowUp} label={`Move ${clip.name} up`} size="xs" disabled={!index} onClick={() => move(index, -1)} />
              <IconButton icon={ArrowDown} label={`Move ${clip.name} down`} size="xs" disabled={index === clips.length - 1} onClick={() => move(index, 1)} />
              <IconButton icon={Trash2} label={`Remove ${clip.name}`} size="xs" onClick={() => setClips(clips.filter((item) => item.id !== clip.id))} />
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" icon={Plus} onClick={picker.open}>
            Add files
          </Button>
          {picker.input}
          {failed.length > 0 && <span className="text-xs font-bold text-danger">Couldn't decode: {failed.join(", ")}</span>}
        </div>
      </section>
      <section className="card flex flex-wrap items-end gap-5 p-4">
        <SegmentedControl
          label="Between clips"
          value={mode}
          onChange={setMode}
          options={[
            { value: "gap", label: "Silence gap" },
            { value: "crossfade", label: "Crossfade" },
          ]}
        />
        <div className="min-w-[220px] flex-1">
          <Slider label={mode === "gap" ? "Gap" : "Crossfade"} min={0} max={mode === "gap" ? 5 : 3} step={0.1} value={amount} onChange={setAmount} format={(value) => `${value.toFixed(1)} s`} />
        </div>
      </section>
      {result && (
        <section className="card flex flex-col gap-3 p-4">
          <Button
            variant="primary"
            icon={playing ? Pause : Play}
            className="self-start"
            onClick={() => {
              if (playing) {
                stop();
                return;
              }
              const joined = toAudioBuffer(result);
              if (!joined) return;
              const context = (contextRef.current ??= new AudioContext());
              void context.resume();
              const source = context.createBufferSource();
              source.buffer = joined;
              source.connect(context.destination);
              source.onended = () => setPlaying(false);
              source.start();
              sourceRef.current = source;
              setPlaying(true);
            }}
          >
            {playing ? "Stop" : `Play result (${formatTime(duration, true)})`}
          </Button>
          <Waveform channels={result.channels} duration={duration} height={120} />
        </section>
      )}
    </ToolPage>
  );
}
