"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Download, MapPin, ScanEye, ShieldCheck, X } from "lucide-react";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { Badge, Notice } from "@/components/tool/kit/display";
import { FileDropZone } from "@/components/tool/kit/files";
import { useObjectUrl } from "@/components/tool/kit/hooks";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { Accordion, AccordionHeader, AccordionItem, AccordionPanel, AccordionTrigger } from "@/components/ui/accordion";
import { presetFlag, type ToolPreset } from "@/lib/design/helpers";
import { downloadBlob, buildZip } from "@/lib/design/helpers";
import { formatBytes } from "@/lib/store";
import { readExif, type ExifData } from "@/lib/files/exif";
import { UnsupportedFormatError, stripMetadata } from "@/lib/files/metadata";

const GROUPS: { title: string; keys: string[] }[] = [
  { title: "Camera", keys: ["Make", "Model", "LensModel"] },
  { title: "Exposure", keys: ["ExposureTime", "FNumber", "ISO", "FocalLength"] },
  { title: "Date & time", keys: ["DateTimeOriginal", "DateTime"] },
  { title: "Location", keys: ["latitude", "longitude"] },
  { title: "Software & author", keys: ["Software"] },
  { title: "Image", keys: ["Orientation"] },
];

const show = (value: unknown): string =>
  typeof value === "number" ? (Number.isInteger(value) ? String(value) : value.toFixed(value < 1 ? 4 : 2)) : Array.isArray(value) ? value.map(show).join(", ") : String(value);

type Dimensions = { w: number; h: number } | null;

async function dimensionsOf(file: File): Promise<Dimensions> {
  try {
    const bitmap = await createImageBitmap(file);
    const size = { w: bitmap.width, h: bitmap.height };
    bitmap.close();
    return size;
  } catch {
    return null;
  }
}

type Cleaned = { file: File; blob: Blob | null; removed: string[]; lossless: boolean; error?: string };

async function cleanImage(file: File): Promise<Cleaned> {
  try {
    const result = stripMetadata(new Uint8Array(await file.arrayBuffer()));
    return { file, blob: new Blob([result.bytes as BlobPart], { type: file.type || `image/${result.format}` }), removed: result.removed, lossless: true };
  } catch (e) {
    if (!(e instanceof UnsupportedFormatError)) return { file, blob: null, removed: [], lossless: true, error: "The file structure couldn't be read." };
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
      bitmap.close();
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      return blob ? { file, blob, removed: ["All metadata (re-encoded as PNG)"], lossless: false } : { file, blob: null, removed: [], lossless: false, error: "Couldn't re-encode this image." };
    } catch {
      return { file, blob: null, removed: [], lossless: false, error: "This browser can't decode this format." };
    }
  }
}

const extension = (name: string) => name.match(/\.[^.]+$/)?.[0] ?? "";
const stem = (name: string) => name.replace(/\.[^.]+$/, "");

function Viewer({ file, onClose, strip }: { file: File; onClose: () => void; strip: boolean }) {
  const url = useObjectUrl(file);
  const [exif, setExif] = useState<ExifData | undefined>(undefined);
  const [size, setSize] = useState<Dimensions>(null);

  useEffect(() => {
    setExif(undefined);
    void file.arrayBuffer().then((buffer) => setExif(readExif(buffer)));
    void dimensionsOf(file).then(setSize);
  }, [file]);

  const hasGps = typeof exif?.latitude === "number" && typeof exif?.longitude === "number";
  const known = new Set(GROUPS.flatMap((g) => g.keys));
  const others = exif ? Object.entries(exif).filter(([key, value]) => !known.has(key) && value !== undefined && typeof value !== "object") : [];
  const total = exif ? Object.keys(exif).length : 0;

  useToolStatus(exif === undefined ? { text: "Reading metadata…", tone: "busy" } : `${total} metadata fields${hasGps ? " · contains GPS location" : ""}`);

  const remove = async () => {
    const cleaned = await cleanImage(file);
    if (!cleaned.blob) return;
    downloadBlob(cleaned.blob, `${stem(file.name)}-clean.${cleaned.lossless ? extension(file.name).slice(1) || "jpg" : "png"}`);
  };

  return (
    <ToolPage wide>
      <ToolActions>
        <Button size="sm" variant="ghost" icon={X} onClick={onClose}>
          Close
        </Button>
        <Button variant={strip ? "primary" : "secondary"} icon={ShieldCheck} onClick={() => void remove()}>
          Remove metadata & download
        </Button>
      </ToolActions>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="flex flex-col gap-3">
          {url && <img src={url} alt={file.name} className="card checker max-h-[340px] w-full object-contain p-0" />}
          <div className="grid grid-cols-2 gap-3">
            <div className="card p-4">
              <span className="label">Dimensions</span>
              <p className="mt-1 font-mono text-[20px] font-bold">{size ? `${size.w} × ${size.h}` : "-"}</p>
              <p className="text-xs text-secondary">{size ? `${((size.w * size.h) / 1e6).toFixed(1)} MP` : ""}</p>
            </div>
            <div className="card p-4">
              <span className="label">File</span>
              <p className="mt-1 font-mono text-[20px] font-bold">{formatBytes(file.size)}</p>
              <p className="truncate text-xs text-secondary">{file.type || "unknown type"}</p>
            </div>
          </div>
        </div>
        <div className="flex flex-col gap-3">
          {hasGps && (
            <div className="card flex items-start gap-3 border-danger p-4" role="alert">
              <MapPin className="mt-0.5 size-5 shrink-0 text-danger" />
              <div className="min-w-0 flex-1">
                <p className="font-bold">This photo reveals where it was taken</p>
                <p className="font-mono text-sm">
                  {(exif!.latitude as number).toFixed(6)}, {(exif!.longitude as number).toFixed(6)}
                </p>
                <p className="mt-1 text-xs text-secondary">Remove metadata before sharing to strip the location.</p>
              </div>
              <CopyButton iconOnly size="xs" text={`${exif!.latitude}, ${exif!.longitude}`} label="Copy coordinates" />
            </div>
          )}
          {exif === undefined ? (
            <p className="card p-4 text-sm text-secondary">Reading metadata…</p>
          ) : total ? (
            <>
              {GROUPS.map((group) => {
                const rows = group.keys.filter((key) => exif[key] !== undefined).map((key) => [key, show(exif[key])] as const);
                return rows.length ? (
                  <section className="card p-4" key={group.title}>
                    <h2 className="label mb-2">{group.title}</h2>
                    <dl className="grid gap-x-6 gap-y-1 text-[13px] sm:grid-cols-[180px_1fr]">
                      {rows.map(([key, value]) => (
                        <div className="contents" key={key}>
                          <dt className="text-secondary">{key.replace(/([a-z])([A-Z])/g, "$1 $2")}</dt>
                          <dd className="font-mono break-all">{value}</dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                ) : null;
              })}
              {others.length > 0 && (
                <Accordion>
                  <AccordionItem value="others" className="card border-b-0 px-4">
                    <AccordionHeader>
                      <AccordionTrigger className="label py-3">Other fields ({others.length})</AccordionTrigger>
                    </AccordionHeader>
                    <AccordionPanel className="pt-1 pb-3">
                      <dl className="grid gap-x-6 gap-y-1 text-[12px] sm:grid-cols-[180px_1fr]">
                        {others.map(([key, value]) => (
                          <div className="contents" key={key}>
                            <dt className="text-secondary">{key}</dt>
                            <dd className="font-mono break-all">{show(value)}</dd>
                          </div>
                        ))}
                      </dl>
                    </AccordionPanel>
                  </AccordionItem>
                </Accordion>
              )}
            </>
          ) : (
            <div className="card card-accent flex items-start gap-3 p-5" data-cat="files">
              <ShieldCheck className="mt-0.5 size-6 shrink-0" strokeWidth={2.5} />
              <div>
                <p className="text-base font-semibold text-foreground">No personal metadata found</p>
                <p className="mt-1 text-sm text-muted-foreground">No camera, location, date, software or author information is embedded in this image.</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </ToolPage>
  );
}

function Batch({ files, onClose }: { files: File[]; onClose: () => void }) {
  const [cleaned, setCleaned] = useState<Cleaned[]>([]);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const out: Cleaned[] = [];
      for (const file of files) {
        out.push(await cleanImage(file));
        if (alive) setCleaned([...out]);
      }
    })();
    return () => {
      alive = false;
    };
  }, [files]);

  const ready = cleaned.filter((c) => c.blob);
  const saved = ready.reduce((n, c) => n + (c.file.size - c.blob!.size), 0);

  useToolStatus(cleaned.length < files.length ? { text: `Cleaning ${cleaned.length + 1} of ${files.length}…`, tone: "busy" } : `${ready.length} cleaned · ${formatBytes(Math.max(0, saved))} of metadata removed`);

  const downloadAll = async () => {
    if (ready.length === 1) return downloadBlob(ready[0].blob!, `${stem(ready[0].file.name)}-clean${ready[0].lossless ? extension(ready[0].file.name) : ".png"}`);
    downloadBlob(await buildZip(ready.map((c) => ({ name: `${stem(c.file.name)}${c.lossless ? extension(c.file.name) : ".png"}`, data: c.blob! }))), "clean-images.zip");
  };

  return (
    <ToolPage>
      <ToolActions>
        <Button size="sm" variant="ghost" icon={X} onClick={onClose}>
          Clear
        </Button>
        <Button variant="primary" icon={Download} disabled={!ready.length || cleaned.length < files.length} onClick={() => void downloadAll()}>
          Download {ready.length > 1 ? `${ready.length} as ZIP` : ""}
        </Button>
      </ToolActions>
      <ul className="flex flex-col gap-2">
        {files.map((file, i) => {
          const entry = cleaned[i];
          return (
            <li className="card flex items-center gap-3 px-4 py-3" key={`${file.name}-${i}`}>
              {entry?.error ? <AlertTriangle className="size-4 shrink-0 text-danger" /> : <ShieldCheck className={entry ? "size-4 shrink-0 text-success" : "size-4 shrink-0 text-secondary"} />}
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">{file.name}</span>
              <span className="max-w-[45%] truncate text-xs text-secondary">{entry ? (entry.error ?? (entry.removed.length ? `Removed ${entry.removed.join(", ")}` : "No metadata found")) : "Working…"}</span>
              {entry?.lossless === false && entry.blob && <Badge className="text-2xs">re-encoded</Badge>}
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-secondary">JPEG, PNG and WebP are cleaned losslessly, image data isn't touched. Other formats are re-encoded as PNG.</p>
    </ToolPage>
  );
}

export default function ImageMetadata({ initial, preset }: { initial?: { files?: File[] }; preset?: ToolPreset }) {
  const strip = presetFlag(preset, "strip");
  const [files, setFiles] = useState<File[]>([]);
  const loaded = useRef(false);

  useEffect(() => {
    if (!loaded.current && initial?.files?.length) {
      loaded.current = true;
      setFiles(initial.files.filter((f) => f.type.startsWith("image/") || /\.(heic|avif)$/i.test(f.name)));
    }
  }, [initial]);

  const title = useMemo(() => (strip ? "Drop photos to clean" : "Drop a photo"), [strip]);

  if (files.length) return strip || files.length > 1 ? <Batch files={files} onClose={() => setFiles([])} /> : <Viewer file={files[0]} onClose={() => setFiles([])} strip={strip} />;

  return (
    <ToolPage>
      <FileDropZone
        onFiles={setFiles}
        multiple={strip}
        accept="image/*,.heic,.avif"
        title={title}
        hint={strip ? "Removes EXIF, XMP, C2PA, GPS, camera and editing data without re-compressing your photos." : "See camera settings, dates, software and whether the photo contains its GPS location."}
        icon={strip ? ShieldCheck : ScanEye}
      />
      {!strip && <Notice>JPEG, PNG and WebP can be cleaned losslessly; other formats are re-encoded as PNG.</Notice>}
    </ToolPage>
  );
}
