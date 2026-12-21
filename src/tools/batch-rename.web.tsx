"use client";

import { useMemo, useState } from "react";
import { Download, TextCursorInput, X } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { FileDropZone } from "@/components/tool/kit/files";
import { Field, Input } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { NumberInput } from "@/components/tool/kit/number-input";
import { PanelSection } from "@/components/tool/kit/panel";
import { ProgressBar } from "@/components/tool/kit/progress";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { toast } from "@/components/tool/kit/toast";
import { cn } from "@/lib/utils";
import { Button as ShadcnButton } from "@/components/ui/button";
import { useIncomingFiles } from "@/lib/use-files";
import { baseName, buildZip, downloadBlob, extName, formatBytes, sanitizeFilename, timestampSuffix } from "@/lib/files/helpers";

type Rules = {
  pattern: string;
  find: string;
  replace: string;
  regex: boolean;
  start: number;
  pad: number;
  caseMode: string;
  spaces: string;
};

function renameOne(file: File, index: number, rules: Rules): string {
  const ext = extName(file.name);
  let stem = baseName(file.name);
  if (rules.find) {
    try {
      stem = stem.replace(rules.regex ? RegExp(rules.find, "g") : RegExp(rules.find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g"), rules.replace);
    } catch {}
  }
  const number = String(rules.start + index).padStart(rules.pad, "0");
  const date = new Date(file.lastModified);
  const dateText = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  let name = rules.pattern
    .replace(/\{name\}/g, stem)
    .replace(/\{n\}/g, number)
    .replace(/\{date\}/g, dateText)
    .replace(/\{size\}/g, formatBytes(file.size).replace(/\s/g, ""))
    .replace(/\{ext\}/g, ext);
  if (rules.caseMode === "lower") name = name.toLowerCase();
  else if (rules.caseMode === "upper") name = name.toUpperCase();
  else if (rules.caseMode === "title") name = name.replace(/\b\p{L}/gu, (char) => char.toUpperCase());
  if (rules.spaces === "dash") name = name.replace(/\s+/g, "-");
  else if (rules.spaces === "underscore") name = name.replace(/\s+/g, "_");
  const suffix = rules.pattern.includes("{ext}") || !ext ? "" : `.${ext}`;
  return sanitizeFilename(name + suffix, `file-${number}`);
}

export default function BatchRename() {
  const [files, setFiles] = useState<File[]>([]);
  const [rules, setRules] = useState<Rules>({ pattern: "{name}", find: "", replace: "", regex: false, start: 1, pad: 2, caseMode: "keep", spaces: "keep" });
  const [order, setOrder] = useState("original");
  const [busy, setBusy] = useState(false);

  useIncomingFiles(setFiles);

  const ordered = useMemo(() => {
    const next = [...files];
    if (order === "name") next.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    else if (order === "date") next.sort((a, b) => a.lastModified - b.lastModified);
    else if (order === "size") next.sort((a, b) => a.size - b.size);
    return next;
  }, [files, order]);

  const names = useMemo(() => {
    const used = new Map<string, number>();
    return ordered.map((file, index) => {
      let name = renameOne(file, index, rules);
      const key = name.toLowerCase();
      const count = used.get(key) ?? 0;
      used.set(key, count + 1);
      if (count > 0) name = `${baseName(name)} (${count + 1})${extName(name) ? `.${extName(name)}` : ""}`;
      return name;
    });
  }, [ordered, rules]);

  const changed = names.filter((name, index) => name !== ordered[index].name).length;
  useToolStatus(files.length ? `${changed} of ${files.length} names change` : "Add files to rename");

  const update = (patch: Partial<Rules>) => setRules((previous) => ({ ...previous, ...patch }));

  const download = async () => {
    setBusy(true);
    try {
      const zip = await buildZip(ordered.map((file, index) => ({ name: names[index], data: file })));
      downloadBlob(zip, `renamed-${timestampSuffix()}.zip`);
      toast(`Packed ${files.length} renamed files`);
    } finally {
      setBusy(false);
    }
  };

  if (!files.length) {
    return (
      <div className="p-4 md:p-8">
        <FileDropZone
          onFiles={setFiles}
          folders
          multiple
          title="Drop files to rename"
          hint="Preview new names with patterns and numbering, then download them as a ZIP. Browsers can’t rename files on your disk directly."
          icon={TextCursorInput}
        />
      </div>
    );
  }

  const panel = (
    <>
      <PanelSection title="Pattern">
        <Field label="New name" hint="Tokens: {name} {n} {date} {size} {ext}">
          {(id) => <Input id={id} value={rules.pattern} onChange={(e) => update({ pattern: e.target.value })} className="font-mono" />}
        </Field>
        <div className="flex flex-wrap gap-1.5">
          {["{name}", "{n}-{name}", "photo-{n}", "{date}-{name}", "{name}-{size}"].map((pattern) => (
            <ShadcnButton
              type="button"
              variant="outline"
              size="xs"
              className="rounded-full font-mono text-2xs"
              onClick={() => update({ pattern })}
              key={pattern}
            >
              {pattern}
            </ShadcnButton>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Start number">{(id) => <NumberInput id={id} value={rules.start} min={0} onChange={(start) => update({ start: Math.max(0, start) })} />}</Field>
          <Field label="Digits">{(id) => <NumberInput id={id} value={rules.pad} min={1} max={8} onChange={(pad) => update({ pad: Math.min(8, Math.max(1, pad)) })} />}</Field>
        </div>
      </PanelSection>
      <PanelSection title="Find & replace in names">
        <Field label="Find">{(id) => <Input id={id} value={rules.find} onChange={(e) => update({ find: e.target.value })} className="font-mono" />}</Field>
        <Field label="Replace with">{(id) => <Input id={id} value={rules.replace} onChange={(e) => update({ replace: e.target.value })} className="font-mono" />}</Field>
        <Checkbox label="Regular expression" checked={rules.regex} onChange={(regex) => update({ regex })} />
      </PanelSection>
      <PanelSection title="Clean up">
        <SegmentedControl
          label="Case"
          size="xs"
          value={rules.caseMode}
          onChange={(caseMode) => update({ caseMode })}
          options={[
            { value: "keep", label: "Keep" },
            { value: "lower", label: "lower" },
            { value: "upper", label: "UPPER" },
            { value: "title", label: "Title" },
          ]}
        />
        <SegmentedControl
          label="Spaces"
          size="xs"
          value={rules.spaces}
          onChange={(spaces) => update({ spaces })}
          options={[
            { value: "keep", label: "Keep spaces" },
            { value: "dash", label: "→ -" },
            { value: "underscore", label: "→ _" },
          ]}
        />
      </PanelSection>
      <PanelSection title="Order">
        <SegmentedControl
          label="Number in order of"
          size="xs"
          value={order}
          onChange={setOrder}
          options={[
            { value: "original", label: "As added" },
            { value: "name", label: "Name" },
            { value: "date", label: "Date" },
            { value: "size", label: "Size" },
          ]}
        />
      </PanelSection>
    </>
  );

  return (
    <ToolLayout panel={panel} panelTitle="Rename rules">
      <ToolActions>
        <Button size="sm" variant="ghost" icon={X} onClick={() => setFiles([])}>
          Clear
        </Button>
        <Button variant="primary" icon={Download} onClick={download} loading={busy}>
          Download {files.length} as ZIP
        </Button>
      </ToolActions>
      <div className="flex flex-col gap-3 p-4">
        {busy && <ProgressBar value={null} label="Packing ZIP" />}
        <ol className="card divide-y divide-[var(--line-soft)] overflow-hidden p-0">
          {ordered.map((file, index) => (
            <li className="grid items-center gap-x-3 gap-y-0.5 px-4 py-2 text-[13px] sm:grid-cols-[minmax(0,1fr)_24px_minmax(0,1fr)]" key={`${file.name}-${index}`}>
              <span className="truncate text-secondary">{file.name}</span>
              <span className="text-secondary max-sm:hidden" aria-hidden>
                →
              </span>
              <span className={cn("truncate font-mono", names[index] !== file.name && "font-bold")}>{names[index]}</span>
            </li>
          ))}
        </ol>
      </div>
    </ToolLayout>
  );
}
