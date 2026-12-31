"use client";

import type { ReactNode } from "react";
import { Download, FolderOpen, X } from "lucide-react";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import { downloadText } from "@/lib/design/helpers";
import { cn } from "@/lib/utils";
import { CopyButton, IconButton } from "./buttons";
import { ToolViewport } from "./chrome";
import { readTextFile, useFilePicker } from "./files";

export function Pane({
  title,
  meta,
  actions,
  children,
  className,
  onOpenFile,
  accept,
  onClear,
}: {
  title: string;
  meta?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  onOpenFile?: (text: string, file: File) => void;
  accept?: string;
  onClear?: () => void;
}) {
  const { open, input } = useFilePicker({
    accept,
    onFiles: async (files) => {
      const text = await readTextFile(files[0]);
      if (text !== null) onOpenFile?.(text, files[0]);
    },
  });

  return (
    <section className={cn("card-flat flex min-h-0 min-w-0 flex-col overflow-hidden border-border", className)}>
      <header className="flex h-10 shrink-0 items-center gap-2 border-b border-border pr-1.5 pl-3">
        <h2 className="label text-foreground">{title}</h2>
        {meta && (
          <span className="truncate font-mono text-[11.5px] font-medium text-muted-foreground tabular-nums">
            {meta}
          </span>
        )}
        <div className="ml-auto flex items-center gap-0.5">
          {actions}
          {onOpenFile && (
            <>
              {input}
              <IconButton icon={FolderOpen} label="Open file" size="xs" onClick={open} />
            </>
          )}
          {onClear && <IconButton icon={X} label="Clear" size="xs" onClick={onClear} />}
        </div>
      </header>
      {children}
    </section>
  );
}

export function PlainTextArea({
  value,
  onChange,
  placeholder,
  label,
  readOnly,
  className,
  wrap = true,
  onDropText,
}: {
  value: string;
  onChange?: (val: string) => void;
  placeholder?: string;
  label: string;
  readOnly?: boolean;
  className?: string;
  wrap?: boolean;
  onDropText?: (text: string, file: File) => void;
}) {
  return (
    <ShadcnTextarea
      aria-label={label}
      value={value}
      readOnly={readOnly}
      placeholder={placeholder}
      spellCheck={false}
      wrap={wrap ? "soft" : "off"}
      onChange={(e) => onChange?.(e.target.value)}
      onDragOver={(e) => onDropText && e.dataTransfer.types.includes("Files") && e.preventDefault()}
      onDrop={async (e) => {
        const f = e.dataTransfer.files[0];
        if (f && onDropText) {
          e.preventDefault();
          const text = await readTextFile(f);
          if (text !== null) onDropText(text, f);
        }
      }}
      className={cn(
        "min-h-0 w-full flex-1 resize-none rounded-none rounded-b-[var(--r-lg)] border-0 bg-inset px-3 py-2.5 font-mono text-[13px] leading-relaxed text-primary shadow-none placeholder:text-muted-foreground focus-visible:ring-0 focus-visible:shadow-[inset_0_0_0_2px_var(--ring)]",
        !wrap && "whitespace-pre",
        className
      )}
    />
  );
}

export function TransformLayout({
  input,
  setInput,
  output,
  options,
  inputLabel = "Input",
  outputLabel = "Output",
  inputMeta,
  outputMeta,
  placeholder = "Type, paste or drop a text file",
  downloadName,
  mono = true,
  outputNode,
  below,
}: {
  input: string;
  setInput: (val: string) => void;
  output: string;
  options?: ReactNode;
  inputLabel?: string;
  outputLabel?: string;
  inputMeta?: ReactNode;
  outputMeta?: ReactNode;
  placeholder?: string;
  downloadName?: string;
  mono?: boolean;
  outputNode?: ReactNode;
  below?: ReactNode;
}) {
  return (
    <ToolViewport className="gap-3 p-3 md:p-4">
      {options && <div className="flex shrink-0 flex-wrap items-end gap-3">{options}</div>}
      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-2">
        <Pane
          title={inputLabel}
          meta={inputMeta}
          onOpenFile={(text) => setInput(text)}
          onClear={() => setInput("")}
          className="min-h-[220px]"
        >
          <PlainTextArea
            label={inputLabel}
            value={input}
            onChange={setInput}
            placeholder={placeholder}
            onDropText={(text) => setInput(text)}
            className={cn(!mono && "font-sans text-[14px]")}
          />
        </Pane>
        <Pane
          title={outputLabel}
          meta={outputMeta}
          className="min-h-[220px]"
          actions={
            <>
              <CopyButton iconOnly size="xs" text={output} disabled={!output} label={`Copy ${outputLabel.toLowerCase()}`} />
              {downloadName && (
                <IconButton
                  icon={Download}
                  label="Download"
                  size="xs"
                  disabled={!output}
                  onClick={() => downloadText(output, downloadName)}
                />
              )}
            </>
          }
        >
          {outputNode ?? (
            <PlainTextArea
              label={outputLabel}
              value={output}
              readOnly
              className={cn(!mono && "font-sans text-[14px]")}
            />
          )}
        </Pane>
      </div>
      {below}
    </ToolViewport>
  );
}
