"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Images, X } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ErrorNotice } from "@/components/tool/kit/display";
import { FileDropZone } from "@/components/tool/kit/files";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { Button as ShadcnButton } from "@/components/ui/button";
import { decodeGif } from "@/lib/media/gif";
import { buildZip, downloadBlob } from "@/lib/design/helpers";
import { formatBytes } from "@/lib/text/helpers";
import { useIncomingFiles } from "@/lib/use-files";

type Frame = { blob: Blob; url: string; delay: number };

export default function GifFrames() {
  const [file, setFile] = useState<File | null>(null);
  const [frames, setFrames] = useState<Frame[]>([]);
  const [dimensions, setDimensions] = useState<{ w: number; h: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const received = useRef(false);

  useIncomingFiles((files) => {
    if (!received.current && files[0]) {
      received.current = true;
      setFile(files[0]);
    }
  });

  useEffect(() => () => frames.forEach((frame) => URL.revokeObjectURL(frame.url)), [frames]);

  useEffect(() => {
    if (!file) return;
    let active = true;
    setBusy(true);
    setError(null);
    (async () => {
      const decoded = decodeGif(new Uint8Array(await file.arrayBuffer()));
      const canvas = document.createElement("canvas");
      canvas.width = decoded.width;
      canvas.height = decoded.height;
      const ctx = canvas.getContext("2d")!;
      const output: Frame[] = [];
      for (const frame of decoded.frames) {
        ctx.putImageData(new ImageData(frame.rgba as Uint8ClampedArray<ArrayBuffer>, decoded.width, decoded.height), 0, 0);
        const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => (value ? resolve(value) : reject(new Error("encode"))), "image/png"));
        output.push({ blob, url: URL.createObjectURL(blob), delay: frame.delay });
      }
      if (active) {
        setDimensions({ w: decoded.width, h: decoded.height });
        setFrames(output);
      }
    })()
      .catch(() => active && setError("This doesn't look like a valid GIF."))
      .finally(() => active && setBusy(false));
    return () => {
      active = false;
    };
  }, [file]);

  const total = frames.reduce((sum, frame) => sum + frame.delay, 0);

  useToolStatus(busy ? { text: "Decoding frames…", tone: "busy" } : frames.length ? `${frames.length} frames · ${(total / 1000).toFixed(2)}s · ${dimensions?.w} × ${dimensions?.h}` : "Drop an animated GIF");

  if (!file) {
    return (
      <ToolPage>
        <FileDropZone onFiles={(files) => setFile(files[0])} accept="image/gif" title="Drop an animated GIF" hint="Split it into individual PNG frames with timing information." icon={Images} />
      </ToolPage>
    );
  }

  return (
    <ToolPage wide>
      <ToolActions>
        <Button size="sm" variant="ghost" icon={X} onClick={() => (setFile(null), setFrames([]))}>
          Close
        </Button>
        <Button variant="primary" icon={Download} disabled={!frames.length} onClick={async () => downloadBlob(await buildZip(frames.map((frame, index) => ({ name: `${file.name.replace(/\.[^.]+$/, "")}-${String(index + 1).padStart(3, "0")}.png`, data: frame.blob }))), `${file.name.replace(/\.[^.]+$/, "")}-frames.zip`)}>
          Download {frames.length} frames
        </Button>
      </ToolActions>
      {error && <ErrorNotice error={{ title: "Couldn't read this GIF.", reason: error, action: "Try another file." }} />}
      {frames.length > 0 && (
        <>
          <div className="grid gap-3 sm:grid-cols-4">
            {(
              [
                ["Frames", String(frames.length)],
                ["Duration", `${(total / 1000).toFixed(2)}s`],
                ["Size", `${dimensions?.w} × ${dimensions?.h}`],
                ["File", formatBytes(file.size)],
              ] as [string, string][]
            ).map(([label, value]) => (
              <div className="card p-4" key={label}>
                <span className="label">{label}</span>
                <p className="mt-1 font-mono text-[20px] font-bold">{value}</p>
              </div>
            ))}
          </div>
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-8">
            {frames.slice(0, 400).map((frame, index) => (
              <li className="card overflow-hidden p-0" key={frame.url}>
                <ShadcnButton
                  type="button"
                  variant="ghost"
                  className="flex h-auto w-full flex-col items-stretch rounded-none p-0 font-normal"
                  onClick={() => downloadBlob(frame.blob, `${file.name.replace(/\.[^.]+$/, "")}-${String(index + 1).padStart(3, "0")}.png`)}
                  title="Download this frame"
                >
                  <img src={frame.url} alt={`Frame ${index + 1}`} className="checker aspect-square w-full object-contain" />
                  <span className="flex w-full justify-between border-t border-border px-2 py-1 font-mono text-2xs">
                    <b>{index + 1}</b>
                    <span>{frame.delay}ms</span>
                  </span>
                </ShadcnButton>
              </li>
            ))}
          </ul>
        </>
      )}
    </ToolPage>
  );
}
