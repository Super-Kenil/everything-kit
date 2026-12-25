"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Circle, Download, Mic, MonitorUp, Pause, Play, Square, Trash2, Webcam } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ErrorNotice, Notice } from "@/components/tool/kit/display";
import { Field } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Select } from "@/components/tool/kit/select";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { decodeAudio, encodeWav, formatClock } from "@/lib/media/audio";
import { downloadBlob, presetString, type ToolPreset } from "@/lib/design/helpers";
import { formatBytes } from "@/lib/text/helpers";
import type { ErrorInfo } from "@/components/tool/kit/display";
import { Meter, MeterIndicator, MeterTrack } from "@/components/ui/meter";

type Mode = "screen" | "webcam" | "voice" | "photo";
type Recording = { blob: Blob; url: string };
type Photo = { blob: Blob; url: string };

const VIDEO_TYPES = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4;codecs=avc1,mp4a", "video/mp4"];
const AUDIO_TYPES = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4", "audio/webm"];
const extension = (type: string) => (type.includes("mp4") ? (type.startsWith("audio") ? "m4a" : "mp4") : type.includes("ogg") ? "ogg" : "webm");
const stamp = () => new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");

export default function Recorder({ preset }: { preset?: ToolPreset }) {
  const [mode, setMode] = useState<Mode>(presetString(preset, "mode", ["screen", "webcam", "voice", "photo"] as const) ?? "screen");
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [state, setState] = useState<"idle" | "recording" | "paused">("idle");
  const [elapsed, setElapsed] = useState(0);
  const [recording, setRecording] = useState<Recording | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [error, setError] = useState<ErrorInfo | null>(null);
  const [includeMic, setIncludeMic] = useState(true);
  const [includeAudio, setIncludeAudio] = useState(true);
  const [mirror, setMirror] = useState(true);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState("");
  const [level, setLevel] = useState(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const extraStreams = useRef<MediaStream[]>([]);
  const audioContextRef = useRef<AudioContext | null>(null);
  const tickRef = useRef(0);
  const startRef = useRef(0);
  const baseRef = useRef(0);

  const kind = mode === "voice" ? "audioinput" : "videoinput";
  const available = typeof navigator !== "undefined" && !!navigator.mediaDevices && (mode !== "screen" || "getDisplayMedia" in navigator.mediaDevices);

  const cleanup = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    extraStreams.current.forEach((extra) => extra.getTracks().forEach((track) => track.stop()));
    extraStreams.current = [];
    audioContextRef.current?.close();
    audioContextRef.current = null;
    setStream(null);
    setLevel(0);
  };

  const attachStream = (media: MediaStream) => {
    streamRef.current = media;
    setStream(media);
  };

  useEffect(() => () => cleanup(), []);

  useEffect(() => {
    if (videoRef.current) videoRef.current.srcObject = stream;
  }, [stream]);

  useEffect(() => {
    if (!available || mode === "screen") return;
    navigator.mediaDevices.enumerateDevices().then(
      (list) => setDevices(list.filter((device) => device.kind === kind && device.deviceId)),
      () => {},
    );
  }, [mode, kind, available, stream]);

  const meter = (media: MediaStream) => {
    if (!media.getAudioTracks().length) return;
    const context = (audioContextRef.current ??= new AudioContext());
    const analyser = context.createAnalyser();
    analyser.fftSize = 512;
    context.createMediaStreamSource(media).connect(analyser);
    const data = new Float32Array(analyser.fftSize);
    const frame = () => {
      if (!audioContextRef.current) return;
      analyser.getFloatTimeDomainData(data);
      setLevel(Math.min(1, 4 * Math.sqrt(data.reduce((sum, value) => sum + value * value, 0) / data.length)));
      requestAnimationFrame(frame);
    };
    frame();
  };

  const startStream = async (): Promise<MediaStream | null> => {
    setError(null);
    try {
      let media: MediaStream;
      if (mode === "screen") {
        media = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: includeAudio });
        if (includeMic) {
          try {
            const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
            extraStreams.current.push(mic);
            const context = (audioContextRef.current ??= new AudioContext());
            const destination = context.createMediaStreamDestination();
            if (media.getAudioTracks().length) context.createMediaStreamSource(new MediaStream(media.getAudioTracks())).connect(destination);
            context.createMediaStreamSource(mic).connect(destination);
            media = new MediaStream([...media.getVideoTracks(), ...destination.stream.getAudioTracks()]);
          } catch {}
        }
        media.getVideoTracks()[0]?.addEventListener("ended", () => recorderRef.current?.state !== "inactive" && recorderRef.current?.stop());
      } else if (mode === "voice") {
        media = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: deviceId || undefined, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      } else {
        media = await navigator.mediaDevices.getUserMedia({ video: { deviceId: deviceId || undefined, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: mode === "webcam" && includeMic });
      }
      attachStream(media);
      meter(media);
      return media;
    } catch (caught) {
      const name = (caught as { name?: string })?.name;
      setError(
        name === "NotAllowedError"
          ? { title: "Permission was denied.", reason: "The browser (or your system settings) blocked access.", action: "Allow access in the address bar's site settings and try again. On macOS, also check System Settings › Privacy & Security." }
          : name === "NotFoundError" || name === "OverconstrainedError"
            ? { title: "No device found.", reason: "No camera or microphone matching the request is available.", action: "Connect a device or choose another one." }
            : name === "NotReadableError"
              ? { title: "The device is busy.", reason: "Another app may be using the camera or microphone.", action: "Close other apps that use it and try again." }
              : { title: "Recording isn't available.", reason: (caught as Error)?.message || "This browser doesn't support it here.", action: "Try a current version of Chrome, Edge, Firefox or Safari." },
      );
      return null;
    }
  };

  const tickStart = () => {
    window.clearInterval(tickRef.current);
    tickRef.current = window.setInterval(() => setElapsed(baseRef.current + (performance.now() - startRef.current) / 1000), 200);
  };

  const record = async () => {
    const media = stream ?? (await startStream());
    if (!media) return;
    const candidates = mode === "voice" ? AUDIO_TYPES : VIDEO_TYPES;
    const mime = typeof MediaRecorder === "undefined" ? null : (candidates.find((type) => MediaRecorder.isTypeSupported(type)) ?? null);
    if (!mime) {
      setError({ title: "Recording isn't supported.", reason: "This browser has no MediaRecorder for this format.", action: "Try Chrome, Edge, Firefox or Safari." });
      return;
    }
    if (recording) URL.revokeObjectURL(recording.url);
    setRecording(null);
    const recorder = new MediaRecorder(media, { mimeType: mime, videoBitsPerSecond: mode === "screen" ? 5e6 : 3e6, audioBitsPerSecond: 128000 });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => event.data.size && chunks.push(event.data);
    recorder.onstop = () => {
      window.clearInterval(tickRef.current);
      setState("idle");
      const blob = new Blob(chunks, { type: mime.split(";")[0] });
      if (blob.size) setRecording({ blob, url: URL.createObjectURL(blob) });
      if (mode === "screen") cleanup();
    };
    recorderRef.current = recorder;
    recorder.start(1000);
    startRef.current = performance.now();
    baseRef.current = 0;
    setElapsed(0);
    tickStart();
    setState("recording");
  };

  const takePhoto = async () => {
    const media = stream ?? (await startStream());
    if (!media || !videoRef.current) return;
    await new Promise((resolve) => setTimeout(resolve, 300));
    for (let value = 3; value > 0; value--) {
      setCountdown(value);
      await new Promise((resolve) => setTimeout(resolve, 700));
    }
    setCountdown(null);
    const video = videoRef.current;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d")!;
    if (mirror) {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0);
    canvas.toBlob((blob) => blob && setPhotos((current) => [{ blob, url: URL.createObjectURL(blob) }, ...current]), "image/png");
  };

  const saveWav = async () => {
    if (!recording) return;
    const buffer = await decodeAudio(recording.blob);
    const wav = encodeWav(
      Array.from({ length: buffer.numberOfChannels }, (_, index) => buffer.getChannelData(index)),
      buffer.sampleRate,
    );
    downloadBlob(new Blob([wav as BlobPart], { type: "audio/wav" }), `recording-${stamp()}.wav`);
  };

  useToolStatus(
    error
      ? { text: error.title, tone: "error" }
      : state !== "idle"
        ? { text: `${state === "paused" ? "Paused" : "Recording"} ${formatClock(elapsed)}`, tone: state === "paused" ? "info" : "busy" }
        : recording
          ? `Recorded ${formatClock(elapsed)} · ${formatBytes(recording.blob.size)}`
          : stream
            ? "Ready"
            : "Nothing is recorded or uploaded until you press Record",
  );

  const icon = { screen: MonitorUp, webcam: Webcam, voice: Mic, photo: Camera }[mode];

  return (
    <ToolPage wide>
      <ToolActions>
        {state !== "idle" ? (
          <>
            <Button
              icon={state === "paused" ? Play : Pause}
              onClick={() => {
                const recorder = recorderRef.current;
                if (!recorder) return;
                if (recorder.state === "recording") {
                  recorder.pause();
                  baseRef.current += (performance.now() - startRef.current) / 1000;
                  window.clearInterval(tickRef.current);
                  setState("paused");
                } else if (recorder.state === "paused") {
                  recorder.resume();
                  startRef.current = performance.now();
                  tickStart();
                  setState("recording");
                }
              }}
            >
              {state === "paused" ? "Resume" : "Pause"}
            </Button>
            <Button variant="secondary" className="border-danger text-danger" icon={Square} onClick={() => recorderRef.current?.stop()}>
              Stop
            </Button>
          </>
        ) : mode === "photo" ? (
          <Button variant="primary" icon={Camera} disabled={!available || countdown !== null} onClick={() => void takePhoto()}>
            Take photo
          </Button>
        ) : (
          <Button variant="primary" icon={Circle} disabled={!available} onClick={() => void record()}>
            Record
          </Button>
        )}
      </ToolActions>
      <SegmentedControl
        label="Recorder"
        value={mode}
        onChange={(value) => state === "idle" && (cleanup(), setMode(value), setRecording(null))}
        options={[
          { value: "screen", label: "Screen" },
          { value: "webcam", label: "Webcam" },
          { value: "voice", label: "Voice" },
          { value: "photo", label: "Photo" },
        ]}
      />
      {!available && (
        <ErrorNotice
          error={{
            title: "Not available in this browser.",
            reason: mode === "screen" ? "Screen capture needs a desktop browser (mobile browsers can't record the screen)." : "Camera and microphone access needs a secure (https or localhost) page in a current browser.",
            action: "Try Chrome, Edge, Firefox or Safari on a computer.",
          }}
        />
      )}
      {error && <ErrorNotice error={error} onDismiss={() => setError(null)} />}
      <section className="card flex flex-col gap-4 p-4">
        <div className="flex flex-wrap items-end gap-4">
          {mode === "screen" && (
            <>
              <Checkbox label="Include tab/system audio" checked={includeAudio} onChange={setIncludeAudio} disabled={state !== "idle"} />
              <Checkbox label="Include microphone" checked={includeMic} onChange={setIncludeMic} disabled={state !== "idle"} />
            </>
          )}
          {mode === "webcam" && <Checkbox label="Record microphone" checked={includeMic} onChange={(value) => (setIncludeMic(value), cleanup())} disabled={state !== "idle"} />}
          {(mode === "webcam" || mode === "photo") && <Checkbox label="Mirror preview" checked={mirror} onChange={setMirror} />}
          {mode !== "screen" && devices.length > 1 && (
            <Field label={mode === "voice" ? "Microphone" : "Camera"} className="min-w-[220px]">
              {(id) => (
                <Select id={id} value={deviceId} onChange={(event) => (setDeviceId(event.target.value), cleanup())} disabled={state !== "idle"}>
                  <option value="">Default</option>
                  {devices.map((device, index) => (
                    <option value={device.deviceId} key={device.deviceId}>
                      {device.label || `${mode === "voice" ? "Microphone" : "Camera"} ${index + 1}`}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          )}
          {mode !== "screen" && !stream && state === "idle" && (
            <Button icon={icon} onClick={() => void startStream()} disabled={!available}>
              {mode === "voice" ? "Test microphone" : "Start camera"}
            </Button>
          )}
          {stream && state === "idle" && mode !== "screen" && (
            <Button variant="ghost" onClick={cleanup}>
              Turn off
            </Button>
          )}
        </div>
        {mode === "voice" ? (
          <div className="flex items-center gap-3">
            <Mic className="size-5" strokeWidth={2.5} aria-hidden="true" />
            <Meter
              value={Math.round(100 * level)}
              min={0}
              max={100}
              aria-label="Input level"
              className="flex-1"
            >
              <MeterTrack className="h-3">
                <MeterIndicator />
              </MeterTrack>
            </Meter>
            <span className="w-20 text-right font-mono text-sm font-bold">{formatClock(elapsed)}</span>
          </div>
        ) : (
          <div className="relative flex min-h-[240px] items-center justify-center overflow-hidden rounded-md border border-border bg-[#111]">
            <video ref={videoRef} autoPlay muted playsInline className="max-h-[60vh] w-full object-contain" style={{ transform: mirror && mode !== "screen" ? "scaleX(-1)" : undefined }} />
            {!stream && <p className="absolute text-sm font-semibold text-[#f5f2ea]">{mode === "screen" ? "Press Record, then choose a screen, window or tab" : "Camera is off"}</p>}
            {countdown !== null && <span className="absolute text-7xl font-black text-white drop-shadow-[0_2px_0_#000]">{countdown}</span>}
            {state !== "idle" && <span className="absolute top-3 left-3 rounded bg-[var(--coral)] px-2 py-0.5 font-mono text-xs font-bold text-[#111]">● {formatClock(elapsed)}</span>}
          </div>
        )}
      </section>
      {recording && (
        <section className="card flex flex-col gap-3 p-4">
          <span className="label">Recording · {formatBytes(recording.blob.size)}</span>
          {mode === "voice" ? <audio src={recording.url} controls className="w-full" /> : <video src={recording.url} controls playsInline className="max-h-[50vh] w-full bg-black" />}
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" icon={Download} onClick={() => downloadBlob(recording.blob, `${mode}-recording-${stamp()}.${extension(recording.blob.type)}`)}>
              Download {extension(recording.blob.type).toUpperCase()}
            </Button>
            {mode === "voice" && (
              <Button icon={Download} onClick={() => void saveWav()}>
                Download WAV
              </Button>
            )}
            <Button variant="ghost" icon={Trash2} onClick={() => (URL.revokeObjectURL(recording.url), setRecording(null))}>
              Discard
            </Button>
          </div>
        </section>
      )}
      {photos.length > 0 && (
        <section className="card flex flex-col gap-3 p-4">
          <span className="label">Photos ({photos.length})</span>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {photos.map((photo, index) => (
              <li className="flex flex-col gap-1" key={photo.url}>
                <img src={photo.url} alt={`Photo ${photos.length - index}`} className="w-full border border-border" />
                <Button size="xs" icon={Download} onClick={() => downloadBlob(photo.blob, `photo-${stamp()}-${photos.length - index}.png`)}>
                  PNG
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Notice>Recordings are held in this tab's memory and never uploaded. They're lost if you close the tab without downloading.</Notice>
    </ToolPage>
  );
}
