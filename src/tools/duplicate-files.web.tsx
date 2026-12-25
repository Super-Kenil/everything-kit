"use client";

import { useRef, useState } from "react";
import { CopyCheck, Download, X } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { FileDropZone } from "@/components/tool/kit/files";
import { ProgressCard, type Progress } from "@/components/tool/kit/progress";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { useIncomingFiles } from "@/lib/use-files";
import { downloadText, formatBytes, hashBytes } from "@/lib/files/helpers";

type Entry = { file: File; path: string };
type Group = { hash: string; size: number; files: Entry[] };

export default function DuplicateFiles() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const controller = useRef<AbortController | null>(null);

  const scan = async (next: Entry[]) => {
    setEntries(next);
    setGroups(null);
    const bySize = new Map<number, Entry[]>();
    for (const entry of next) {
      if (entry.file.size > 0) bySize.set(entry.file.size, [...(bySize.get(entry.file.size) ?? []), entry]);
    }
    const candidates = [...bySize.values()].filter((group) => group.length > 1).flat();
    if (!candidates.length) {
      setGroups([]);
      return;
    }
    controller.current = new AbortController();
    setProgress({ done: 0, total: candidates.length });
    try {
      const byHash = new Map<string, Entry[]>();
      let done = 0;
      for (const entry of candidates) {
        if (controller.current.signal.aborted) return;
        try {
          const hash = (await hashBytes("SHA-256", await entry.file.arrayBuffer())).hex;
          byHash.set(hash, [...(byHash.get(hash) ?? []), entry]);
        } catch {}
        done++;
        setProgress({ done, total: candidates.length });
      }
      setGroups(
        [...byHash]
          .filter(([, files]) => files.length > 1)
          .map(([hash, files]) => ({ hash, size: files[0].file.size, files }))
          .sort((a, b) => b.size * (b.files.length - 1) - a.size * (a.files.length - 1))
      );
    } finally {
      setProgress(null);
    }
  };

  useIncomingFiles((files) => void scan(files.map((file) => ({ file, path: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name }))));

  const reclaimable = groups?.reduce((sum, group) => sum + group.size * (group.files.length - 1), 0) ?? 0;

  useToolStatus(progress ? { text: progress.label ?? "Hashing…", tone: "busy" } : groups ? `${groups.length} duplicate groups · ${formatBytes(reclaimable)} reclaimable` : "Drop files or a folder");

  if (!entries.length) {
    return (
      <ToolPage>
        <FileDropZone
          onPathed={(files) => void scan(files)}
          folders
          multiple
          title="Drop a folder"
          hint="Finds files with identical contents using SHA-256, even when names differ. Browsers can't delete files on disk; you get a list to act on."
          icon={CopyCheck}
        />
      </ToolPage>
    );
  }

  return (
    <ToolPage wide>
      <ToolActions>
        <Button
          size="sm"
          variant="ghost"
          icon={X}
          onClick={() => {
            controller.current?.abort();
            setEntries([]);
            setGroups(null);
          }}
        >
          Clear
        </Button>
        {groups && groups.length > 0 && (
          <Button size="sm" icon={Download} onClick={() => downloadText(groups.map((group) => `# ${group.hash} (${formatBytes(group.size)})\n${group.files.map((file) => file.path).join("\n")}`).join("\n\n"), "duplicates.txt")}>
            Export list
          </Button>
        )}
      </ToolActions>
      {progress && <ProgressCard title="Hashing candidates" progress={progress} onCancel={() => controller.current?.abort()} className="max-w-none" />}
      {groups && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="card card-accent p-5">
              <span className="label">Reclaimable</span>
              <p className="mt-1 font-mono text-[32px] font-black">{formatBytes(reclaimable)}</p>
            </div>
            <div className="card p-5">
              <span className="label">Duplicate groups</span>
              <p className="mt-1 font-mono text-[32px] font-black">{groups.length}</p>
            </div>
            <div className="card p-5">
              <span className="label">Files scanned</span>
              <p className="mt-1 font-mono text-[32px] font-black">{entries.length.toLocaleString()}</p>
            </div>
          </div>
          {groups.length === 0 ? (
            <p className="card p-6 text-center text-[15px] font-semibold">No duplicates: every file is unique.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {groups.map((group) => (
                <li className="card p-4" key={group.hash}>
                  <div className="mb-2 flex flex-wrap items-baseline gap-x-3">
                    <b>
                      {group.files.length}
                      {" identical files · "}
                      {formatBytes(group.size)}
                      {" each"}
                    </b>
                    <code className="truncate font-mono text-2xs text-secondary">sha256:{group.hash.slice(0, 16)}…</code>
                  </div>
                  <ul className="flex flex-col gap-0.5 font-mono text-[12.5px]">
                    {group.files.map((entry) => (
                      <li className="truncate" key={entry.path}>
                        {entry.path}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </ToolPage>
  );
}
