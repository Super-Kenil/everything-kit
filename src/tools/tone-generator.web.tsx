"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Pause, Play } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { Notice } from "@/components/tool/kit/display";
import { Field, Input } from "@/components/tool/kit/inputs";
import { NumberInput } from "@/components/tool/kit/number-input";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Slider } from "@/components/tool/kit/slider";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { Button as ShadcnButton } from "@/components/ui/button";
import { downloadBlob, presetString, type ToolPreset } from "@/lib/design/helpers";
import { dtmf, encodeWavBits, noise, sweep, tone, type Waveform } from "@/lib/utilities/audio";

const NOTES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
const noteName = (frequency: number) => {
  const midi = Math.round(12 * Math.log2(frequency / 440)) + 57;
  return `${NOTES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12)}`;
};

type Mode = "tone" | "noise" | "sweep" | "binaural" | "dtmf" | "metronome";

export default function ToneGenerator({ preset }: { preset?: ToolPreset }) {
  const [mode, setMode] = useState<Mode>(presetString(preset, "mode", ["tone", "noise", "sweep", "binaural", "dtmf", "metronome"] as const) ?? "tone");
  const [waveform, setWaveform] = useState<Waveform>("sine");
  const [frequency, setFrequency] = useState(440);
  const [noiseColor, setNoiseColor] = useState<"white" | "pink" | "brown">("pink");
  const [sweepFrom, setSweepFrom] = useState(20);
  const [sweepTo, setSweepTo] = useState(2e4);
  const [beat, setBeat] = useState(10);
  const [digits, setDigits] = useState("555-0123");
  const [tempo, setTempo] = useState(120);
  const [beatsPerBar, setBeatsPerBar] = useState(4);
  const [volume, setVolume] = useState(30);
  const [length, setLength] = useState(10);
  const [playing, setPlaying] = useState(false);
  const [activeBeat, setActiveBeat] = useState(-1);
  const contextRef = useRef<AudioContext | null>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const gain = volume / 100;

  const build = (duration: number): Float32Array[] => {
    if (mode === "tone") return [tone(waveform, frequency, duration, 44100, gain)];
    if (mode === "noise") return [noise(noiseColor, duration, 44100, gain, Date.now() | 0)];
    if (mode === "sweep") return [sweep(sweepFrom, sweepTo, duration, 44100, gain, true)];
    if (mode === "binaural") return [tone("sine", frequency, duration, 44100, gain), tone("sine", frequency + beat, duration, 44100, gain)];
    if (mode === "dtmf") return [dtmf(digits, 44100, 160, 90, gain)];
    const beatLength = Math.round((60 / tempo) * 44100);
    const bars = Math.max(1, Math.ceil((44100 * duration) / (beatLength * beatsPerBar)));
    const out = new Float32Array(bars * beatsPerBar * beatLength);
    for (let index = 0; index < bars * beatsPerBar; index++) {
      out.set(tone("sine", index % beatsPerBar ? 1000 : 1600, 0.03, 44100, gain), index * beatLength);
    }
    return [out];
  };

  const stop = () => {
    stopRef.current?.();
    stopRef.current = null;
    setPlaying(false);
    setActiveBeat(-1);
  };

  const start = () => {
    stopRef.current?.();
    const context = (contextRef.current ??= new AudioContext({ sampleRate: 44100 }));
    void context.resume();
    if (mode === "metronome") {
      let nextTime = context.currentTime + 0.05;
      let beatIndex = 0;
      const id = setInterval(() => {
        while (nextTime < context.currentTime + 0.12) {
          const osc = context.createOscillator();
          const env = context.createGain();
          osc.frequency.value = beatIndex % beatsPerBar ? 1000 : 1600;
          env.gain.setValueAtTime(gain, nextTime);
          env.gain.exponentialRampToValueAtTime(1e-4, nextTime + 0.05);
          osc.connect(env).connect(context.destination);
          osc.start(nextTime);
          osc.stop(nextTime + 0.06);
          const beat = beatIndex % beatsPerBar;
          setTimeout(() => setActiveBeat(beat), Math.max(0, (nextTime - context.currentTime) * 1000));
          nextTime += 60 / tempo;
          beatIndex++;
        }
      }, 25);
      stopRef.current = () => clearInterval(id);
    } else if (mode === "tone" || mode === "binaural") {
      const env = context.createGain();
      env.gain.setValueAtTime(0, context.currentTime);
      env.gain.linearRampToValueAtTime(gain * (waveform === "sine" || mode === "binaural" ? 1 : 0.5), context.currentTime + 0.02);
      env.connect(context.destination);
      const merger = mode === "binaural" ? context.createChannelMerger(2) : null;
      merger?.connect(env);
      const oscillators = (mode === "binaural" ? [frequency, frequency + beat] : [frequency]).map((freq, channel) => {
        const osc = context.createOscillator();
        osc.type = mode === "binaural" ? "sine" : waveform;
        osc.frequency.value = freq;
        if (merger) osc.connect(merger, 0, channel);
        else osc.connect(env);
        osc.start();
        return osc;
      });
      stopRef.current = () => {
        oscillators.forEach((osc) => osc.stop());
        env.disconnect();
      };
    } else {
      const channels = build(mode === "dtmf" ? 0 : length);
      const buffer = context.createBuffer(channels.length, channels[0].length, 44100);
      channels.forEach((channel, index) => buffer.copyToChannel(channel as Float32Array<ArrayBuffer>, index));
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = mode === "noise";
      source.connect(context.destination);
      source.onended = () => !source.loop && stop();
      source.start();
      stopRef.current = () => {
        source.onended = null;
        try {
          source.stop();
        } catch {}
      };
    }
    setPlaying(true);
  };

  useEffect(() => () => stopRef.current?.(), []);
  useEffect(() => {
    if (playing) start();
    // Restart with new settings while playing, like the original.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, waveform, frequency, noiseColor, sweepFrom, sweepTo, beat, digits, tempo, beatsPerBar, volume]);

  useToolStatus(playing ? { text: mode === "metronome" ? `${tempo} BPM` : "Playing", tone: "info" } : mode === "tone" ? `${frequency} Hz · ${noteName(frequency)}` : mode);

  const save = () => {
    const channels = build(mode === "dtmf" ? 0 : length);
    downloadBlob(new Blob([encodeWavBits(channels, 44100, 16)], { type: "audio/wav" }), `${mode}-${mode === "tone" ? `${frequency}hz` : mode === "noise" ? noiseColor : mode === "metronome" ? `${tempo}bpm` : "audio"}.wav`);
  };

  return (
    <ToolPage>
      <ToolActions>
        <Button icon={Download} onClick={save}>
          Save WAV
        </Button>
        <Button variant="primary" icon={playing ? Pause : Play} onClick={() => (playing ? stop() : start())}>
          {playing ? "Stop" : "Play"}
        </Button>
      </ToolActions>
      <SegmentedControl
        label="Generator"
        value={mode}
        onChange={(value) => {
          stop();
          setMode(value);
        }}
        className="flex-wrap"
        options={[
          { value: "tone", label: "Tone" },
          { value: "noise", label: "Noise" },
          { value: "sweep", label: "Sweep" },
          { value: "binaural", label: "Binaural" },
          { value: "dtmf", label: "DTMF" },
          { value: "metronome", label: "Metronome" },
        ]}
      />
      <section className="card flex flex-col gap-4 p-5">
        {(mode === "tone" || mode === "binaural") && (
          <>
            <div className="flex items-end gap-4">
              <Field label="Frequency (Hz)" className="w-40">
                {(id) => <NumberInput id={id} value={frequency} min={1} max={22e3} step={1} onChange={setFrequency} />}
              </Field>
              <p className="pb-2 font-mono text-2xl font-black">{noteName(frequency)}</p>
            </div>
            <Slider
              label="Frequency"
              min={0}
              max={1e3}
              value={Math.round((Math.log(frequency / 20) / Math.log(1e3)) * 1e3)}
              onChange={(value) => setFrequency(Math.round(20 * 1e3 ** (value / 1e3)))}
              format={() => `${frequency} Hz`}
            />
            <div className="flex flex-wrap gap-1.5">
              {[
                ["A4", 440],
                ["C4", 261.63],
                ["Hum 50", 50],
                ["Hum 60", 60],
                ["1 kHz", 1e3],
                ["Mosquito 17k", 17400],
              ].map(([label, value]) => (
                <ShadcnButton
                  type="button"
                  variant="outline"
                  size="xs"
                  className="rounded-full"
                  onClick={() => setFrequency(Number(value))}
                  key={label}
                >
                  {label}
                </ShadcnButton>
              ))}
            </div>
            {mode === "tone" && (
              <SegmentedControl
                label="Waveform"
                value={waveform}
                onChange={setWaveform}
                options={[
                  { value: "sine", label: "Sine" },
                  { value: "square", label: "Square" },
                  { value: "sawtooth", label: "Sawtooth" },
                  { value: "triangle", label: "Triangle" },
                ]}
              />
            )}
            {mode === "binaural" && (
              <>
                <Slider label="Beat frequency (right ear offset)" min={1} max={40} step={0.5} value={beat} onChange={setBeat} format={(value) => `${value} Hz`} />
                <Notice>
                  Binaural beats need headphones: the left ear hears {frequency} Hz and the right {frequency + beat} Hz.
                </Notice>
              </>
            )}
          </>
        )}
        {mode === "noise" && (
          <SegmentedControl
            label="Noise colour"
            value={noiseColor}
            onChange={setNoiseColor}
            options={[
              { value: "white", label: "White" },
              { value: "pink", label: "Pink" },
              { value: "brown", label: "Brown" },
            ]}
          />
        )}
        {mode === "sweep" && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="From (Hz)">{(id) => <NumberInput id={id} value={sweepFrom} min={1} max={22e3} onChange={setSweepFrom} />}</Field>
            <Field label="To (Hz)">{(id) => <NumberInput id={id} value={sweepTo} min={1} max={22e3} onChange={setSweepTo} />}</Field>
          </div>
        )}
        {mode === "dtmf" && (
          <Field label="Digits" hint="0–9, *, #, A–D. Other characters are pauses.">
            {(id) => <Input id={id} value={digits} onChange={(e) => setDigits(e.target.value)} className="font-mono text-lg" />}
          </Field>
        )}
        {mode === "metronome" && (
          <>
            <Slider label="Tempo" min={30} max={260} value={tempo} onChange={setTempo} format={(value) => `${value} BPM`} />
            <SegmentedControl
              label="Beats per bar"
              value={String(beatsPerBar)}
              onChange={(value) => setBeatsPerBar(Number(value))}
              options={["2", "3", "4", "5", "6", "7"].map((value) => ({ value, label: `${value}/4` }))}
            />
            <div className="flex gap-2" aria-label="Beat indicator">
              {Array.from({ length: beatsPerBar }, (_, index) => (
                <span className={`size-8 rounded-md border border-border ${activeBeat === index ? (index ? "bg-cat" : "bg-k-coral") : "bg-field"}`} key={index} />
              ))}
            </div>
          </>
        )}
        <Slider label="Volume" min={1} max={100} value={volume} onChange={setVolume} format={(value) => `${value}%`} />
        {mode !== "dtmf" && <Slider label="Length when saved" min={1} max={300} value={length} onChange={setLength} format={(value) => `${value} s`} />}
        <p className="text-xs text-secondary">Start quietly: high volumes and frequencies can damage hearing and speakers.</p>
      </section>
    </ToolPage>
  );
}
