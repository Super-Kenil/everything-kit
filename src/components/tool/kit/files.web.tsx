"use client";

import type React from "react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowDownToLine, Upload } from "lucide-react";
import { Badge as ShadcnBadge } from "@/components/ui/badge";
import { FileInput, createFileInputController } from "@/components/ui/file-input";
import { filesFromClipboardEvent } from "@/lib/design/helpers";
import { filesFromDataTransfer, filesFromInput, type PathedFile } from "@/lib/files/helpers";
import { useIncomingFiles } from "@/lib/use-files";
import { cn } from "@/lib/utils";
import { Button, Kbd } from "./buttons";
import { toast } from "./toast";

export function useTextHandoff(onText: (text: string, file?: File) => void): void;
export function useTextHandoff(
  initial: { files?: File[]; text?: string } | undefined,
  onText: (text: string, file?: File) => void,
): void;
export function useTextHandoff(
  arg1: ((text: string, file?: File) => void) | { files?: File[]; text?: string } | undefined,
  arg2?: (text: string, file?: File) => void,
) {
  const onText = typeof arg1 === "function" ? arg1 : arg2;
  const initial = typeof arg1 === "function" ? undefined : arg1;
  const callbackRef = useRef(onText);
  callbackRef.current = onText;
  const handledRef = useRef(false);

  useEffect(() => {
    if (handledRef.current || !initial) return;
    handledRef.current = true;
    if (typeof initial.text === "string" && initial.text.length > 0) {
      callbackRef.current?.(initial.text);
      return;
    }
    const f = initial.files?.[0];
    if (f) {
      void readTextFile(f).then((text) => {
        if (text !== null) callbackRef.current?.(text, f);
      });
    }
  }, [initial]);

  useIncomingFiles(async (files) => {
    const file = files[0];
    if (!file) return;
    const text = await readTextFile(file);
    if (text !== null) callbackRef.current?.(text, file);
  });
}

export async function readTextFile(file: File): Promise<string | null> {
  const bytes = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
  if (bytes.includes(0)) {
    toast(`“${file.name}” looks like a binary file, not text`, "error", 3200);
    return null;
  }
  return file.text();
}

export function useFilePicker({
  accept,
  multiple,
  directory,
  onFiles,
}: {
  accept?: string;
  multiple?: boolean;
  directory?: boolean;
  onFiles: (files: File[]) => void;
}) {
  const [controller] = useState(() => createFileInputController());
  const onFilesRef = useRef(onFiles);
  onFilesRef.current = onFiles;
  const open = useCallback(() => controller.open(), [controller]);
  const input = (
    <FileInput
      controller={controller}
      accept={accept}
      multiple={multiple}
      directory={directory}
      onValueChange={(files, details) => {
        if (files.length && details.reason !== "imperative") {
          onFilesRef.current(files);
          queueMicrotask(() => controller.clear());
        }
      }}
    />
  );
  return { open, input };
}

function hasFiles(e: React.DragEvent): boolean {
  return Array.from(e.dataTransfer?.types ?? []).includes("Files");
}

export function useDropTarget(onFiles: (files: File[]) => void, enabled = true, onPathed?: (files: PathedFile[]) => void) {
  const [over, setOver] = useState(false);
  const depth = useRef(0);
  return {
    over,
    handlers: enabled
      ? {
          onDragEnter: (e: React.DragEvent) => {
            if (!hasFiles(e)) return;
            e.preventDefault();
            depth.current++;
            setOver(true);
          },
          onDragOver: (e: React.DragEvent) => {
            if (!hasFiles(e)) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = "copy";
          },
          onDragLeave: () => {
            depth.current = Math.max(0, depth.current - 1);
            if (depth.current === 0) setOver(false);
          },
          onDrop: (e: React.DragEvent) => {
            if (!hasFiles(e)) return;
            e.preventDefault();
            depth.current = 0;
            setOver(false);
            if (onPathed) {
              void filesFromDataTransfer(e.dataTransfer).then((files) => files.length && onPathed(files));
              return;
            }
            const files = Array.from(e.dataTransfer.files);
            if (files.length) onFiles(files);
          },
        }
      : {},
  };
}

export function usePasteFiles(
  onFiles: (files: File[]) => void,
  enabled = true,
  onText?: (text: string) => void
) {
  const ref = useRef(onFiles);
  const textRef = useRef(onText);
  ref.current = onFiles;
  textRef.current = onText;
  useEffect(() => {
    if (!enabled) return;
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
      ) {
        return;
      }
      const files = filesFromClipboardEvent(e);
      if (files.length) {
        e.preventDefault();
        ref.current(files);
        return;
      }
      if (textRef.current) {
        const text = e.clipboardData?.getData("text/plain");
        if (text) {
          e.preventDefault();
          textRef.current(text);
        }
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [enabled]);
}

export function FileDropZone({
  onFiles,
  onPathed,
  folders,
  accept,
  multiple,
  title = "Drop a file here",
  hint,
  icon: Icon = Upload,
  className,
  children,
  compact,
  paste = true,
  chooseLabel,
}: {
  onFiles?: (files: File[]) => void;
  onPathed?: (files: PathedFile[]) => void;
  folders?: boolean;
  accept?: string;
  multiple?: boolean;
  title?: string;
  hint?: string;
  icon?: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  className?: string;
  children?: ReactNode;
  compact?: boolean;
  paste?: boolean;
  chooseLabel?: string;
}) {
  const pathed = onPathed ?? (folders && onFiles ? (entries: PathedFile[]) => onFiles(entries.map((entry) => entry.file)) : undefined);
  const { open: openFolder, input: folderPicker } = useFilePicker({
    multiple: true,
    directory: true,
    onFiles: (files) => {
      const entries = filesFromInput(files);
      if (entries.length) pathed?.(entries);
    },
  });
  const handleFiles =
    onFiles ??
    ((files: File[]) => pathed?.(files.map((file) => ({ file, path: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name }))));
  const { open, input } = useFilePicker({ accept, multiple, onFiles: handleFiles });
  const { over, handlers } = useDropTarget(handleFiles, true, pathed);
  usePasteFiles(handleFiles, paste);

  return (
    <div
      {...handlers}
      data-over={over || undefined}
      className={cn(
        "dropzone",
        compact ? "gap-3 px-5 py-8" : "gap-5 px-6 py-12 md:py-16",
        className
      )}
    >
      {input}
      {folders && folderPicker}
      <span className="grid size-11 place-items-center rounded-lg border border-border bg-card text-muted-foreground" aria-hidden>
        {over ? <ArrowDownToLine className="size-5" strokeWidth={2} /> : <Icon className="size-5" strokeWidth={1.75} />}
      </span>
      <div className="flex flex-col gap-2">
        <p
          className={cn(
            "font-display font-bold tracking-tight text-foreground",
            compact ? "text-lg" : "text-2xl leading-tight md:text-3xl"
          )}
        >
          {over ? "Drop to open" : title}
        </p>
        {hint && <p className="mx-auto max-w-md text-sm text-muted-foreground">{hint}</p>}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button variant="primary" size="lg" onClick={open}>
          {chooseLabel ?? `Choose ${multiple ? "files" : "file"}`}
        </Button>
        {folders && (
          <Button variant="secondary" size="lg" onClick={openFolder}>
            Choose folder
          </Button>
        )}
        {paste && !compact && (
          <span className="flex items-center gap-1.5 text-xs text-secondary max-md:hidden">
            or paste <Kbd combo="mod+v" />
          </span>
        )}
      </div>
      {children}
      <ShadcnBadge variant="outline">Your files stay on this device</ShadcnBadge>
    </div>
  );
}
