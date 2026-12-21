"use client";

import { useEffect, useRef, useState } from "react";
import { Flag, Pause, Play, RotateCcw } from "lucide-react";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { useHotkey } from "@/components/tool/kit/hooks";
import { Field } from "@/components/tool/kit/inputs";
import { NumberInput } from "@/components/tool/kit/number-input";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Progress, ProgressIndicator, ProgressTrack } from "@/components/ui/progress";
import { presetString, type ToolPreset } from "@/lib/design/helpers";

const formatClock = (ms: number, withCentis = false) => {
  const total = Math.max(0, ms) / 1000;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = Math.floor(total % 60);
  const centis = Math.floor((ms % 1000) / 10);
  return `${hours ? `${hours}:` : ""}${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}${withCentis ? `.${String(centis).padStart(2, "0")}` : ""}`;
};

const playChime = () => {
  try {
    const ctx = new AudioContext();
    [0, 0.35, 0.7].forEach((offset) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(1e-4, ctx.currentTime + offset);
      gain.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(1e-4, ctx.currentTime + offset + 0.25);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + offset);
      osc.stop(ctx.currentTime + offset + 0.3);
    });
    setTimeout(() => void ctx.close(), 1500);
  } catch {}
};

type Mode = "stopwatch" | "timer" | "pomodoro";

export default function TimerTool({ preset }: { preset?: ToolPreset }) {
  const [mode, setMode] = useState<Mode>(presetString(preset, "mode", ["stopwatch", "timer", "pomodoro"] as const) ?? "stopwatch");
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [laps, setLaps] = useState<number[]>([]);
  const [minutes, setMinutes] = useState(5);
  const [seconds, setSeconds] = useState(0);
  const [focusMinutes, setFocusMinutes] = useState(25);
  const [shortBreak, setShortBreak] = useState(5);
  const [longBreak, setLongBreak] = useState(15);
  const [phase, setPhase] = useState<"focus" | "short" | "long">("focus");
  const [round, setRound] = useState(1);
  const [sound, setSound] = useState(true);
  const [finished, setFinished] = useState(false);
  const accumulated = useRef(0);
  const startedAt = useRef(0);

  const target =
    mode === "timer" ? (60 * minutes + seconds) * 1000 : mode === "pomodoro" ? (phase === "focus" ? focusMinutes : phase === "short" ? shortBreak : longBreak) * 6e4 : 0;
  const remaining = target - elapsed;

  useEffect(() => {
    if (!running) return;
    startedAt.current = performance.now();
    const id = setInterval(() => setElapsed(accumulated.current + performance.now() - startedAt.current), mode === "stopwatch" ? 31 : 200);
    return () => {
      clearInterval(id);
      accumulated.current += performance.now() - startedAt.current;
    };
  }, [running, mode]);

  useEffect(() => {
    if (mode === "stopwatch" || !running || remaining > 0) return;
    if (sound) playChime();
    if (mode === "timer") {
      setRunning(false);
      setFinished(true);
      return;
    }
    const next = phase === "focus" ? (round % 4 === 0 ? "long" : "short") : "focus";
    if (phase !== "focus") setRound((value) => value + 1);
    setPhase(next);
    accumulated.current = 0;
    startedAt.current = performance.now();
    setElapsed(0);
  }, [remaining, running, mode, sound, phase, round]);

  const reset = () => {
    setRunning(false);
    accumulated.current = 0;
    setElapsed(0);
    setLaps([]);
    setFinished(false);
    if (mode === "pomodoro") {
      setPhase("focus");
      setRound(1);
    }
  };

  const toggle = () => {
    if (mode !== "stopwatch" && !running && remaining <= 0) reset();
    setFinished(false);
    setRunning((value) => !value);
  };

  useHotkey("space", toggle);

  const display = mode === "stopwatch" ? formatClock(elapsed, true) : formatClock(1000 * Math.ceil(Math.max(0, remaining) / 1000));
  const progress = target ? Math.min(1, elapsed / target) : 0;

  useEffect(() => {
    const original = document.title;
    if (running && mode !== "stopwatch") document.title = `${display} · ${mode === "pomodoro" ? (phase === "focus" ? "Focus" : "Break") : "Timer"}`;
    return () => void (document.title = original);
  }, [display, running, mode, phase]);

  useToolStatus(
    finished
      ? { text: "Time’s up", tone: "info" }
      : running
        ? { text: mode === "pomodoro" ? `Round ${round} · ${phase === "focus" ? "focus" : "break"}` : "Running", tone: "busy" }
        : "Space to start / pause",
  );

  const lapDeltas = laps.map((lap, index) => lap - (laps[index - 1] ?? 0));

  return (
    <ToolPage>
      <ToolActions>
        <Button variant="ghost" icon={RotateCcw} onClick={reset}>
          Reset
        </Button>
        {mode === "stopwatch" && (
          <Button icon={Flag} disabled={!running} onClick={() => setLaps((list) => [...list, elapsed])}>
            Lap
          </Button>
        )}
        <Button variant="primary" icon={running ? Pause : Play} onClick={toggle} shortcut="space">
          {running ? "Pause" : elapsed ? "Resume" : "Start"}
        </Button>
      </ToolActions>
      <SegmentedControl
        label="Mode"
        value={mode}
        onChange={(value) => {
          reset();
          setMode(value);
        }}
        options={[
          { value: "stopwatch", label: "Stopwatch" },
          { value: "timer", label: "Timer" },
          { value: "pomodoro", label: "Pomodoro" },
        ]}
      />
      <section className={`card flex flex-col items-center gap-4 p-8 ${finished ? "card-accent" : ""}`} data-cat="utilities" aria-live="polite">
        {mode === "pomodoro" && (
          <p className="label">
            Round {round} · {phase === "focus" ? "Focus" : phase === "short" ? "Short break" : "Long break"}
          </p>
        )}
        <p className="font-mono text-6xl font-black tracking-tight tabular-nums sm:text-8xl" data-testid="timer-display">{finished ? "00:00" : display}</p>
        {mode !== "stopwatch" && (
          <Progress
            value={Math.round(100 * progress)}
            max={100}
            aria-label="Progress"
            className="max-w-md"
          >
            <ProgressTrack className="h-3">
              <ProgressIndicator />
            </ProgressTrack>
          </Progress>
        )}
        {finished && <p className="text-lg font-black uppercase">Time’s up</p>}
      </section>
      {mode === "timer" && !running && (
        <section className="card flex flex-wrap items-end gap-3 p-4">
          <Field label="Minutes" className="w-28">
            {(id) => (
              <NumberInput id={id} value={minutes} min={0} max={1440} onChange={(value) => (setMinutes(value), reset())} />
            )}
          </Field>
          <Field label="Seconds" className="w-28">
            {(id) => (
              <NumberInput id={id} value={seconds} min={0} max={59} onChange={(value) => (setSeconds(value), reset())} />
            )}
          </Field>
          {[1, 3, 5, 10, 15, 30, 60].map((presetMinutes) => (
            <ShadcnButton
              type="button"
              variant="outline"
              size="xs"
              className="rounded-full"
              onClick={() => (setMinutes(presetMinutes), setSeconds(0), reset())}
              key={presetMinutes}
            >
              {presetMinutes} min
            </ShadcnButton>
          ))}
        </section>
      )}
      {mode === "pomodoro" && !running && (
        <section className="card grid grid-cols-3 gap-3 p-4">
          <Field label="Focus (min)">{(id) => <NumberInput id={id} value={focusMinutes} min={1} max={180} onChange={setFocusMinutes} />}</Field>
          <Field label="Short break">{(id) => <NumberInput id={id} value={shortBreak} min={1} max={60} onChange={setShortBreak} />}</Field>
          <Field label="Long break">{(id) => <NumberInput id={id} value={longBreak} min={1} max={120} onChange={setLongBreak} />}</Field>
          <p className="col-span-3 text-xs text-secondary">A long break follows every fourth focus round.</p>
        </section>
      )}
      {mode !== "stopwatch" && <Checkbox label="Play a sound when time is up" checked={sound} onChange={setSound} />}
      {mode === "stopwatch" && laps.length > 0 && (
        <section className="card flex flex-col gap-2 p-4">
          <div className="flex items-center justify-between">
            <span className="label">{laps.length} laps</span>
            <CopyButton text={laps.map((lap, index) => `Lap ${index + 1}\t${formatClock(lapDeltas[index], true)}\t${formatClock(lap, true)}`).join("\n")} />
          </div>
          <ol className="flex flex-col font-mono text-sm">
            {[...laps].reverse().map((lap, reversed) => {
              const index = laps.length - 1 - reversed;
              const fastest = lapDeltas.length > 1 && lapDeltas[index] === Math.min(...lapDeltas);
              const slowest = lapDeltas.length > 1 && lapDeltas[index] === Math.max(...lapDeltas);
              return (
                <li className="flex justify-between border-b border-border py-1 last:border-b-0" key={index}>
                  <span>
                    Lap {index + 1} {fastest ? "· fastest" : slowest ? "· slowest" : ""}
                  </span>
                  <span>
                    {formatClock(lapDeltas[index], true)} <span className="text-muted">/ {formatClock(lap, true)}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </ToolPage>
  );
}
