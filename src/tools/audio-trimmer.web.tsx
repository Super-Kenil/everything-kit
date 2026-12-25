"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Pause, Play, Scissors, X } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ErrorNotice } from "@/components/tool/kit/display";
import { FileDropZone } from "@/components/tool/kit/files";
import { Field } from "@/components/tool/kit/inputs";
import { NumberInput } from "@/components/tool/kit/number-input";
import { Slider } from "@/components/tool/kit/slider";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { Waveform } from "@/components/media/Waveform";
import { channelsOf, decodeAudio, encodeWav, formatTime } from "@/lib/media/audio";
import { formatBytes } from "@/lib/text/helpers";
import { downloadBlob, presetString, type ToolPreset } from "@/lib/design/helpers";
import { useIncomingFiles } from "@/lib/use-files";

export default function AudioTrimmer({ preset }: { preset?: ToolPreset }) {
  const forVideo = presetString(preset, "source") === "video";
  const [file, setFile] = useState<File | null>(null);
  const [buffer, setBuffer] = useState<AudioBuffer | null>(null);
  const [volume, setVolume] = useState(0);
  const [selection, setSelection] = useState<[number, number]>([0, 0]);
  const [fadeIn, setFadeIn] = useState(0);
  const [fadeOut, setFadeOut] = useState(0);
  const [mono, setMono] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [playhead, setPlayhead] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const rafRef = useRef(0);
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
      (decoded) => {
        if (!active) return;
        setBuffer(decoded);
        setSelection([0, decoded.duration]);
      },
      () => active && setError("This browser can't decode this audio file."),
    );
    return () => {
      active = false;
    };
  }, [file]);

  const stop = () => {
    try {
      sourceRef.current?.stop();
    } catch {}
    sourceRef.current = null;
    cancelAnimationFrame(rafRef.current);
    setPlaying(false);
    setPlayhead(null);
  };

  useEffect(() => () => stop(), []);

  const play = () => {
    if (!buffer) return;
    if (playing) {
      stop();
      return;
    }
    const context = (contextRef.current ??= new AudioContext());
    void context.resume();
    const source = context.createBufferSource();
    source.buffer = buffer;
    const gain = context.createGain();
    const volumeGain = context.createGain();
    volumeGain.gain.value = 10 ** (volume / 20);
    source.connect(gain).connect(volumeGain).connect(context.destination);
    const start = context.currentTime;
    const length = selection[1] - selection[0];
    if (fadeIn > 0) {
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(1, start + fadeIn);
    }
    if (fadeOut > 0) {
      gain.gain.setValueAtTime(1, start + Math.max(fadeIn, length - fadeOut));
      gain.gain.linearRampToValueAtTime(0, start + length);
    }
    source.start(0, selection[0], length);
    source.onended = stop;
    sourceRef.current = source;
    setPlaying(true);
    const tick = () => {
      setPlayhead(selection[0] + (context.currentTime - start));
      rafRef.current = requestAnimationFrame(tick);
    };
    tick();
  };

  const length = selection[1] - selection[0];

  useToolStatus(buffer ? `Selection ${formatTime(selection[0], true)}, ${formatTime(selection[1], true)} (${formatTime(length, true)})` : file ? { text: "Decoding…", tone: "busy" } : "Drop an audio file");

  const save = () => {
    if (!buffer) return;
    const from = Math.floor(selection[0] * buffer.sampleRate);
    const to = Math.floor(selection[1] * buffer.sampleRate);
    let channels = channelsOf(buffer).map((channel) => channel.subarray(from, to));
    if (mono && channels.length > 1) {
      const mixed = new Float32Array(to - from);
      for (const channel of channels) for (let index = 0; index < mixed.length; index++) mixed[index] += channel[index] / channels.length;
      channels = [mixed];
    }
    if (volume !== 0) {
      const gain = 10 ** (volume / 20);
      channels = channels.map((channel) => channel.map((value) => Math.max(-1, Math.min(1, value * gain))));
    }
    const wav = encodeWav(channels, buffer.sampleRate, 16, fadeIn, fadeOut);
    downloadBlob(new Blob([wav as BlobPart], { type: "audio/wav" }), `${file!.name.replace(/\.[^.]+$/, "")}-trim.wav`);
  };

  if (!file) {
    return (
      <ToolPage>
        <FileDropZone
          onFiles={(files) => setFile(files[0])}
          accept="audio/*,video/*,.mp3,.wav,.flac,.ogg,.m4a,.aac,.opus,.mp4,.webm,.mov,.mkv"
          title={forVideo ? "Drop a video" : "Drop an audio file"}
          hint={forVideo ? "Its soundtrack is decoded in this browser and saved as WAV, trim, fade and adjust volume first if you like." : "Cut a clip with fades and volume, and save it as a WAV file. Videos work too (their audio track)."}
          icon={Scissors}
        />
      </ToolPage>
    );
  }

  return (
    <ToolPage wide>
      <ToolActions>
        <Button size="sm" variant="ghost" icon={X} onClick={() => (stop(), setFile(null))}>
          Close
        </Button>
        <Button variant="primary" icon={Download} onClick={save} disabled={!buffer || length <= 0}>
          Save WAV
        </Button>
      </ToolActions>
      {error && <ErrorNotice error={{ title: "Couldn't open this audio.", reason: error, action: "Try MP3, WAV, M4A, Ogg or FLAC." }} />}
      {buffer && (
        <>
          <section className="card flex flex-col gap-3 p-4">
            <div className="flex items-center gap-3">
              <Button icon={playing ? Pause : Play} variant="primary" onClick={play}>
                {playing ? "Stop" : "Play selection"}
              </Button>
              <span className="truncate text-sm font-semibold">{file.name}</span>
              <span className="ml-auto font-mono text-sm">{formatTime(buffer.duration, true)}</span>
            </div>
            <Waveform channels={channelsOf(buffer)} duration={buffer.duration} selection={selection} onSelection={(range) => (stop(), setSelection(range))} playhead={playhead} height={200} />
            <p className="text-xs text-secondary">Drag on the waveform to select, or drag the edges to adjust.</p>
          </section>
          <section className="card flex flex-wrap items-end gap-5 p-4">
            <Field label="Start (s)">
              {(id) => <NumberInput id={id} value={Number(selection[0].toFixed(2))} min={0} max={selection[1]} step={0.01} onChange={(value) => setSelection([Math.max(0, Math.min(value, selection[1] - 0.01)), selection[1]])} className="w-28 font-mono" />}
            </Field>
            <Field label="End (s)">
              {(id) => <NumberInput id={id} value={Number(selection[1].toFixed(2))} min={0} max={buffer.duration} step={0.01} onChange={(value) => setSelection([selection[0], Math.min(buffer.duration, Math.max(value, selection[0] + 0.01))])} className="w-28 font-mono" />}
            </Field>
            <div className="min-w-[180px] flex-1">
              <Slider label="Fade in" min={0} max={Math.min(10, length / 2)} step={0.1} value={fadeIn} onChange={setFadeIn} format={(value) => `${value.toFixed(1)}s`} />
            </div>
            <div className="min-w-[180px] flex-1">
              <Slider label="Fade out" min={0} max={Math.min(10, length / 2)} step={0.1} value={fadeOut} onChange={setFadeOut} format={(value) => `${value.toFixed(1)}s`} />
              <Slider label="Volume" min={-24} max={12} step={0.5} value={volume} onChange={setVolume} format={(value) => `${value > 0 ? "+" : ""}${value} dB`} />
            </div>
            {buffer.numberOfChannels > 1 && <Checkbox label="Mix down to mono" checked={mono} onChange={setMono} />}
          </section>
          <p className="text-xs text-secondary">
            Output: 16-bit WAV, {(buffer.sampleRate / 1000).toFixed(1)} kHz, about {formatBytes(length * buffer.sampleRate * 2 * (mono ? 1 : buffer.numberOfChannels))}. WAV is lossless; compressed formats like MP3 can't be encoded by browsers natively.
          </p>
        </>
      )}
    </ToolPage>
  );
}
