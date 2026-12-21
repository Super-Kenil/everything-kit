"use client";

import { useMemo, useState } from "react";
import { HardDrive, X } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { MiniTable } from "@/components/tool/kit/display";
import { FileDropZone } from "@/components/tool/kit/files";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { useIncomingFiles } from "@/lib/use-files";
import { formatBytes } from "@/lib/text/helpers";
import { formatPercent } from "@/lib/design/helpers";
import { typeGroup } from "@/lib/files/helpers";
import type { ToolPreset } from "@/lib/design/helpers";

const COLORS = ["#4D6FFF", "#FF6B5E", "#B8F34A", "#B8A7FF", "#FFD84D", "#FF8FC7", "#5CE1A3", "#FF9F43", "#46D4E6", "#E35BFF"];

type Entry = { file: File; path: string };
type View = "largest" | "types" | "folders";

export default function FileSizeAnalyzer({ preset }: { preset?: ToolPreset }) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [view, setView] = useState<View>(preset?.view === "types" ? "types" : preset?.view === "folders" ? "folders" : "largest");

  useIncomingFiles((files) => {
    setEntries(files.map((file) => ({ file, path: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name })));
  });

  const total = entries.reduce((sum, entry) => sum + entry.file.size, 0);

  const groups = useMemo(() => {
    const map = new Map<string, { size: number; count: number }>();
    const keyOf = (entry: Entry) =>
      view === "folders" ? (entry.path.includes("/") ? entry.path.split("/").slice(0, Math.min(2, entry.path.split("/").length - 1)).join("/") : "(top level)") : typeGroup(entry.file);
    for (const entry of entries) {
      const key = keyOf(entry);
      const group = map.get(key) ?? { size: 0, count: 0 };
      group.size += entry.file.size;
      group.count++;
      map.set(key, group);
    }
    return [...map].sort((a, b) => b[1].size - a[1].size);
  }, [entries, view]);

  const largest = useMemo(() => [...entries].sort((a, b) => b.file.size - a.file.size).slice(0, 200), [entries]);

  useToolStatus(entries.length ? `${entries.length.toLocaleString()} files · ${formatBytes(total)}` : "Drop files or a folder");

  if (!entries.length) {
    return (
      <ToolPage>
        <FileDropZone
          onPathed={setEntries}
          folders
          multiple
          title="Drop a folder"
          hint="See which files and file types take up the most space. Files are only measured, never read or uploaded."
          icon={HardDrive}
        />
      </ToolPage>
    );
  }

  return (
    <ToolPage wide>
      <ToolActions>
        <Button size="sm" variant="ghost" icon={X} onClick={() => setEntries([])}>
          Clear
        </Button>
      </ToolActions>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="card card-accent p-5">
          <span className="label">Total size</span>
          <p className="mt-1 font-mono text-[34px] font-black">{formatBytes(total)}</p>
        </div>
        <div className="card p-5">
          <span className="label">Files</span>
          <p className="mt-1 font-mono text-[34px] font-black">{entries.length.toLocaleString()}</p>
        </div>
        <div className="card p-5">
          <span className="label">Largest file</span>
          <p className="mt-1 truncate font-mono text-[20px] font-bold">{formatBytes(largest[0]?.file.size ?? 0)}</p>
          <p className="truncate text-xs text-secondary">{largest[0]?.path}</p>
        </div>
      </div>
      <SegmentedControl
        label="Group by"
        value={view}
        onChange={setView}
        options={[
          { value: "largest", label: "Largest files" },
          { value: "types", label: "By type" },
          { value: "folders", label: "By folder" },
        ]}
      />
      {view === "largest" ? (
        <MiniTable
          caption="Largest files"
          columns={["File", "Size", "Share"]}
          numeric={[1, 2]}
          rows={largest.map((entry) => [
            <span className="font-mono text-xs break-all" key="p">
              {entry.path}
            </span>,
            formatBytes(entry.file.size),
            formatPercent(total ? entry.file.size / total : 0),
          ])}
          maxHeight={560}
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="card flex flex-col gap-2 p-5" aria-hidden>
            <div className="flex h-10 overflow-hidden border border-border">
              {groups.map(([name, group], index) => (
                <div
                  title={`${name}: ${formatBytes(group.size)}`}
                  style={{ width: `${(group.size / (total || 1)) * 100}%`, background: COLORS[index % COLORS.length] }}
                  className="border-r border-border last:border-r-0"
                  key={name}
                />
              ))}
            </div>
            <ul className="mt-2 flex flex-col gap-1.5 text-sm">
              {groups.slice(0, 12).map(([name, group], index) => (
                <li className="flex items-center gap-2" key={name}>
                  <span className="size-3 shrink-0 border border-border" style={{ background: COLORS[index % COLORS.length] }} />
                  <span className="min-w-0 flex-1 truncate">{name}</span>
                  <span className="font-mono text-xs tabular-nums">{formatBytes(group.size)}</span>
                </li>
              ))}
            </ul>
          </div>
          <MiniTable
            caption="Groups"
            columns={[view === "types" ? "Type" : "Folder", "Files", "Size", "Share"]}
            numeric={[1, 2, 3]}
            rows={groups.map(([name, group]) => [name, group.count.toLocaleString(), formatBytes(group.size), formatPercent(total ? group.size / total : 0)])}
          />
        </div>
      )}
    </ToolPage>
  );
}
