"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, CameraOff, ExternalLink, ScanLine } from "lucide-react";
import jsQR from "jsqr";
import { Button as UiButton } from "@/components/ui/button";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { FileDropZone } from "@/components/tool/kit/files";
import { ToolPage } from "@/components/tool/kit/tool-page";

type ScanSource = HTMLVideoElement | ImageBitmap;

async function decode(source: ScanSource): Promise<string | null> {
  const Detector = (window as unknown as { BarcodeDetector?: new (opts: { formats: string[] }) => { detect: (input: ScanSource) => Promise<{ rawValue?: string }[]> } }).BarcodeDetector;
  if (Detector) {
    try {
      const found = await new Detector({ formats: ["qr_code"] }).detect(source);
      if (found[0]?.rawValue) return found[0].rawValue;
    } catch {
      /* fall through to jsQR */
    }
  }
  const width = source instanceof HTMLVideoElement ? source.videoWidth : source.width;
  const height = source instanceof HTMLVideoElement ? source.videoHeight : source.height;
  const scale = Math.min(1, 1200 / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return jsQR(image.data, image.width, image.height, { inversionAttempts: "attemptBoth" })?.data ?? null;
}

function describePayload(text: string): { label: string; href?: string } {
  if (/^https?:\/\//i.test(text)) return { label: "URL", href: text };
  if (/^mailto:/i.test(text)) return { label: "Email", href: text };
  if (/^tel:/i.test(text)) return { label: "Phone number", href: text };
  if (/^WIFI:/i.test(text)) return { label: "Wi-Fi network" };
  if (/^BEGIN:VCARD/i.test(text)) return { label: "Contact card" };
  if (/^BEGIN:VEVENT/i.test(text)) return { label: "Calendar event" };
  if (/^geo:/i.test(text)) return { label: "Location", href: text };
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) return { label: "Email address", href: `mailto:${text}` };
  return { label: "Text" };
}

type Scan = { text: string; at: number; source: string };

export default function QrScanner() {
  const [scans, setScans] = useState<Scan[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [cameraOn, setCameraOn] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const push = useCallback((text: string, source: string) => {
    setScans((list) => (list[0]?.text === text ? list : [{ text, at: Date.now(), source }, ...list].slice(0, 20)));
  }, []);

  const scanFiles = useCallback(
    async (files: File[]) => {
      setError(null);
      for (const file of files) {
        try {
          const bitmap = await createImageBitmap(file);
          const value = await decode(bitmap);
          bitmap.close();
          if (value) push(value, file.name);
          else setError(`No QR code found in ${file.name}. Try a sharper or larger image.`);
        } catch {
          setError(`${file.name} couldn't be read as an image.`);
        }
      }
    },
    [push],
  );

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setCameraOn(false);
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const startCamera = async () => {
    setError(null);
    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      setCameraOn(true);
    } catch {
      setError("Camera access was blocked or no camera is available. You can still scan an image file.");
    }
  };

  useEffect(() => {
    const video = videoRef.current;
    const stream = streamRef.current;
    if (!cameraOn || !video || !stream) return;
    video.srcObject = stream;
    void video.play();
    let active = true;
    const tick = async () => {
      if (!active) return;
      if (video.readyState >= 2 && video.videoWidth) {
        const value = await decode(video);
        if (value) push(value, "Camera");
      }
      setTimeout(tick, 250);
    };
    void tick();
    return () => {
      active = false;
    };
  }, [cameraOn, push]);

  useToolStatus(error ? { text: error, tone: "error" } : scans.length ? `${scans.length} code${scans.length === 1 ? "" : "s"} scanned` : "Drop, paste or point a camera at a QR code");

  const latest = scans[0];
  const described = latest ? describePayload(latest.text) : null;

  return (
    <ToolPage wide>
      <ToolActions>
        {cameraOn ? (
          <Button icon={CameraOff} onClick={stopCamera}>
            Stop camera
          </Button>
        ) : (
          <Button variant="primary" icon={Camera} onClick={startCamera}>
            Use camera
          </Button>
        )}
      </ToolActions>
      <div className="grid gap-5 lg:grid-cols-2">
        {cameraOn ? (
          <div className="card relative overflow-hidden p-0">
            <video ref={videoRef} muted playsInline className="aspect-[4/3] w-full bg-black object-cover" aria-label="Camera preview" />
            <div className="pointer-events-none absolute inset-[18%] border-4 border-dashed border-cat" aria-hidden />
          </div>
        ) : (
          <FileDropZone
            onFiles={scanFiles}
            multiple
            accept="image/*"
            title="Drop a QR image"
            hint="Screenshots and photos work. Decoded on this device, the camera feed never leaves it."
            icon={ScanLine}
          />
        )}
        <div className="flex flex-col gap-3">
          {error && (
            <p className="card p-4 text-sm font-bold text-danger" role="alert">
              {error}
            </p>
          )}
          {latest && described ? (
            <section className="card card-accent flex flex-col gap-3 p-5" aria-live="polite">
              <span className="label">
                {described.label} · {latest.source}
              </span>
              <p className="font-mono text-[16px] font-bold break-all whitespace-pre-wrap">{latest.text}</p>
              <div className="flex flex-wrap gap-2">
                <CopyButton text={latest.text} />
                {described.href && (
                  <UiButton
                    variant="outline"
                    render={<a href={described.href} target="_blank" rel="noopener noreferrer" />}
                  >
                    Open <ExternalLink className="size-4" strokeWidth={2} />
                  </UiButton>
                )}
              </div>
              {described.href && /^https?:/i.test(described.href) && <p className="text-xs">Opening a link leaves this app. Check the address before you go.</p>}
            </section>
          ) : (
            <p className="card-flat stripes p-6 text-sm font-semibold">Results appear here.</p>
          )}
          {scans.length > 1 && (
            <ul className="card divide-y divide-border p-2">
              {scans.slice(1).map((scan) => (
                <li className="flex items-center gap-2 px-2 py-1.5" key={scan.at}>
                  <span className="min-w-0 flex-1 truncate font-mono text-xs">{scan.text}</span>
                  <CopyButton iconOnly size="xs" text={scan.text} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </ToolPage>
  );
}
