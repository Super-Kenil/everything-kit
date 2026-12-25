"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Images, X } from "lucide-react";
import { Button, IconButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ErrorNotice, Notice, type ErrorInfo } from "@/components/tool/kit/display";
import { FileDropZone } from "@/components/tool/kit/files";
import { useObjectUrl } from "@/components/tool/kit/hooks";
import { ProgressCard } from "@/components/tool/kit/progress";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { baseName } from "@/lib/files";
import { buildZip, downloadBlob, formatBytes } from "@/lib/files/helpers";
import { pdfErrorInfo, pdfOps } from "@/lib/pdf/ops";
import { isAbortError } from "@/lib/workers/client";

interface ExtractedImage {
  name: string;
  blob: Blob;
  width: number;
  height: number;
}

function ImageTile({ img }: { img: ExtractedImage }) {
  const url = useObjectUrl(img.blob);
  const canPreview = img.blob.type !== "image/jp2";
  return (
    <li className="card flex flex-col overflow-hidden p-0">
      <div className="checker flex aspect-square items-center justify-center border-b border-border">
        {canPreview && url ? (
          <img src={url} alt={img.name} className="max-h-full max-w-full object-contain" />
        ) : (
          <span className="font-mono text-xs">JPEG 2000</span>
        )}
      </div>
      <div className="flex items-center gap-2 px-3 py-2 text-xs">
        <span className="min-w-0 flex-1">
          <b className="block truncate">{img.name}</b>
          <span className="text-secondary">
            {img.width}×{img.height} · {formatBytes(img.blob.size)}
          </span>
        </span>
        <IconButton icon={Download} label={`Download ${img.name}`} size="xs" onClick={() => downloadBlob(img.blob, img.name)} />
      </div>
    </li>
  );
}

export default function PdfImagesTool({ initial }: { initial?: { files?: File[] } }) {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<{ images: ExtractedImage[]; skipped: number } | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number; label?: string } | null>(null);
  const [error, setError] = useState<ErrorInfo | null>(null);
  const ctrlRef = useRef<AbortController | null>(null);
  const initRef = useRef(false);

  useEffect(() => {
    if (!initRef.current && initial?.files?.[0]) {
      initRef.current = true;
      setFile(initial.files[0]);
    }
  }, [initial]);

  useEffect(() => {
    if (!file) return;
    ctrlRef.current = new AbortController();
    setResult(null);
    setError(null);
    setProgress({ done: 0, total: 1, label: "Reading PDF…" });
    pdfOps
      .call<{ images: ExtractedImage[]; skipped: number }>(
        "extractImages",
        { file },
        { signal: ctrlRef.current.signal, onProgress: setProgress },
      )
      .then(setResult, (err) => {
        if (!isAbortError(err)) setError(pdfErrorInfo(err));
      })
      .finally(() => setProgress(null));
    return () => ctrlRef.current?.abort();
  }, [file]);

  useToolStatus(
    progress
      ? { text: progress.label ?? "Extracting…", tone: "busy" }
      : result
        ? `${result.images.length} images extracted${result.skipped ? ` · ${result.skipped} skipped` : ""}`
        : "Open a PDF",
  );

  if (!file) {
    return (
      <ToolPage>
        <FileDropZone
          onFiles={(files) => setFile(files[0] ?? null)}
          accept=".pdf,application/pdf"
          title="Drop a PDF"
          hint="Saves the photos and graphics embedded in the document at their original resolution."
          icon={Images}
        />
      </ToolPage>
    );
  }

  return (
    <ToolPage wide>
      <ToolActions>
        <Button size="sm" variant="ghost" icon={X} onClick={() => setFile(null)}>
          Close
        </Button>
        <Button
          variant="primary"
          icon={Download}
          disabled={!result?.images.length}
          onClick={async () => {
            if (!result) return;
            const zip = await buildZip(result.images.map((item) => ({ name: item.name, data: item.blob })));
            downloadBlob(zip, `${baseName(file.name)}-images.zip`);
          }}
        >
          Download all as ZIP
        </Button>
      </ToolActions>
      {progress && (
        <ProgressCard
          title="Extracting images"
          progress={progress}
          onCancel={() => ctrlRef.current?.abort()}
          className="max-w-none"
        />
      )}
      {error && <ErrorNotice error={error} />}
      {result && result.images.length === 0 && (
        <p className="card p-6 text-center font-semibold">No extractable images in this PDF.</p>
      )}
      {result && result.skipped > 0 && (
        <Notice tone="info">
          {result.skipped} image{result.skipped === 1 ? " uses" : "s use"} an encoding this tool can't export yet (such
          as CMYK, 1-bit or JBIG2). Use PDF to Images to render pages instead.
        </Notice>
      )}
      {result && result.images.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {result.images.map((img) => (
            <ImageTile key={img.name} img={img} />
          ))}
        </ul>
      )}
    </ToolPage>
  );
}
