"use client";

import { useEffect, useRef, useState } from "react";
import { PDFDocument, PDFName } from "@cantoo/pdf-lib";
import { Download, FileSearch, ShieldCheck, X } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { Badge, Notice } from "@/components/tool/kit/display";
import { FileDropZone } from "@/components/tool/kit/files";
import { Input } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { baseName, download } from "@/lib/files";
import { formatBytes } from "@/lib/store";
import { pdfBlob } from "@/lib/pdf";
import { presetString, type ToolPreset } from "@/lib/design/helpers";

const loadForMetadata = async (buf: ArrayBuffer) => {
  const probe = await PDFDocument.load(buf, { ignoreEncryption: true, updateMetadata: false });
  if (!probe.isEncrypted) return probe;
  let decrypted;
  try {
    decrypted = await PDFDocument.load(buf, { password: "", updateMetadata: false });
  } catch {
    throw new Error("This PDF is password protected. Unlock it first.");
  }
  const clean = await PDFDocument.create({ updateMetadata: false });
  (await clean.copyPages(decrypted, decrypted.getPageIndices())).forEach((p) => clean.addPage(p));
  return clean;
};

const KNOWN_INFO = new Set(["Title", "Author", "Subject", "Keywords", "Creator", "Producer", "CreationDate", "ModDate", "Trapped"]);

type InfoDict = { entries(): IterableIterator<[PDFName, { toString(): string }]>; delete(key: PDFName): boolean };
const infoDict = (doc: PDFDocument) => (doc as unknown as { getInfoDict(): InfoDict }).getInfoDict();

type Meta = {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  producer: string;
  creationDate: string;
  modDate: string;
  custom: [string, string][];
  hasXmp: boolean;
  version: string;
  pageCount: number;
};

async function readMeta(file: File): Promise<Meta> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  const info = infoDict(doc);
  const custom: [string, string][] = [];
  for (const [key, value] of info.entries()) {
    const name = key.asString().replace(/^\//, "");
    if (KNOWN_INFO.has(name)) continue;
    custom.push([name, value.toString().replace(/^\(|\)$/g, "")]);
  }
  const xmp = new TextDecoder("latin1").decode(bytes).match(/<x:xmpmeta|<\?xpacket/);
  const header = new TextDecoder("latin1").decode(bytes.slice(0, 1024)).match(/%PDF-(\d\.\d)/);
  return {
    title: doc.getTitle() ?? "",
    author: doc.getAuthor() ?? "",
    subject: doc.getSubject() ?? "",
    keywords: (doc.getKeywords() ?? "").split(",").map((k) => k.trim()).filter(Boolean).join(", "),
    creator: doc.getCreator() ?? "",
    producer: doc.getProducer() ?? "",
    creationDate: doc.getCreationDate()?.toLocaleString() ?? "",
    modDate: doc.getModificationDate()?.toLocaleString() ?? "",
    custom,
    hasXmp: !!xmp,
    version: header?.[1] ?? "?",
    pageCount: doc.getPageCount(),
  };
}

async function writeMeta(file: File, edit: Partial<Meta> | null): Promise<Uint8Array> {
  const doc = await loadForMetadata(await file.arrayBuffer());
  const info = infoDict(doc);
  if (edit) {
    doc.setTitle(edit.title ?? "");
    doc.setAuthor(edit.author ?? "");
    doc.setSubject(edit.subject ?? "");
    doc.setKeywords((edit.keywords ?? "").split(",").map((k) => k.trim()).filter(Boolean));
    doc.setCreator(edit.creator ?? "");
    doc.setProducer(edit.producer ?? "");
  }
  for (const [key] of [...info.entries()]) {
    const name = key.asString().replace(/^\//, "");
    if (!edit || !KNOWN_INFO.has(name)) info.delete(key);
  }
  doc.catalog.delete(PDFName.of("Metadata"));
  return doc.save({ useObjectStreams: true });
}

export default function PdfInspector({ initial, preset }: { initial?: { files?: File[] }; preset?: ToolPreset }) {
  const [file, setFile] = useState<File | null>(null);
  const [view, setView] = useState<"meta" | "strip">(() => presetString(preset, "view", ["meta", "strip"] as const) ?? "meta");
  const [meta, setMeta] = useState<Meta | null>(null);
  const [edit, setEdit] = useState<Partial<Meta> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const loaded = useRef(false);

  useEffect(() => {
    if (!loaded.current && initial?.files?.[0]) {
      loaded.current = true;
      setFile(initial.files[0]);
    }
  }, [initial]);

  useEffect(() => {
    if (!file) return;
    setMeta(null);
    setEdit(null);
    setError(null);
    readMeta(file).then(
      (value) => {
        setMeta(value);
        setEdit({ title: value.title, author: value.author, subject: value.subject, keywords: value.keywords, creator: value.creator, producer: value.producer });
      },
      (e) => setError((e as Error).message || "This PDF couldn't be read.")
    );
  }, [file]);

  useToolStatus(meta ? `PDF ${meta.version} · ${meta.pageCount} pages · ${formatBytes(file?.size ?? 0)}` : file ? { text: "Reading…", tone: "busy" } : "Open a PDF");

  const save = async (strip: boolean) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const bytes = await writeMeta(file, strip ? null : edit);
      download(pdfBlob(bytes), `${baseName(file.name)}${strip ? "-clean" : ""}.pdf`);
    } catch (e) {
      setError((e as Error).message || "Could not export this PDF.");
    } finally {
      setBusy(false);
    }
  };

  if (!file)
    return (
      <ToolPage>
        <FileDropZone onFiles={(files) => setFile(files[0])} accept=".pdf,application/pdf" title="Drop a PDF" hint="View, edit or remove title, author, software and XMP metadata." icon={view === "strip" ? ShieldCheck : FileSearch} />
      </ToolPage>
    );

  const fields = meta
    ? ([
        ["title", "Title"],
        ["author", "Author"],
        ["subject", "Subject"],
        ["keywords", "Keywords (comma-separated)"],
        ["creator", "Creator (app that made the original)"],
        ["producer", "Producer (app that wrote the PDF)"],
      ] as const)
    : [];
  const count = meta ? [meta.title, meta.author, meta.subject, meta.keywords, meta.creator, meta.producer].filter(Boolean).length + meta.custom.length + (meta.hasXmp ? 1 : 0) : 0;

  return (
    <ToolPage wide>
      <ToolActions>
        <Button size="sm" variant="ghost" icon={X} onClick={() => setFile(null)}>
          Close
        </Button>
      </ToolActions>
      <div className="flex flex-wrap items-center gap-3">
        <p className="min-w-0 flex-1 truncate font-semibold">{file.name}</p>
        <SegmentedControl label="View" value={view} onChange={setView} options={[{ value: "meta", label: "Metadata" }, { value: "strip", label: "Remove metadata" }]} />
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {view === "meta" && meta && edit && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <section className="card flex flex-col gap-3 p-5">
            {fields.map(([key, label]) => (
              <label className="flex flex-col gap-1 text-xs font-semibold" key={key}>
                {label}
                <Input value={(edit[key] as string) ?? ""} onChange={(e) => setEdit({ ...edit, [key]: e.target.value })} />
              </label>
            ))}
            <Button variant="primary" icon={Download} onClick={() => void save(false)} loading={busy} className="self-start">
              Save PDF with this metadata
            </Button>
          </section>
          <section className="card p-5 text-sm">
            <h2 className="label mb-3">Document</h2>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
              <dt className="text-secondary">Created</dt>
              <dd className="font-mono">{meta.creationDate || "-"}</dd>
              <dt className="text-secondary">Modified</dt>
              <dd className="font-mono">{meta.modDate || "-"}</dd>
              <dt className="text-secondary">PDF version</dt>
              <dd className="font-mono">{meta.version}</dd>
              <dt className="text-secondary">Pages</dt>
              <dd className="font-mono">{meta.pageCount}</dd>
              <dt className="text-secondary">XMP metadata</dt>
              <dd>{meta.hasXmp ? "Present" : "None"}</dd>
              {meta.custom.map(([key, value]) => (
                <div className="contents" key={key}>
                  <dt className="text-secondary">{key}</dt>
                  <dd className="font-mono break-all">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      )}
      {view === "strip" && meta && (
        <section className="card flex flex-col items-start gap-4 p-6">
          <p className="text-[22px] font-black uppercase">{count ? `${count} metadata field${count === 1 ? "" : "s"} found` : "No metadata found"}</p>
          <ul className="flex flex-wrap gap-2">
            {(
              [
                ["Title", meta.title],
                ["Author", meta.author],
                ["Subject", meta.subject],
                ["Keywords", meta.keywords],
                ["Creator app", meta.creator],
                ["Producer app", meta.producer],
              ] as const
            )
              .filter(([, value]) => value)
              .map(([label, value]) => (
                <li key={label}>
                  <Badge>
                    <b>{label}:</b> <span className="max-w-[260px] truncate">{value}</span>
                  </Badge>
                </li>
              ))}
            {meta.hasXmp && (
              <li>
                <Badge>XMP packet</Badge>
              </li>
            )}
            {meta.custom.map(([key]) => (
              <li key={key}>
                <Badge>{key}</Badge>
              </li>
            ))}
          </ul>
          <Button variant="primary" icon={ShieldCheck} onClick={() => void save(true)} loading={busy}>
            Remove all & download
          </Button>
          <p className="text-xs text-secondary">Clears the document info dictionary and XMP metadata. Page content is unchanged. Text inside pages (like a name in a footer) is not metadata and isn't removed.</p>
        </section>
      )}
    </ToolPage>
  );
}
