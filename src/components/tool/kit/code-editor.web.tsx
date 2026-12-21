"use client";

import { forwardRef, useCallback, useImperativeHandle, useMemo, useRef } from "react";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import { highlight } from "@/lib/dev/sql";
import { cn } from "@/lib/utils";

export interface CodeEditorHandle {
  focus: () => void;
  revealLine: (line: number, col?: number) => void;
}

const CODE_SHARED = "font-mono text-[12.5px] leading-[20px] whitespace-pre [tab-size:2]";

export const CodeEditor = forwardRef<
  CodeEditorHandle,
  {
    value: string;
    onChange?: (val: string) => void;
    language?: string;
    placeholder?: string;
    readOnly?: boolean;
    errorLine?: number;
    className?: string;
    label?: string;
    lineNumbers?: boolean;
    onDropFile?: (file: File) => void;
  }
>(function CodeEditor(
  {
    value,
    onChange,
    language = "plain",
    placeholder,
    readOnly,
    errorLine,
    className,
    label,
    lineNumbers = true,
    onDropFile,
  },
  ref
) {
  const taRef = useRef<HTMLTextAreaElement | null>(null);
  const preRef = useRef<HTMLPreElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);

  const lineCount = useMemo(() => {
    let n = 1;
    for (let i = 0; i < value.length; i++) if (value.charCodeAt(i) === 10) n++;
    return n;
  }, [value]);

  const highlighted = useMemo(
    () => highlight(value, language as "plain" | "json" | "sql" | "yaml" | "xml"),
    [value, language]
  );

  const syncScroll = useCallback(() => {
    const ta = taRef.current;
    if (!ta) return;
    if (preRef.current) {
      preRef.current.scrollTop = ta.scrollTop;
      preRef.current.scrollLeft = ta.scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = ta.scrollTop;
    }
  }, []);

  useImperativeHandle(ref, () => ({
    focus: () => taRef.current?.focus(),
    revealLine(line: number, col = 1) {
      const ta = taRef.current;
      if (!ta) return;
      let off = 0;
      for (let i = 1; i < line; i++) {
        const next = value.indexOf("\n", off);
        if (next < 0) break;
        off = next + 1;
      }
      ta.focus();
      ta.setSelectionRange(off + col - 1, off + col);
      ta.scrollTop = Math.max(0, (line - 4) * 20);
      syncScroll();
    },
  }));

  return (
    <div className={cn("relative flex min-h-0 overflow-hidden border-b border-border bg-muted/30", className)}>
      {lineNumbers && (
        <div
          ref={gutterRef}
          aria-hidden
          className="w-11 shrink-0 overflow-hidden border-r border-subtle bg-panel py-2 pr-2 text-right font-mono text-[11px] leading-[20px] text-disabled select-none"
        >
          {Array.from({ length: Math.min(lineCount, 200000) }, (_, idx) => (
            <div key={idx + 1} className={cn(idx + 1 === errorLine && "bg-danger-muted text-danger")}>
              {idx + 1}
            </div>
          ))}
        </div>
      )}
      <div className="relative min-w-0 flex-1">
        <pre
          ref={preRef}
          aria-hidden
          data-lang={language}
          className={cn(CODE_SHARED, "pointer-events-none absolute inset-0 overflow-hidden px-3 py-2 text-primary")}
        >
          {highlighted}
          {"\n"}
        </pre>
        <ShadcnTextarea
          ref={taRef}
          value={value}
          aria-label={label ?? "Code editor"}
          placeholder={placeholder}
          readOnly={readOnly}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          wrap="off"
          onChange={(e) => onChange?.(e.target.value)}
          onScroll={syncScroll}
          onKeyDown={(e) => {
            if (e.key === "Tab" && !readOnly && !e.metaKey && !e.ctrlKey) {
              e.preventDefault();
              const ta = e.currentTarget;
              const { selectionStart, selectionEnd } = ta;
              const next = value.slice(0, selectionStart) + "  " + value.slice(selectionEnd);
              onChange?.(next);
              requestAnimationFrame(() => ta.setSelectionRange(selectionStart + 2, selectionStart + 2));
            }
          }}
          onDragOver={(e) => onDropFile && e.dataTransfer.types.includes("Files") && e.preventDefault()}
          onDrop={(e) => {
            const f = e.dataTransfer.files[0];
            if (f && onDropFile) {
              e.preventDefault();
              onDropFile(f);
            }
          }}
          className={cn(
            CODE_SHARED,
            "absolute inset-0 size-full resize-none overflow-auto rounded-none border-0 bg-transparent px-3 py-2 text-transparent caret-[var(--foreground)] shadow-none placeholder:text-muted-foreground focus-visible:ring-0 focus:outline-none selection:bg-primary/25 selection:text-transparent"
          )}
        />
      </div>
    </div>
  );
});
