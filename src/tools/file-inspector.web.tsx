"use client";

import { useEffect, useState, type ReactNode } from "react";
import { AlertTriangle, FileSearch, MapPin, X } from "lucide-react";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { KeyValue, Notice } from "@/components/tool/kit/display";
import { FileDropZone, useDropTarget } from "@/components/tool/kit/files";
import { useObjectUrl } from "@/components/tool/kit/hooks";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { useIncomingFiles } from "@/lib/use-files";
import { detectFile, sniffSignature, FILE_KIND_LABEL, type Detection } from "@/lib/files/detect";
import { extName, formatBytes, formatDate, formatNumber, hashBytes, readZipDirectory } from "@/lib/files/helpers";
import { readExif } from "@/lib/files/exif";
import { csvInfo, jsonStats, readFontMeta, svgInfo, textInfo, type TextInfo } from "@/lib/files/inspect";

const EXT_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  heic: "image/heic",
  bmp: "image/bmp",
  tif: "image/tiff",
  tiff: "image/tiff",
  pdf: "application/pdf",
  zip: "application/zip",
  ttf: "font/ttf",
  otf: "font/otf",
  woff: "font/woff",
  woff2: "font/woff2",
};

const EXT_KIND: Record<string, string> = {
  jpg: "image",
  jpeg: "image",
  png: "image",
  gif: "image",
  webp: "image",
  avif: "image",
  heic: "image",
  bmp: "image",
  tif: "image",
  tiff: "image",
  pdf: "pdf",
  zip: "zip",
  json: "json",
  csv: "csv",
  tsv: "csv",
  svg: "svg",
  md: "markdown",
  ttf: "font",
  otf: "font",
  woff: "font",
  woff2: "font",
};

async function countLines(file: File): Promise<number> {
  let newlines = 0;
  let last = 0;
  for (let offset = 0; offset < file.size; offset += 0x800000) {
    const chunk = new Uint8Array(await file.slice(offset, offset + 0x800000).arrayBuffer());
    for (const byte of chunk) if (byte === 10) newlines++;
    last = chunk[chunk.length - 1] ?? last;
  }
  return file.size && last !== 10 ? newlines + 1 : newlines;
}

async function imageMeta(file: File): Promise<{ meta: [string, string][]; gps: boolean; preview: boolean }> {
  const meta: [string, string][] = [];
  try {
    const bitmap = await createImageBitmap(file);
    meta.push(["Dimensions", `${bitmap.width} × ${bitmap.height} px`], ["Megapixels", ((bitmap.width * bitmap.height) / 1e6).toFixed(2)]);
    bitmap.close();
  } catch {
    meta.push(["Dimensions", "This browser can't decode this image format"]);
  }
  try {
    const exif = readExif(await file.arrayBuffer());
    const pairs: [string, string | undefined][] = [
      ["Camera", [exif.Make, exif.Model].filter(Boolean).join(" ") || undefined],
      ["Lens", exif.LensModel?.toString()],
      ["Taken", exif.DateTimeOriginal?.toString()],
      ["Exposure", exif.ExposureTime?.toString()],
      ["Aperture", exif.FNumber?.toString()],
      ["ISO", exif.ISO?.toString()],
      ["Focal length", exif.FocalLength?.toString()],
      ["Orientation", exif.Orientation?.toString()],
      ["Software", exif.Software?.toString()],
    ];
    for (const [key, value] of pairs) if (value) meta.push([key, value]);
    if (typeof exif.latitude === "number" && typeof exif.longitude === "number") {
      meta.push(["GPS location", `${exif.latitude.toFixed(6)}, ${exif.longitude.toFixed(6)}`]);
      return { meta, gps: true, preview: true };
    }
  } catch {}
  return { meta, gps: false, preview: true };
}

async function pdfMeta(file: File): Promise<[string, string][]> {
  const { PDFDocument } = await import("@cantoo/pdf-lib");
  const doc = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true, updateMetadata: false });
  const { width, height } = doc.getPage(0).getSize();
  const date = (value: Date | undefined) => (value ? value.toLocaleString() : undefined);
  const entries: [string, string | undefined][] = [
    ["Pages", doc.getPageCount().toString()],
    ["Page size", `${Math.round(width)} × ${Math.round(height)} pt (${((width / 72) * 25.4).toFixed(0)} × ${((height / 72) * 25.4).toFixed(0)} mm)`],
    ["Encrypted", doc.isEncrypted ? "Yes" : "No"],
    ["Title", doc.getTitle()],
    ["Author", doc.getAuthor()],
    ["Subject", doc.getSubject()],
    ["Keywords", doc.getKeywords()],
    ["Creator", doc.getCreator()],
    ["Producer", doc.getProducer()],
    ["Created", date(doc.getCreationDate())],
    ["Modified", date(doc.getModificationDate())],
  ];
  return entries.filter((entry): entry is [string, string] => Boolean(entry[1]));
}

async function zipMeta(file: File): Promise<[string, string][]> {
  const entries = readZipDirectory(new Uint8Array(await file.arrayBuffer()));
  const files = entries.filter((entry) => !entry.isDirectory);
  const size = files.reduce((sum, entry) => sum + entry.size, 0);
  return [
    ["Entries", `${files.length} files, ${entries.length - files.length} folders`],
    ["Uncompressed size", formatBytes(size)],
    ["Compression ratio", size ? `${((1 - file.size / size) * 100).toFixed(1)}% saved` : "-"],
    ["Encrypted entries", files.filter((entry) => entry.encrypted).length.toString()],
  ];
}

function MetaSection({ title, children, loading }: { title: string; children: ReactNode; loading?: boolean }) {
  return (
    <section className="card-flat p-3">
      <h2 className="mb-1.5 text-2xs font-medium tracking-wider text-muted uppercase">{title}</h2>
      {loading ? <p className="py-2 text-xs text-muted">Reading…</p> : children}
    </section>
  );
}

function MetaList({ items }: { items: [string, string | number | undefined][] }) {
  const visible = items.filter(([, value]) => value !== null && value !== undefined && value !== "");
  if (!visible.length) return <p className="py-1 text-xs text-muted">No additional metadata found.</p>;
  return (
    <dl>
      {visible.map(([key, value]) => (
        <KeyValue k={key} v={String(value)} key={key} />
      ))}
    </dl>
  );
}

function Details({ detected, onClose }: { detected: Detection; onClose: () => void }) {
  const file = detected.file;
  const [head, setHead] = useState<Uint8Array | null>(null);
  const [meta, setMeta] = useState<[string, string | undefined][] | null>(null);
  const [metaError, setMetaError] = useState<string | null>(null);
  const [text, setText] = useState<TextInfo | null>(null);
  const [sha, setSha] = useState<string | null>(null);
  const [hashing, setHashing] = useState(false);
  const [gps, setGps] = useState(false);
  const [preview, setPreview] = useState(false);
  const previewUrl = useObjectUrl(preview ? file : null);

  useEffect(() => {
    let active = true;
    setMeta(null);
    setMetaError(null);
    setText(null);
    setSha(null);
    setGps(false);
    setPreview(false);

    file
      .slice(0, 512)
      .arrayBuffer()
      .then((buffer) => active && setHead(new Uint8Array(buffer)));

    const loadMeta = async (): Promise<[string, string | undefined][]> => {
      switch (detected.kind) {
        case "image": {
          const result = await imageMeta(file);
          if (active) {
            setGps(result.gps);
            setPreview(result.preview);
          }
          return result.meta;
        }
        case "svg": {
          const info = svgInfo(await file.text());
          return [
            ["Width", info.width ?? "-"],
            ["Height", info.height ?? "-"],
            ["viewBox", info.viewBox ?? "-"],
            ["Elements", info.elements.toString()],
            ["Scripts", info.scripts.toString()],
            ["External references", info.externalRefs.toString()],
          ];
        }
        case "pdf":
          return pdfMeta(file);
        case "zip":
          return zipMeta(file);
        case "font": {
          const info = readFontMeta(await file.arrayBuffer());
          return [
            ["Family", info.family],
            ["Style", info.subfamily],
            ["Full name", info.fullName],
            ["Version", info.version],
            ["Glyphs", info.glyphCount?.toString()],
            ["Designer", info.designer ?? info.manufacturer],
          ];
        }
        case "json": {
          const stats = jsonStats(await file.text());
          return [
            ["Valid", "Yes"],
            ["Depth", stats.depth.toString()],
            ["Keys", `${formatNumber(stats.keys)} (${formatNumber(stats.uniqueKeys)} unique)`],
            ["Objects", formatNumber(stats.objects)],
            ["Arrays", formatNumber(stats.arrays)],
          ];
        }
        case "csv": {
          const info = csvInfo(await file.slice(0, 65536).text(), await countLines(file));
          const delimiter = ({ ",": "Comma", "\t": "Tab", ";": "Semicolon", "|": "Pipe" } as Record<string, string>)[info.delimiter] ?? info.delimiter;
          return [
            ["Rows (lines)", formatNumber(info.rows)],
            ["Columns", info.columns.toString()],
            ["Delimiter", delimiter],
            ["Header", info.header.slice(0, 12).join(", ")],
          ];
        }
        default:
          return [];
      }
    };

    loadMeta().then(
      (next) => active && setMeta(next),
      () => active && setMetaError(detected.kind === "pdf" ? "This PDF's structure could not be read. It may be damaged." : "Metadata for this file could not be read.")
    );

    if (["text", "json", "csv", "markdown", "sql", "svg"].includes(detected.kind)) {
      file
        .slice(0, 0x1000000)
        .arrayBuffer()
        .then((buffer) => active && setText(textInfo(new Uint8Array(buffer), file.size > 0x1000000)));
    }

    if (file.size <= 0x10000000) {
      setHashing(true);
      file
        .arrayBuffer()
        .then((buffer) => hashBytes("SHA-256", buffer))
        .then((result) => active && setSha(result.hex))
        .catch(() => {})
        .finally(() => active && setHashing(false));
    }

    return () => {
      active = false;
    };
  }, [detected, file]);

  const ext = extName(file.name);
  const expectedKind = EXT_KIND[ext];
  const signatureMime = head ? sniffSignature(head)?.mime : undefined;
  const mismatch = (expectedKind && expectedKind !== detected.kind && detected.kind !== "unknown") || (!!EXT_MIME[ext] && !!signatureMime && EXT_MIME[ext] !== signatureMime && !(ext === "ttf" && signatureMime.startsWith("font/")));

  useToolStatus(`${file.name} · ${detected.format} · ${formatBytes(file.size)}`);

  const rows = head
    ? Array.from({ length: Math.ceil(head.length / 16) }, (_, index) => {
        const slice = head.subarray(index * 16, index * 16 + 16);
        return {
          offset: (index * 16).toString(16).padStart(8, "0"),
          hex: Array.from(slice, (byte) => byte.toString(16).padStart(2, "0")).join(" "),
          ascii: Array.from(slice, (byte) => (byte >= 32 && byte < 127 ? String.fromCharCode(byte) : "·")).join(""),
        };
      })
    : [];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <FileSearch className="size-4 text-muted" aria-hidden />
        <h2 className="min-w-0 truncate text-md font-medium">{file.name}</h2>
        <Button size="xs" variant="ghost" icon={X} className="ml-auto" onClick={onClose}>
          Close
        </Button>
      </div>
      {mismatch && (
        <Notice tone="warning" title="Extension doesn't match contents">
          The name ends in .{ext}
          {", but the file's signature says it is "}
          {detected.format}. It may have been renamed.
        </Notice>
      )}
      {gps && (
        <Notice tone="warning" title="This photo contains a GPS location">
          <span className="inline-flex items-center gap-1">
            <MapPin className="size-3" />
            Sharing it may reveal where it was taken. Re-exporting it with the Image Converter removes metadata.
          </span>
        </Notice>
      )}
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="flex flex-col gap-3">
          <MetaSection title="File">
            <dl>
              <KeyValue k="Name" v={file.name} />
              <KeyValue k="Size" v={`${formatBytes(file.size)} (${file.size.toLocaleString()} bytes)`} />
              <KeyValue k="Type" v={`${FILE_KIND_LABEL[detected.kind]} · ${detected.format}`} />
              <KeyValue k="MIME" v={file.type ? (file.type === detected.mime ? file.type : `${file.type} (reported) · ${detected.mime} (detected)`) : `${detected.mime} (detected)`} mono />
              <KeyValue k="Last modified" v={file.lastModified ? formatDate(file.lastModified) : "-"} />
              <KeyValue
                k="SHA-256"
                v={
                  sha ? (
                    <span className="flex items-start gap-1 font-mono text-2xs break-all">
                      {sha} <CopyButton iconOnly size="xs" label="Copy SHA-256" text={sha} />
                    </span>
                  ) : hashing ? (
                    "Computing…"
                  ) : (
                    "Skipped for files over 256 MB"
                  )
                }
              />
            </dl>
          </MetaSection>
          {text && (
            <MetaSection title="Text">
              <dl>
                <KeyValue k="Encoding" v={text.encoding} />
                <KeyValue k="Line endings" v={text.lineEndings} />
                <KeyValue k="Lines" v={`${formatNumber(text.lines)}${text.sampled ? " (first 16 MB)" : ""}`} />
                <KeyValue k="Characters" v={formatNumber(text.characters)} />
              </dl>
            </MetaSection>
          )}
          {detected.kind !== "unknown" && !["text", "markdown", "sql"].includes(detected.kind) && (
            <MetaSection title={FILE_KIND_LABEL[detected.kind]} loading={!meta && !metaError}>
              {metaError ? (
                <p className="flex items-center gap-1.5 text-xs text-warning">
                  <AlertTriangle className="size-3.5" /> {metaError}
                </p>
              ) : (
                meta && <MetaList items={meta} />
              )}
            </MetaSection>
          )}
        </div>
        <div className="flex flex-col gap-3">
          {previewUrl && (
            <MetaSection title="Preview">
              <img src={previewUrl} alt={`Preview of ${file.name}`} className="checker max-h-72 w-full rounded-md object-contain" />
            </MetaSection>
          )}
          <MetaSection title="First 512 bytes">
            {head ? (
              <div className="overflow-x-auto">
                <table className="font-mono text-[11px] leading-[17px]">
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.offset}>
                        <td className="pr-3 text-disabled select-none">{row.offset}</td>
                        <td className="pr-3 whitespace-pre text-secondary">{row.hex}</td>
                        <td className="whitespace-pre text-muted">{row.ascii}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-muted">Reading…</p>
            )}
          </MetaSection>
        </div>
      </div>
    </div>
  );
}

export default function FileInspector({ initial }: { initial?: { files?: File[] } }) {
  const [detected, setDetected] = useState<Detection | null>(null);
  const inspect = async (file: File) => setDetected(await detectFile(file));
  const { over, handlers } = useDropTarget((files) => files[0] && void inspect(files[0]));

  useIncomingFiles((files) => files[0] && void inspect(files[0]));
  useEffect(() => {
    const f = initial?.files?.[0];
    if (f) void inspect(f);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);

  return (
    <div {...handlers} className={over ? "h-full ring-2 ring-accent ring-inset" : "h-full"}>
      <ToolPage wide>
        {detected ? (
          <Details detected={detected} onClose={() => setDetected(null)} />
        ) : (
          <FileDropZone onFiles={(files) => void inspect(files[0])} title="Drop any file to inspect" hint="Signature, MIME, hashes, EXIF, PDF and archive metadata — privacy-first inspection" icon={FileSearch} />
        )}
      </ToolPage>
    </div>
  );
}
