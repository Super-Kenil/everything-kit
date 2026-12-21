"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Trash2, Type } from "lucide-react";
import { Button, IconButton } from "@/components/tool/kit/buttons";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { ErrorNotice, KeyValue, type ErrorInfo } from "@/components/tool/kit/display";
import { FileDropZone, useFilePicker } from "@/components/tool/kit/files";
import { Field, Input } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { PanelSection } from "@/components/tool/kit/panel";
import { Slider } from "@/components/tool/kit/slider";
import { Tabs } from "@/components/tool/kit/tabs";
import { cn } from "@/lib/utils";
import { Button as ShadcnButton } from "@/components/ui/button";
import { readFontMeta, type FontMeta } from "@/lib/design/font";
import { formatBytes } from "@/lib/store";
import { useIncomingFiles } from "@/lib/use-files";

interface LoadedFont {
  id: string;
  file: File;
  family: string;
  face: FontFace;
  meta: FontMeta;
}

const WATERFALL_SIZES = [12, 14, 16, 20, 24, 32, 40, 48, 64, 80];
const GLYPHS = [
  ..."ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!?&@#$%*()[]{}<>/\\|+-=_.,:;'\"“”‘’€£¥©®™°§¶•…–—",
];

let fontSeq = 0;

export default function FontInspector() {
  const [fonts, setFonts] = useState<LoadedFont[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sample, setSample] = useState("Sphinx of black quartz, judge my vow.");
  const [size, setSize] = useState(48);
  const [tab, setTab] = useState<"specimen" | "waterfall" | "glyphs">("specimen");
  const [error, setError] = useState<ErrorInfo | null>(null);

  const loadedRef = useRef(fonts);
  loadedRef.current = fonts;

  const loadFiles = useCallback(async (files: File[]) => {
    setError(null);
    for (const file of files) {
      try {
        const buf = await file.arrayBuffer();
        const meta = readFontMeta(buf);
        const id = `local-font-${++fontSeq}`;
        const face = new FontFace(id, buf);
        await face.load();
        document.fonts.add(face);
        setFonts((prev) => [...prev, { id, file, family: id, face, meta }]);
        setSelectedId(id);
      } catch {
        setError({
          title: `“${file.name}” could not be loaded as a font.`,
          reason: "The file may be damaged, or its format isn't supported by this browser.",
          action: "Try a TTF, OTF, WOFF or WOFF2 file.",
        });
      }
    }
  }, []);

  useIncomingFiles(loadFiles);

  useEffect(() => {
    return () => {
      loadedRef.current.forEach((f) => document.fonts.delete(f.face));
    };
  }, []);

  const { open, input } = useFilePicker({
    accept: ".ttf,.otf,.woff,.woff2,.ttc",
    multiple: true,
    onFiles: loadFiles,
  });

  const active = fonts.find((f) => f.id === selectedId) ?? fonts[0];

  useToolStatus(active ? `${active.meta.fullName ?? active.file.name} · ${active.meta.format}` : "Drop font files to preview");

  if (!fonts.length) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6">
        <FileDropZone
          onFiles={loadFiles}
          multiple
          accept=".ttf,.otf,.woff,.woff2,.ttc"
          title="Drop font files"
          hint="TTF, OTF, WOFF, WOFF2, loaded into this page only, never installed"
          icon={Type}
          className="w-full max-w-xl"
        />
        {error && <ErrorNotice error={error} className="w-full max-w-xl" onDismiss={() => setError(null)} />}
      </div>
    );
  }

  const meta = active.meta;

  const panel = (
    <>
      <PanelSection
        title="Fonts"
        actions={
          <Button size="xs" variant="ghost" onClick={open}>
            Add
          </Button>
        }
      >
        {input}
        <ul className="flex flex-col gap-0.5">
          {fonts.map((f) => (
            <li key={f.id} className="flex items-center gap-1">
              <ShadcnButton
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setSelectedId(f.id)}
                className={cn(
                  "h-7 min-w-0 flex-1 justify-start truncate px-2 text-left text-sm",
                  f.id === active.id ? "bg-muted font-semibold text-foreground" : "font-normal text-secondary",
                )}
                style={{ fontFamily: f.family }}
              >
                {f.meta.fullName ?? f.file.name}
              </ShadcnButton>
              <IconButton
                icon={Trash2}
                label="Remove font"
                size="xs"
                onClick={() => {
                  document.fonts.delete(f.face);
                  setFonts((prev) => prev.filter((item) => item.id !== f.id));
                }}
              />
            </li>
          ))}
        </ul>
      </PanelSection>

      <PanelSection title="Metadata">
        <dl>
          <KeyValue k="Family" v={meta.family ?? "-"} />
          <KeyValue k="Style" v={meta.subfamily ?? "-"} />
          <KeyValue k="Format" v={meta.format} />
          <KeyValue k="Version" v={meta.version ?? "-"} />
          <KeyValue k="Glyphs" v={meta.glyphCount?.toLocaleString() ?? "-"} />
          <KeyValue k="Units/em" v={meta.unitsPerEm ?? "-"} />
          <KeyValue k="Designer" v={meta.designer ?? meta.manufacturer ?? "-"} />
          <KeyValue k="File" v={`${active.file.name} · ${formatBytes(active.file.size)}`} />
        </dl>
        {meta.format === "WOFF2" && (
          <p className="text-2xs text-muted">
            WOFF2 metadata is compressed; the font itself renders normally.
          </p>
        )}
        {meta.license && <p className="line-clamp-4 text-2xs text-muted">{meta.license}</p>}
      </PanelSection>
    </>
  );

  return (
    <ToolLayout panel={panel} panelTitle="Font" panelWidth={300}>
      <div className="flex flex-col gap-4 p-4">
        {error && <ErrorNotice error={error} onDismiss={() => setError(null)} />}
        <div className="flex flex-wrap items-end gap-4">
          <Field label="Preview text" className="min-w-[240px] flex-1">
            {(id) => <Input id={id} value={sample} onChange={(e) => setSample(e.target.value)} />}
          </Field>
          <Slider
            label="Size"
            min={8}
            max={160}
            value={size}
            onChange={setSize}
            format={(v) => `${v}px`}
            className="w-48"
          />
        </div>
        <Tabs
          label="Preview mode"
          value={tab}
          onChange={setTab}
          className="border-b border-border"
          items={[
            { value: "specimen", label: "Specimen" },
            { value: "waterfall", label: "Waterfall" },
            { value: "glyphs", label: "Glyphs" },
          ]}
        />
        <div style={{ fontFamily: `${active.family}, var(--font-sans)` }} className="text-primary">
          {tab === "specimen" && (
            <div className="flex flex-col gap-6">
              <p style={{ fontSize: size, lineHeight: 1.15 }} className="break-words">
                {sample}
              </p>
              <p style={{ fontSize: Math.max(12, size / 3), lineHeight: 1.6 }} className="max-w-[70ch] text-secondary">
                Typography is the craft of endowing human language with a durable visual form. Every glyph here
                is rendered by your browser from the local file, the font never leaves this device.
              </p>
            </div>
          )}
          {tab === "waterfall" && (
            <ul className="flex flex-col gap-3">
              {WATERFALL_SIZES.map((px) => (
                <li key={px} className="flex items-baseline gap-4 border-b border-subtle pb-3">
                  <span className="w-10 shrink-0 font-mono text-2xs text-muted" style={{ fontFamily: "var(--font-mono)" }}>
                    {px}px
                  </span>
                  <span className="truncate" style={{ fontSize: px }}>
                    {sample}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {tab === "glyphs" && (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(64px,1fr))] gap-1.5">
              {GLYPHS.map((ch, idx) => (
                <li
                  key={idx}
                  className="flex aspect-square flex-col items-center justify-center rounded-md border border-subtle bg-panel"
                >
                  <span className="text-3xl leading-none">{ch}</span>
                  <span className="mt-1 font-mono text-[9px] text-muted" style={{ fontFamily: "var(--font-mono)" }}>
                    U+{ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </ToolLayout>
  );
}
