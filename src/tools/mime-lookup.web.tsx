"use client";

import { useMemo, useState } from "react";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { MiniTable } from "@/components/tool/kit/display";
import { useDropTarget, useFilePicker } from "@/components/tool/kit/files";
import { Input } from "@/components/tool/kit/inputs";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { detectFile } from "@/lib/files/detect";
import { MIME_TYPES } from "@/lib/files/mime";

type Dropped = { name: string; browser: string; detected: string; format: string };

export default function MimeLookup() {
  const [query, setQuery] = useState("");
  const [dropped, setDropped] = useState<Dropped | null>(null);
  const inspect = async (files: File[]) => {
    if (!files[0]) return;
    const detected = await detectFile(files[0]);
    setDropped({ name: files[0].name, browser: files[0].type || "(none)", detected: detected.mime, format: detected.format });
  };
  const { over, handlers } = useDropTarget((files) => void inspect(files));
  const { open, input } = useFilePicker({ onFiles: (files) => void inspect(files) });

  const results = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^\./, "");
    return MIME_TYPES.filter((entry) => !q || entry.ext.startsWith(q) || entry.mime.includes(q) || entry.name.toLowerCase().includes(q));
  }, [query]);

  useToolStatus(`${results.length} of ${MIME_TYPES.length} types`);

  return (
    <div {...handlers} className={over ? "h-full ring-4 ring-[var(--cat)] ring-inset" : "h-full"}>
      <ToolPage>
        <Input
          aria-label="Search by extension or MIME type"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder=".webp, application/json, spreadsheet…"
          className="h-12 text-[16px]"
          autoFocus
        />
        <div className="card flex items-center gap-3 p-4 text-sm">
          {dropped ? (
            <div className="grid flex-1 gap-1 sm:grid-cols-3">
              <span>
                <span className="label block">File</span>
                {dropped.name}
              </span>
              <span>
                <span className="label block">Browser says</span>
                <code className="font-mono">{dropped.browser}</code>
              </span>
              <span>
                <span className="label block">Contents look like</span>
                <code className="font-mono">{dropped.detected}</code>
                {" ("}
                {dropped.format})
              </span>
            </div>
          ) : (
            <span className="flex flex-wrap items-center gap-3 text-secondary">
              <span className="flex-1">Drop any file here to see its MIME type, detected from its contents, not just the name.</span>
              {input}
              <Button size="sm" onClick={open}>
                Choose a file
              </Button>
            </span>
          )}
        </div>
        <MiniTable
          caption="MIME types"
          columns={["Extension", "MIME type", "Description", ""]}
          rows={results.map((entry) => [
            <span className="font-mono font-bold" key="e">
              .{entry.ext}
            </span>,
            <code className="font-mono break-all" key="m">
              {entry.mime}
            </code>,
            entry.name,
            <CopyButton iconOnly size="xs" text={entry.mime} label={`Copy ${entry.mime}`} key="c" />,
          ])}
          maxHeight={9999}
        />
      </ToolPage>
    </div>
  );
}
