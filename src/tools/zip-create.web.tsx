"use client";

import { useState } from "react";
import { zip, type Zippable } from "fflate";
import { FilePlus, FolderPlus, Loader2, Package, Trash2 } from "lucide-react";
import { FileDrop, Row, Section, Seg, Workspace } from "@/components/tool/kit";
import { Button } from "@/components/ui/button";
import { FileInput, FileInputTrigger } from "@/components/ui/file-input";
import { Input } from "@/components/ui/input";
import { useIncomingFiles } from "@/lib/use-files";
import { download } from "@/lib/files";
import { formatBytes } from "@/lib/store";

type Entry = { id: string; path: string; file: File };

export default function ZipCreate() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [name, setName] = useState("archive");
  const [level, setLevel] = useState<0 | 6 | 9>(6);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ size: number } | null>(null);

  const add = (files: File[]) => {
    setResult(null);
    setEntries((p) => [...p, ...files.map((f) => ({ id: crypto.randomUUID(), path: (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name, file: f }))]);
  };
  useIncomingFiles(add);

  const total = entries.reduce((a, e) => a + e.file.size, 0);

  const build = async () => {
    setBusy(true);
    const tree: Zippable = {};
    const used = new Set<string>();
    for (const e of entries) {
      let p = e.path.replace(/^\/+/, "");
      let i = 1;
      while (used.has(p)) p = e.path.replace(/(\.[^./]+)?$/, ` (${i++})$1`);
      used.add(p);
      tree[p] = [new Uint8Array(await e.file.arrayBuffer()), { level, mtime: new Date(e.file.lastModified || Date.now()) }];
    }
    zip(tree, { level }, (err, data) => {
      setBusy(false);
      if (err) return;
      setResult({ size: data.length });
      download(new Blob([data.buffer as ArrayBuffer], { type: "application/zip" }), `${name || "archive"}.zip`);
    });
  };

  if (!entries.length)
    return (
      <Workspace status="Add files or a folder to zip">
        <div className="grid-paper flex min-h-[440px] flex-col items-center justify-center gap-4 p-6">
          <FileDrop compact onFiles={add} multiple title="Drop files to zip" hint="Any type, any size your device can hold" cat="files" />
          <FileInput directory multiple value={[]} onValueChange={(files) => add(files)}>
            <FileInputTrigger render={<Button variant="outline" />}>
              <FolderPlus className="size-4" aria-hidden="true" /> Add a folder instead
            </FileInputTrigger>
          </FileInput>
        </div>
      </Workspace>
    );

  return (
    <Workspace
      status={result ? `ZIP created · ${formatBytes(result.size)} (${total ? Math.round((1 - result.size / total) * 100) : 0}% smaller)` : `${entries.length} files · ${formatBytes(total)}`}
      side={
        <>
          <Section title="Archive">
            <Row label="File name">
              <div className="flex h-9 items-center rounded-md border border-input bg-background pr-3 shadow-xs focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50">
                <Input
                  aria-label="Archive name"
                  value={name}
                  onValueChange={setName}
                  className="h-full min-w-0 flex-1 border-0 bg-transparent px-3 text-[13px] shadow-none focus-visible:ring-0 dark:bg-transparent md:text-[13px]"
                />
                <span className="font-mono text-[12px] text-muted">.zip</span>
              </div>
            </Row>
            <div className="text-[12.5px] font-bold">Compression</div>
            <Seg value={level} onChange={setLevel} options={[[0, "Store"], [6, "Normal"], [9, "Max"]] as const} />
            <Button size="lg" disabled={busy} onClick={build}>
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Package className="size-4" aria-hidden="true" />} Create ZIP
            </Button>
          </Section>
          <Section title="Totals">
            <dl className="grid grid-cols-2 gap-y-1 text-[13px]">
              <dt className="text-muted">Files</dt>
              <dd className="text-right font-bold">{entries.length}</dd>
              <dt className="text-muted">Original size</dt>
              <dd className="text-right font-bold">{formatBytes(total)}</dd>
              {result && (
                <>
                  <dt className="text-muted">ZIP size</dt>
                  <dd className="text-right font-bold">{formatBytes(result.size)}</dd>
                </>
              )}
            </dl>
          </Section>
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-2 border-b border-border bg-paper px-3 py-2">
        <FileInput multiple value={[]} onValueChange={(files) => add(files)}>
          <FileInputTrigger render={<Button variant="outline" size="sm" />}>
            <FilePlus className="size-3.5" aria-hidden="true" /> Add files
          </FileInputTrigger>
        </FileInput>
        <FileInput directory multiple value={[]} onValueChange={(files) => add(files)}>
          <FileInputTrigger render={<Button variant="outline" size="sm" />}>
            <FolderPlus className="size-3.5" aria-hidden="true" /> Add folder
          </FileInputTrigger>
        </FileInput>
        <Button variant="outline" size="sm" className="ml-auto" onClick={() => setEntries([])}>
          Clear
        </Button>
      </div>
      <ul className="divide-y divide-border p-2">
        {entries.map((e) => (
          <li key={e.id} className="flex items-center gap-3 px-2 py-1.5">
            <Input
              value={e.path}
              onValueChange={(next) => setEntries((p) => p.map((x) => (x.id === e.id ? { ...x, path: next } : x)))}
              className="h-7 min-w-0 flex-1 border-transparent bg-transparent px-2 py-1 font-mono text-[12.5px] shadow-none focus-visible:bg-field md:text-[12.5px]"
              aria-label="Path inside ZIP"
            />
            <span className="w-20 text-right font-mono text-[11.5px] text-muted">{formatBytes(e.file.size)}</span>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => setEntries((p) => p.filter((x) => x.id !== e.id))}
              aria-label="Remove"
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
            </Button>
          </li>
        ))}
      </ul>
    </Workspace>
  );
}
