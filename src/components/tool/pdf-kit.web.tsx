"use client";

import { useEffect, useRef, useState } from "react";
import { Eraser } from "lucide-react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { Button } from "@/components/tool/kit/buttons";
import { ColorInput } from "@/components/tool/kit/color-input";
import { Dialog } from "@/components/tool/kit/dialog";
import { type ErrorInfo } from "@/components/tool/kit/display";
import { Input } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { openPdf } from "@/lib/pdf/render";
import { pdfErrorInfo, pdfOps } from "@/lib/pdf/ops";

export function useSinglePdf(incoming?: { files?: File[] }) {
  const [file, setFile] = useState<File | null>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [error, setError] = useState<ErrorInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const activeDoc = useRef<PDFDocumentProxy | null>(null);
  const consumed = useRef(false);

  const open = async (nextFile: File) => {
    setLoading(true);
    setError(null);
    try {
      const opened = await openPdf(nextFile);
      activeDoc.current?.loadingTask.destroy();
      activeDoc.current = opened;
      setDoc(opened);
      setFile(nextFile);
    } catch (err) {
      setError(pdfErrorInfo(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!consumed.current && incoming?.files?.[0]) {
      consumed.current = true;
      void open(incoming.files[0]);
    }
  }, [incoming]);

  useEffect(() => () => void activeDoc.current?.loadingTask.destroy(), []);

  return {
    file,
    doc,
    error,
    setError,
    loading,
    open,
    close: () => {
      activeDoc.current?.loadingTask.destroy();
      activeDoc.current = null;
      setDoc(null);
      setFile(null);
    },
    pageCount: doc?.numPages ?? 0,
  };
}

export function usePdfFile(incoming?: { files?: File[] }) {
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState(0);
  const [error, setError] = useState<ErrorInfo | null>(null);
  const consumed = useRef(false);

  useEffect(() => {
    if (!consumed.current && incoming?.files?.[0]) {
      consumed.current = true;
      setFile(incoming.files[0]);
    }
  }, [incoming]);

  useEffect(() => {
    if (!file) return;
    setError(null);
    pdfOps.call<{ pageCount: number }>("info", { file }).then(
      (res) => setPages(res.pageCount),
      (err) => {
        setError(pdfErrorInfo(err));
        setFile(null);
      }
    );
  }, [file]);

  return {
    file,
    setFile,
    pages,
    error,
    setError,
    reset: () => {
      setFile(null);
      setPages(0);
    },
  };
}

export function SignaturePad({
  open,
  onClose,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  onDone: (blob: Blob, aspect: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<"draw" | "type">("draw");
  const [color, setColor] = useState("#1a2b6d");
  const [typedName, setTypedName] = useState("");
  const [empty, setEmpty] = useState(true);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);

  const clearCanvas = () => {
    const c = canvasRef.current;
    if (!c) return;
    c.getContext("2d")?.clearRect(0, 0, c.width, c.height);
    setEmpty(true);
  };

  useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => {
      const c = canvasRef.current;
      if (!c) return;
      const dpr = window.devicePixelRatio || 1;
      c.width = c.clientWidth * dpr;
      c.height = c.clientHeight * dpr;
      setEmpty(true);
    });
  }, [open, mode]);

  useEffect(() => {
    if (mode !== "type") return;
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    if (!typedName) {
      setEmpty(true);
      return;
    }
    const fontSize = 0.42 * c.height;
    ctx.font = `italic ${fontSize}px "Snell Roundhand", "Segoe Script", "Brush Script MT", "Bradley Hand", cursive`;
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(typedName, c.width / 2, c.height / 2, 0.92 * c.width);
    setEmpty(false);
  }, [typedName, color, mode]);

  const toCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    return { x: (e.clientX - rect.left) * dpr, y: (e.clientY - rect.top) * dpr };
  };

  const commitSignature = async () => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const { data, width, height } = ctx.getImageData(0, 0, c.width, c.height);
    let minX = width;
    let minY = height;
    let maxX = 0;
    let maxY = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (data[(y * width + x) * 4 + 3] > 8) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX <= minX || maxY <= minY) return;
    const cropW = maxX - minX + 12;
    const cropH = maxY - minY + 12;
    const trimmed = document.createElement("canvas");
    trimmed.width = cropW;
    trimmed.height = cropH;
    trimmed.getContext("2d")!.drawImage(c, minX - 6, minY - 6, cropW, cropH, 0, 0, cropW, cropH);
    const blob = await new Promise<Blob | null>((res) => trimmed.toBlob(res, "image/png"));
    if (blob) onDone(blob, cropW / cropH);
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Add signature"
      className="w-[min(94vw,560px)]"
      footer={
        <>
          <Button
            variant="ghost"
            icon={Eraser}
            onClick={() => {
              clearCanvas();
              setTypedName("");
            }}
            className="mr-auto"
          >
            Clear
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={empty} onClick={commitSignature}>
            Place signature
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 p-4">
        <div className="flex items-center gap-3">
          <SegmentedControl
            label="Signature mode"
            value={mode}
            onChange={(v) => {
              setMode(v);
              clearCanvas();
            }}
            options={[
              { value: "draw", label: "Draw" },
              { value: "type", label: "Type" },
            ]}
          />
          <ColorInput label="Ink color" value={color} onChange={setColor} className="w-40" />
        </div>
        {mode === "type" && (
          <Input
            aria-label="Type your name"
            value={typedName}
            onChange={(e) => setTypedName(e.target.value)}
            placeholder="Type your name"
            autoFocus
          />
        )}
        <canvas
          ref={canvasRef}
          className="h-44 w-full touch-none rounded-md border border-default bg-white"
          aria-label="Signature drawing area"
          onPointerDown={(e) => {
            if (mode !== "draw") return;
            e.currentTarget.setPointerCapture(e.pointerId);
            lastPtRef.current = toCanvasCoords(e);
          }}
          onPointerMove={(e) => {
            if (mode !== "draw" || !lastPtRef.current || !canvasRef.current) return;
            const nextPt = toCanvasCoords(e);
            const ctx = canvasRef.current.getContext("2d")!;
            ctx.strokeStyle = color;
            ctx.lineWidth = 2.6 * (window.devicePixelRatio || 1) * (e.pressure ? 0.6 + 0.8 * e.pressure : 1);
            ctx.lineCap = "round";
            ctx.lineJoin = "round";
            ctx.beginPath();
            ctx.moveTo(lastPtRef.current.x, lastPtRef.current.y);
            ctx.lineTo(nextPt.x, nextPt.y);
            ctx.stroke();
            lastPtRef.current = nextPt;
            setEmpty(false);
          }}
          onPointerUp={() => {
            lastPtRef.current = null;
          }}
        />
      </div>
    </Dialog>
  );
}
