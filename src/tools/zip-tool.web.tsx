"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { unzip } from "fflate";
import { Archive, Download, File as FileIcon, FolderDown, FolderOpen, FolderPlus, Lock, Plus, Search, Trash2, X } from "lucide-react";
import { Button, IconButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { Badge, ErrorNotice } from "@/components/tool/kit/display";
import { FileDropZone, useDropTarget, useFilePicker } from "@/components/tool/kit/files";
import { Field, Input } from "@/components/tool/kit/inputs";
import { ProgressCard, type Progress } from "@/components/tool/kit/progress";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Tabs } from "@/components/tool/kit/tabs";
import { toast } from "@/components/tool/kit/toast";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { cn } from "@/lib/utils";
import { Checkbox } from "@/components/ui/checkbox";
import { FileInput, FileInputTrigger } from "@/components/ui/file-input";
import { useIncomingFiles } from "@/lib/use-files";
import {
  COMMON_ERRORS,
  ZIP_METHODS,
  ZipFormatError,
  buildZip,
  describeError,
  downloadBlob,
  filesFromInput,
  formatBytes,
  formatPercent,
  readZipDirectory,
  sanitizeArchivePath,
  sanitizeFilename,
  type ErrorInfo,
  type PathedFile,
  type ZipEntry,
} from "@/lib/files/helpers";
import { detectFile } from "@/lib/files/detect";

type DirectoryPicker = { showDirectoryPicker?: (options?: { mode?: string }) => Promise<FileSystemDirectoryHandle> };

function unzipFile(file: File): Promise<Record<string, Uint8Array>> {
  return new Promise(async (resolve, reject) => {
    unzip(new Uint8Array(await file.arrayBuffer()), (error, data) => (error ? reject(error) : resolve(data)));
  });
}

async function saveToFolder(files: { name: string; bytes: Uint8Array }[]) {
  const picker = (window as unknown as DirectoryPicker).showDirectoryPicker;
  if (!picker) throw new Error("This browser can't save to a folder.");
  const root = await picker({ mode: "readwrite" });
  for (const file of files) {
    const parts = sanitizeArchivePath(file.name).split("/");
    let directory = root;
    for (const part of parts.slice(0, -1)) directory = await directory.getDirectoryHandle(part, { create: true });
    const handle = await directory.getFileHandle(parts[parts.length - 1], { create: true });
    const writable = await handle.createWritable();
    await writable.write(file.bytes.slice().buffer as ArrayBuffer);
    await writable.close();
  }
}

function ExtractView({ file, onClose }: { file: File; onClose: () => void }) {
  const [entries, setEntries] = useState<ZipEntry[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState("");
  const [error, setError] = useState<ErrorInfo | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [busy, setBusy] = useState(false);
  const canFolder = typeof window !== "undefined" && "showDirectoryPicker" in window;

  useEffect(() => {
    let active = true;
    setEntries(null);
    setError(null);
    file
      .arrayBuffer()
      .then((buffer) => {
        if (!active) return;
        const list = readZipDirectory(new Uint8Array(buffer));
        setEntries(list);
        setSelected(new Set(list.filter((entry) => !entry.isDirectory && !entry.encrypted).map((entry) => entry.name)));
      })
      .catch((cause) => active && setError(describeError(cause, { ...COMMON_ERRORS.zip, reason: cause instanceof ZipFormatError ? cause.message : COMMON_ERRORS.zip.reason })));
    return () => {
      active = false;
    };
  }, [file]);

  const files = useMemo(() => (entries ?? []).filter((entry) => !entry.isDirectory), [entries]);
  const visible = useMemo(() => files.filter((entry) => !filter || entry.name.toLowerCase().includes(filter.toLowerCase())), [files, filter]);
  const totalSize = files.reduce((sum, entry) => sum + entry.size, 0);
  const selectedSize = files.filter((entry) => selected.has(entry.name)).reduce((sum, entry) => sum + entry.size, 0);
  const encrypted = files.filter((entry) => entry.encrypted).length;
  const unsupported = files.filter((entry) => entry.method !== 0 && entry.method !== 8).length;
  const allVisible = visible.length > 0 && visible.every((entry) => selected.has(entry.name));

  useToolStatus(busy ? { text: "Extracting…", tone: "busy" } : entries ? `${files.length} files · ${formatBytes(totalSize)} uncompressed · ${selected.size} selected` : "Reading archive…");

  const extract = async (mode: "folder" | "zip" | "download") => {
    const names = [...selected];
    if (!names.length) return;
    setBusy(true);
    setError(null);
    setProgress({ done: 0, total: names.length });
    try {
      const data = await unzipFile(file);
      const picked = names.map((name) => ({ name, bytes: data[name] ?? data[`${name}/`] })).filter((entry) => entry.bytes);
      setProgress({ done: names.length, total: names.length });
      if (mode === "folder") {
        await saveToFolder(picked);
        toast(`Saved ${picked.length} file${picked.length === 1 ? "" : "s"} to the folder`);
      } else if (mode === "zip") {
        downloadBlob(await buildZip(picked.map((entry) => ({ name: entry.name, data: entry.bytes }))), `${file.name.replace(/\.zip$/i, "")}-selection.zip`);
      } else {
        for (const entry of picked.slice(0, 20)) {
          const buffer = entry.bytes.slice().buffer as ArrayBuffer;
          const detected = await detectFile(new File([buffer], entry.name));
          downloadBlob(new Blob([buffer], { type: detected.mime }), entry.name.split("/").pop() || "file");
        }
        if (picked.length > 20) toast("Only the first 20 files were downloaded. Use “Save to folder” or “Download as ZIP” for more.", "info", 5000);
      }
    } catch (cause) {
      setError(describeError(cause, { ...COMMON_ERRORS.zip, reason: (cause as Error)?.message || COMMON_ERRORS.zip.reason }));
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <ToolActions>
        <Button size="sm" variant="ghost" icon={X} onClick={onClose}>
          Close
        </Button>
        {canFolder && (
          <Button size="sm" icon={FolderDown} disabled={!selected.size || busy} onClick={() => extract("folder")}>
            Save to folder
          </Button>
        )}
        <Button size="sm" variant={canFolder ? "ghost" : "secondary"} icon={Archive} disabled={!selected.size || busy} onClick={() => extract("zip")}>
          As ZIP
        </Button>
        <Button variant="primary" icon={Download} disabled={!selected.size || busy} onClick={() => extract("download")}>
          Extract {selected.size ? `(${selected.size})` : ""}
        </Button>
      </ToolActions>
      <div className="flex flex-wrap items-center gap-3">
        <Archive className="size-4 text-muted" aria-hidden />
        <span className="font-medium">{file.name}</span>
        <span className="text-xs text-muted">
          {formatBytes(file.size)}
          {" compressed"}
          {totalSize > 0 && ` · ${formatBytes(totalSize)} uncompressed (${formatPercent(1 - file.size / totalSize)} saved)`}
        </span>
      </div>
      {error && <ErrorNotice error={error} onDismiss={() => setError(null)} />}
      {encrypted > 0 && (
        <p className="text-xs text-warning">
          {encrypted}
          {" encrypted file"}
          {encrypted === 1 ? "" : "s"}
          {" can't be extracted in the browser."}
        </p>
      )}
      {unsupported > 0 && (
        <p className="text-xs text-warning">
          {unsupported}
          {" file"}
          {unsupported === 1 ? " uses" : "s use"}
          {" a compression method browsers can't decode."}
        </p>
      )}
      {progress && <ProgressCard title="Extracting" progress={progress} />}
      {entries && (
        <>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted" aria-hidden />
              <Input aria-label="Filter files" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter by name" className="pl-7" />
            </div>
            <span className="text-xs text-muted">{formatBytes(selectedSize)} selected</span>
          </div>
          <div className="overflow-hidden rounded-[var(--r-lg)] border border-border">
            <table className="w-full text-sm">
              <thead className="bg-elevated text-left text-2xs tracking-wider text-muted uppercase">
                <tr>
                  <th className="w-8 px-3 py-2">
                    <Checkbox
                      aria-label="Select all"
                      checked={allVisible}
                      onCheckedChange={(checked) =>
                        setSelected((previous) => {
                          const next = new Set(previous);
                          visible.forEach((entry) => (checked && !entry.encrypted ? next.add(entry.name) : next.delete(entry.name)));
                          return next;
                        })
                      }
                    />
                  </th>
                  <th className="px-2 py-2 font-medium">Name</th>
                  <th className="px-2 py-2 text-right font-medium max-sm:hidden">Size</th>
                  <th className="px-2 py-2 text-right font-medium max-md:hidden">Compressed</th>
                  <th className="px-2 py-2 font-medium max-md:hidden">Method</th>
                  <th className="px-3 py-2 font-medium max-lg:hidden">Modified</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-subtle">
                {visible.slice(0, 2000).map((entry) => (
                  <tr className={cn("hover:bg-hover/50", selected.has(entry.name) && "bg-accent-muted/40")} key={entry.name}>
                    <td className="px-3 py-1.5">
                      <Checkbox
                        aria-label={`Select ${entry.name}`}
                        disabled={entry.encrypted}
                        checked={selected.has(entry.name)}
                        onCheckedChange={(checked) =>
                          setSelected((previous) => {
                            const next = new Set(previous);
                            if (checked) next.add(entry.name);
                            else next.delete(entry.name);
                            return next;
                          })
                        }
                      />
                    </td>
                    <td className="max-w-0 truncate px-2 py-1.5 font-mono text-xs">
                      <FileIcon className="mr-1.5 inline size-3 text-muted" aria-hidden />
                      <span className="text-muted">{entry.name.includes("/") ? entry.name.slice(0, entry.name.lastIndexOf("/") + 1) : ""}</span>
                      <span className="text-primary">{entry.name.split("/").pop()}</span>
                      {entry.encrypted && <Lock className="ml-1.5 inline size-3 text-warning" aria-label="Encrypted" />}
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono text-xs text-secondary tabular-nums max-sm:hidden">{formatBytes(entry.size)}</td>
                    <td className="px-2 py-1.5 text-right font-mono text-xs text-muted tabular-nums max-md:hidden">{formatBytes(entry.compressedSize)}</td>
                    <td className="px-2 py-1.5 text-xs text-muted max-md:hidden">{ZIP_METHODS[entry.method] ?? `#${entry.method}`}</td>
                    <td className="px-3 py-1.5 text-xs text-muted max-lg:hidden">{entry.modified ? entry.modified.toLocaleString() : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {visible.length > 2000 && (
              <p className="px-3 py-2 text-xs text-muted">
                Showing 2,000 of {visible.length.toLocaleString()} files. Use the filter to narrow down.
              </p>
            )}
            {visible.length === 0 && <p className="px-3 py-6 text-center text-sm text-muted">No files match.</p>}
          </div>
        </>
      )}
    </div>
  );
}

function CreateView({ initialFiles }: { initialFiles: PathedFile[] }) {
  const [entries, setEntries] = useState<PathedFile[]>(initialFiles);

  useEffect(() => {
    if (initialFiles.length) setEntries(initialFiles);
  }, [initialFiles]);
  const [name, setName] = useState("archive");
  const [level, setLevel] = useState("6");
  const [progress, setProgress] = useState<Progress | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ErrorInfo | null>(null);
  const { open, input } = useFilePicker({ multiple: true, onFiles: (files) => add(files.map((file) => ({ file, path: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name }))) });

  const add = (next: PathedFile[]) => setEntries((previous) => [...previous, ...next]);
  const total = entries.reduce((sum, entry) => sum + entry.file.size, 0);

  useToolStatus(busy ? { text: "Creating archive…", tone: "busy" } : `${entries.length} file${entries.length === 1 ? "" : "s"} · ${formatBytes(total)}`);

  const create = async () => {
    setBusy(true);
    setError(null);
    setProgress({ done: 0, total: entries.length });
    try {
      const blob = await buildZip(entries.map((entry) => ({ name: entry.path, data: entry.file })), Number(level));
      downloadBlob(blob, `${sanitizeFilename(name || "archive")}.zip`);
      toast(`Created ${formatBytes(blob.size)} archive`);
    } catch (cause) {
      setError(describeError(cause, { title: "The archive could not be created.", reason: "A file may have become unreadable, or the archive was too large for this tab's memory.", action: "Try fewer or smaller files." }));
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <ToolActions>
        <Button variant="primary" icon={Archive} disabled={!entries.length || busy} onClick={create}>
          Create ZIP
        </Button>
      </ToolActions>
      {input}
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Archive name">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} className="w-56" />}</Field>
        <Field label="Compression">
          <SegmentedControl
            label="Compression"
            value={level}
            onChange={setLevel}
            options={[
              { value: "0", label: "Store" },
              { value: "1", label: "Fast" },
              { value: "6", label: "Balanced" },
              { value: "9", label: "Smallest" },
            ]}
          />
        </Field>
        <div className="ml-auto flex gap-2">
          <Button icon={Plus} onClick={open}>
            Add files
          </Button>
          <FileInput
            directory
            multiple
            value={[]}
            onValueChange={(files) =>
              add(
                files.map((file) => ({
                  file,
                  path: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name,
                })),
              )
            }
          >
            <FileInputTrigger render={<Button icon={FolderPlus} />}>
              Add folder
            </FileInputTrigger>
          </FileInput>
        </div>
      </div>
      {error && <ErrorNotice error={error} onDismiss={() => setError(null)} />}
      {progress && <ProgressCard title="Creating archive" progress={progress} />}
      {entries.length === 0 ? (
        <FileDropZone onPathed={add} folders multiple title="Drop files or folders" hint="Folder structure is preserved inside the archive." icon={FolderOpen} />
      ) : (
        <ul className="divide-y divide-subtle overflow-hidden rounded-[var(--r-lg)] border border-border">
          {entries.slice(0, 1000).map((entry, index) => (
            <li className="flex items-center gap-3 px-3 py-1.5" key={`${entry.path}-${index}`}>
              <FileIcon className="size-3.5 shrink-0 text-muted" aria-hidden />
              <span className="min-w-0 flex-1 truncate font-mono text-xs text-primary">{entry.path}</span>
              <span className="font-mono text-2xs text-muted tabular-nums">{formatBytes(entry.file.size)}</span>
              <IconButton icon={Trash2} label={`Remove ${entry.path}`} size="xs" onClick={() => setEntries((previous) => previous.filter((_, i) => i !== index))} />
            </li>
          ))}
          {entries.length > 1000 && <li className="px-3 py-2 text-xs text-muted">and {entries.length - 1000} more…</li>}
        </ul>
      )}
    </div>
  );
}

export default function ZipTool({
  initial: initialProp,
  preset,
}: {
  initial?: { files?: File[] };
  preset?: Record<string, unknown>;
}) {
  const incomingInitial = initialProp?.files ?? [];
  const singleZip =
    incomingInitial.length === 1 && /\.zip$/i.test(incomingInitial[0].name) ? incomingInitial[0] : null;
  const [tab, setTab] = useState<"extract" | "create">(
    incomingInitial.length && !singleZip
      ? "create"
      : singleZip
        ? "extract"
        : preset?.tab === "create"
          ? "create"
          : "extract",
  );
  const [archive, setArchive] = useState<File | null>(singleZip);
  const [initial, setInitial] = useState<PathedFile[]>(() => (singleZip ? [] : filesFromInput(incomingInitial)));
  const { open, input } = useFilePicker({ accept: ".zip,application/zip", onFiles: (files) => setArchive(files[0]) });
  const { over, handlers } = useDropTarget((files) => {
    if (files[0]) {
      if (files.length === 1 && /\.zip$/i.test(files[0].name)) {
        setArchive(files[0]);
      } else {
        setInitial(filesFromInput(files));
        setTab("create");
      }
    }
  }, tab === "extract" && !archive);

  useIncomingFiles((files) => {
    if (files.length === 1 && /\.zip$/i.test(files[0].name)) {
      setArchive(files[0]);
      setTab("extract");
    } else {
      setInitial(filesFromInput(files));
      setTab("create");
    }
  });

  return (
    <ToolPage wide>
      <Tabs
        label="Mode"
        value={tab}
        onChange={setTab}
        className="border-b border-border"
        items={[
          { value: "extract", label: "Extract" },
          { value: "create", label: "Create" },
        ]}
      />
      {tab === "extract" &&
        (archive ? (
          <ExtractView file={archive} onClose={() => setArchive(null)} />
        ) : (
          <div
            {...handlers}
            className={cn(
              "flex flex-col items-center gap-3 rounded-lg border border-dashed py-16 text-center transition-colors",
              over ? "border-accent bg-accent-muted" : "border-strong",
            )}
          >
            {input}
            <Archive className="size-6 text-muted" strokeWidth={1.5} />
            <p className="text-md font-medium">Drop a ZIP archive</p>
            <p className="text-xs text-muted">Contents are listed instantly; only the files you choose are decompressed.</p>
            <Button onClick={open}>Choose a ZIP</Button>
            <Badge>Processed on-device</Badge>
          </div>
        ))}
      {tab === "create" && <CreateView initialFiles={initial} />}
    </ToolPage>
  );
}
