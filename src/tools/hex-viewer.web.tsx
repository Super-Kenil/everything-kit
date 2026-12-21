"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Binary, Download, Search, X } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { FileDropZone } from "@/components/tool/kit/files";
import { Input } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { PanelSection } from "@/components/tool/kit/panel";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { cn } from "@/lib/utils";
import { Button as ShadcnButton } from "@/components/ui/button";
import { downloadText, formatBytes } from "@/lib/files/helpers";

const HEX = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, "0"));
const printable = (byte: number) => (byte >= 32 && byte < 127 ? String.fromCharCode(byte) : ".");

function row(bytes: Uint8Array, offset: number, width: number) {
  const slice = bytes.subarray(offset, Math.min(bytes.length, offset + width));
  return {
    offset: offset.toString(16).padStart(8, "0"),
    hex: Array.from(slice, (b) => HEX[b]),
    ascii: Array.from(slice, printable).join(""),
  };
}

function findMatches(haystack: Uint8Array, needle: Uint8Array, cap = 1000): number[] {
  const out: number[] = [];
  if (!needle.length) return out;
  const first = needle[0];
  for (let i = haystack.indexOf(first); i >= 0 && i <= haystack.length - needle.length; i = haystack.indexOf(first, i + 1)) {
    let match = true;
    for (let j = 1; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) {
        match = false;
        break;
      }
    }
    if (match && out.push(i) >= cap) break;
  }
  return out;
}

function parseSearch(value: string, mode: string): Uint8Array | null {
  const text = value.trim();
  if (!text) return null;
  const hex = text.replace(/0x/gi, "").replace(/[\s,:-]/g, "");
  if (mode !== "text" && /^([0-9a-f]{2})+$/i.test(hex)) return Uint8Array.from(hex.match(/../g)!, (pair) => parseInt(pair, 16));
  if (mode === "hex") return null;
  return new TextEncoder().encode(text);
}

function exportDump(bytes: Uint8Array, width: number, max = 0x1000000): string {
  const lines: string[] = [];
  const limit = Math.min(bytes.length, max);
  for (let i = 0; i < limit; i += width) {
    const r = row(bytes.subarray(0, limit), i, width);
    lines.push(`${r.offset}  ${r.hex.join(" ").padEnd(3 * width - 1, " ")}  ${r.ascii}`);
  }
  if (bytes.length > limit) lines.push(`… ${bytes.length - limit} more bytes`);
  return lines.join("\n");
}

function Inspector({ bytes, offset }: { bytes: Uint8Array; offset: number }) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const remaining = bytes.length - offset;
  const items: [string, ReactNode][] = [];
  const add = (label: string, size: number, value: () => ReactNode) => remaining >= size && items.push([label, value()]);
  add("Int8 / UInt8", 1, () => `${view.getInt8(offset)} / ${view.getUint8(offset)}`);
  add("Int16 LE / BE", 2, () => `${view.getInt16(offset, true)} / ${view.getInt16(offset)}`);
  add("UInt16 LE / BE", 2, () => `${view.getUint16(offset, true)} / ${view.getUint16(offset)}`);
  add("Int32 LE / BE", 4, () => `${view.getInt32(offset, true)} / ${view.getInt32(offset)}`);
  add("UInt32 LE / BE", 4, () => `${view.getUint32(offset, true)} / ${view.getUint32(offset)}`);
  add("Float32 LE", 4, () => `${view.getFloat32(offset, true)}`);
  add("Float64 LE", 8, () => `${view.getFloat64(offset, true)}`);
  add("Int64 LE", 8, () => `${view.getBigInt64(offset, true)}`);
  add("Binary", 1, () => bytes[offset].toString(2).padStart(8, "0"));
  return (
    <dl className="flex flex-col gap-1 font-mono text-xs">
      {items.map(([label, value]) => (
        <div className="flex justify-between gap-2" key={label}>
          <dt className="text-muted">{label}</dt>
          <dd className="truncate text-right">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function HexViewer() {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [width, setWidth] = useState("16");
  const [scrollTop, setScrollTop] = useState(0);
  const [viewport, setViewport] = useState(600);
  const [selected, setSelected] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState("auto");
  const [matchIndex, setMatchIndex] = useState(0);
  const [goto, setGoto] = useState("");
  const viewer = useRef<HTMLDivElement>(null);
  const perRow = Number(width);

  const open = async (next: File) => {
    if (next.size > 0x20000000) {
      setError(`Files up to ${formatBytes(0x20000000)} can be viewed here.`);
      return;
    }
    setError(null);
    setFile(next);
    setBytes(new Uint8Array(await next.arrayBuffer()));
    setSelected(null);
  };

  useEffect(() => {
    const el = viewer.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setViewport(el.clientHeight));
    observer.observe(el);
    return () => observer.disconnect();
  }, [bytes]);

  const matches = useMemo(() => {
    const needle = parseSearch(query, mode);
    return bytes && needle ? { list: findMatches(bytes, needle), len: needle.length } : { list: [], len: 0 };
  }, [bytes, query, mode]);

  const jump = (offset: number) => {
    setSelected(offset);
    viewer.current?.scrollTo({ top: Math.max(0, 22 * Math.floor(offset / perRow) - viewport / 3) });
  };

  useEffect(() => {
    if (matches.list.length) jump(matches.list[Math.min(matchIndex, matches.list.length - 1)]);
  }, [matches, matchIndex]);

  useToolStatus(
    error
      ? { text: error, tone: "error" }
      : bytes
        ? `${formatBytes(bytes.length)} · ${selected !== null ? `offset 0x${selected.toString(16)} (${selected})` : "click a byte to inspect"}${query ? ` · ${matches.list.length}${matches.list.length >= 1000 ? "+" : ""} match(es)` : ""}`
        : "Drop any file"
  );

  if (!bytes || !file) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6">
        <FileDropZone onFiles={(files) => void open(files[0])} title="Drop any file" hint="See its raw bytes in hex and ASCII. Nothing is uploaded." icon={Binary} />
        {error && <p className="text-sm font-bold text-danger">{error}</p>}
      </div>
    );
  }

  const totalRows = Math.ceil(bytes.length / perRow);
  const first = Math.max(0, Math.floor(scrollTop / 22) - 5);
  const last = Math.min(totalRows, first + Math.ceil(viewport / 22) + 10);
  const inMatch = (offset: number) => matches.len > 0 && matches.list.some((start) => offset >= start && offset < start + matches.len);

  const panel = (
    <>
      <PanelSection title="Search">
        <div className="flex gap-2">
          <Input
            aria-label="Search bytes"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setMatchIndex(0);
            }}
            placeholder="PNG or 89 50 4e 47"
            className="flex-1 font-mono"
          />
        </div>
        <SegmentedControl
          label="Search as"
          size="xs"
          value={mode}
          onChange={setMode}
          options={[
            { value: "auto", label: "Auto" },
            { value: "hex", label: "Hex" },
            { value: "text", label: "Text" },
          ]}
        />
        {query && (
          <div className="flex items-center gap-2 text-xs">
            <Search className="size-3.5" aria-hidden />
            {matches.list.length ? `${Math.min(matchIndex, matches.list.length - 1) + 1} of ${matches.list.length}${matches.list.length >= 1000 ? "+" : ""}` : "No matches"}
            <Button size="xs" disabled={!matches.list.length} onClick={() => setMatchIndex((i) => (i - 1 + matches.list.length) % matches.list.length)}>
              Prev
            </Button>
            <Button size="xs" disabled={!matches.list.length} onClick={() => setMatchIndex((i) => (i + 1) % matches.list.length)}>
              Next
            </Button>
          </div>
        )}
      </PanelSection>
      <PanelSection title="Go to offset">
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const offset = /^0x/i.test(goto) ? parseInt(goto, 16) : Number(goto);
            if (Number.isFinite(offset) && offset >= 0 && offset < bytes.length) jump(offset);
          }}
        >
          <Input aria-label="Offset" value={goto} onChange={(e) => setGoto(e.target.value)} placeholder="0x400 or 1024" className="flex-1 font-mono" />
          <Button size="sm" type="submit">
            Go
          </Button>
        </form>
      </PanelSection>
      <PanelSection title="Bytes per row">
        <SegmentedControl
          label="Bytes per row"
          size="xs"
          value={width}
          onChange={setWidth}
          options={[
            { value: "8", label: "8" },
            { value: "16", label: "16" },
            { value: "32", label: "32" },
          ]}
        />
      </PanelSection>
      {selected !== null && (
        <PanelSection title={`Inspector · 0x${selected.toString(16)}`}>
          <Inspector bytes={bytes} offset={selected} />
        </PanelSection>
      )}
    </>
  );

  return (
    <ToolLayout panel={panel} panelTitle="Hex">
      <ToolActions>
        <Button
          variant="ghost"
          icon={X}
          aria-label="Close"
          onClick={() => {
            setBytes(null);
            setFile(null);
          }}
        >
          <span className="max-md:hidden">Close</span>
        </Button>
        <Button icon={Download} onClick={() => downloadText(exportDump(bytes, perRow), `${file.name}.hex.txt`)}>
          Export dump
        </Button>
      </ToolActions>
      <div
        ref={viewer}
        className="h-full overflow-auto font-mono text-[12.5px]"
        onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
        role="grid"
        aria-label={`Hex view of ${file.name}`}
      >
        <div style={{ height: 22 * totalRows, position: "relative" }}>
          {Array.from({ length: last - first }, (_, index) => {
            const rowIndex = first + index;
            const offset = rowIndex * perRow;
            const data = row(bytes, offset, perRow);
            return (
              <div role="row" className="absolute left-0 flex gap-4 px-4 whitespace-pre" style={{ top: 22 * rowIndex, height: 22, lineHeight: "22px" }} key={rowIndex}>
                <span className="text-muted select-none">{data.offset}</span>
                <span className="flex">
                  {data.hex.map((hex, i) => (
                    <ShadcnButton
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => setSelected(offset + i)}
                      className={cn(
                        "h-[22px] min-w-0 w-[2.6ch] rounded-none border-0 p-0 text-center font-mono text-xs font-normal shadow-none focus-visible:ring-1",
                        i % 8 === 0 && i > 0 && "ml-[1ch]",
                        selected === offset + i
                          ? "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground"
                          : inMatch(offset + i)
                            ? "bg-[var(--yellow)] text-[#111] hover:bg-[var(--yellow)]"
                            : "hover:bg-accent",
                      )}
                      key={i}
                    >
                      {hex}
                    </ShadcnButton>
                  ))}
                </span>
                <span className="text-secondary">
                  {[...data.ascii].map((char, i) => (
                    <span className={cn(selected === offset + i && "bg-[var(--ink)] text-[var(--paper)]", inMatch(offset + i) && "bg-[var(--yellow)] text-[#111]")} key={i}>
                      {char}
                    </span>
                  ))}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </ToolLayout>
  );
}
