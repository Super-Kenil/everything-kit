"use client";

import { useCallback, useMemo, useState } from "react";
import { ChevronRight, Download, ImageDown, ShieldCheck } from "lucide-react";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { KeyValue, Notice } from "@/components/tool/kit/display";
import { FileDropZone, readTextFile } from "@/components/tool/kit/files";
import { useDebounced, useObjectUrl } from "@/components/tool/kit/hooks";
import { Field } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { NumberInput } from "@/components/tool/kit/number-input";
import { PanelSection } from "@/components/tool/kit/panel";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { toast } from "@/components/tool/kit/toast";
import { Pane, PlainTextArea } from "@/components/tool/kit/transform";
import { cn } from "@/lib/utils";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@/components/ui/collapsible";
import { formatPercent, downloadBlob, downloadText, presetString, type ToolPreset } from "@/lib/design/helpers";
import {
  DEFAULT_OPTIMIZE,
  SvgParseError,
  inspectSvg,
  optimizeSvg,
  rasterizeSvg,
  sanitizeSvgKeepUse,
  type SvgOptimizeOptions,
} from "@/lib/design/svg";
import { baseName } from "@/lib/files";
import { formatBytes } from "@/lib/store";
import { useIncomingFiles } from "@/lib/use-files";

export default function SvgTools({ preset }: { preset?: ToolPreset }) {
  const focus = presetString(preset, "focus", ["export", "inspect"]);
  const [source, setSource] = useState("");
  const [fileBase, setFileBase] = useState("image");
  const [opts, setOpts] = useState<SvgOptimizeOptions>(DEFAULT_OPTIMIZE);
  const [bgMode, setBgMode] = useState<"checker" | "light" | "dark">("checker");
  const [scale, setScale] = useState(2);
  const [view, setView] = useState<"preview" | "code">(
    () => presetString(preset, "view", ["preview", "code"]) ?? "preview"
  );

  const loadSvgText = useCallback((text: string, file?: File) => {
    setSource(text);
    if (file) setFileBase(baseName(file.name));
  }, []);

  useIncomingFiles(
    useCallback(
      (files: File[]) => {
        if (!files[0]) return;
        readTextFile(files[0]).then((text) => {
          if (text !== null) loadSvgText(text, files[0]);
        });
      },
      [loadSvgText]
    )
  );

  const debounced = useDebounced(source, 200);

  const result = useMemo(() => {
    if (!debounced.trim()) return null;
    try {
      const before = inspectSvg(debounced);
      const sanitized = sanitizeSvgKeepUse(debounced);
      if (!sanitized.trim()) throw new SvgParseError("Nothing safe was left after sanitizing.");
      const optimized = optimizeSvg(sanitized, opts);
      const info = inspectSvg(optimized);
      return { ok: true as const, before, info, optimized };
    } catch (err) {
      return {
        ok: false as const,
        error: err instanceof SvgParseError ? err.message : "This doesn't look like a valid SVG file.",
      };
    }
  }, [debounced, opts]);

  const previewBlob = useMemo(
    () => (result?.ok ? new Blob([result.optimized], { type: "image/svg+xml" }) : null),
    [result]
  );
  const previewUrl = useObjectUrl(previewBlob);

  const rawSize = useMemo(() => new TextEncoder().encode(debounced).length, [debounced]);
  const outSize = previewBlob?.size ?? 0;
  const riskCount = result?.ok ? Object.values(result.before.risks).reduce((a, b) => a + b, 0) : 0;

  useToolStatus(
    !source
      ? "Drop an SVG file"
      : result && !result.ok
        ? { text: result.error, tone: "error" }
        : result?.ok
          ? `${formatBytes(rawSize)} → ${formatBytes(outSize)} (${formatPercent(1 - outSize / Math.max(1, rawSize))} smaller)`
          : null
  );

  const setOpt = <K extends keyof SvgOptimizeOptions>(k: K, v: SvgOptimizeOptions[K]) =>
    setOpts((prev) => ({ ...prev, [k]: v }));

  const exportPng = async () => {
    if (!result?.ok) return;
    const w = Math.round(result.info.intrinsic.w * scale);
    const h = Math.round(result.info.intrinsic.h * scale);
    try {
      const blob = await rasterizeSvg(result.optimized, w, h);
      downloadBlob(blob, `${fileBase}@${scale}x.png`);
    } catch {
      toast("This SVG could not be rasterized by the browser", "error");
    }
  };

  if (!source) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="flex w-full max-w-xl flex-col gap-3">
          <FileDropZone
            onFiles={async (files) => {
              const text = await readTextFile(files[0]);
              if (text !== null) loadSvgText(text, files[0]);
            }}
            accept=".svg,image/svg+xml"
            title="Drop an SVG file"
            hint="Or paste SVG markup below"
          />
          <PlainTextArea
            label="Paste SVG markup"
            value={source}
            onChange={setSource}
            placeholder="<svg xmlns=…>"
            className="min-h-[120px] rounded-[var(--r-lg)] border border-border"
          />
        </div>
      </div>
    );
  }

  const panel = result?.ok ? (
    <>
      <PanelSection title="Inspect" defaultOpen={focus !== "export"}>
        <dl>
          <KeyValue k="width" v={result.before.width ?? "-"} mono />
          <KeyValue k="height" v={result.before.height ?? "-"} mono />
          <KeyValue k="viewBox" v={result.before.viewBox?.join(" ") ?? "-"} mono />
          <KeyValue k="Render size" v={`${result.info.intrinsic.w} × ${result.info.intrinsic.h}px`} />
          <KeyValue k="Elements" v={`${result.before.elements} → ${result.info.elements}`} />
          <KeyValue k="File size" v={`${formatBytes(rawSize)} → ${formatBytes(outSize)}`} />
        </dl>
        <Collapsible className="text-xs text-secondary" defaultOpen={focus === "inspect"}>
          <CollapsibleTrigger className="flex items-center gap-1 text-muted hover:text-secondary [&[data-open]>svg]:rotate-90">
            <ChevronRight className="size-3.5 transition-transform" aria-hidden="true" />
            Element breakdown
          </CollapsibleTrigger>
          <CollapsiblePanel>
            <ul className="mt-1.5 grid grid-cols-2 gap-x-3">
              {result.before.tagCounts.map(([tag, count]) => (
                <li key={tag} className="flex justify-between font-mono text-2xs">
                  <span>{tag}</span>
                  <span className="text-muted">{count}</span>
                </li>
              ))}
            </ul>
          </CollapsiblePanel>
        </Collapsible>
      </PanelSection>

      <PanelSection title="Optimize" defaultOpen={focus !== "export"}>
        <Checkbox
          label="Remove comments"
          checked={opts.removeComments}
          onChange={(v) => setOpt("removeComments", v)}
        />
        <Checkbox
          label="Remove <metadata>"
          checked={opts.removeMetadata}
          onChange={(v) => setOpt("removeMetadata", v)}
        />
        <Checkbox
          label="Remove <title>/<desc>"
          checked={opts.removeTitleDesc}
          onChange={(v) => setOpt("removeTitleDesc", v)}
        />
        <Checkbox
          label="Remove editor data (Inkscape, Figma…)"
          checked={opts.removeEditorData}
          onChange={(v) => setOpt("removeEditorData", v)}
        />
        <Checkbox
          label="Remove empty groups"
          checked={opts.removeEmptyGroups}
          onChange={(v) => setOpt("removeEmptyGroups", v)}
        />
        <Checkbox
          label="Collapse whitespace"
          checked={opts.collapseWhitespace}
          onChange={(v) => setOpt("collapseWhitespace", v)}
        />
        <Checkbox
          label="Remove width/height (keep viewBox)"
          checked={opts.removeDimensions}
          onChange={(v) => setOpt("removeDimensions", v)}
        />
        <Field label="Number precision" hint="Lower values shrink paths but can change shapes slightly.">
          <SegmentedControl
            label="Number precision"
            value={String(opts.precision ?? "off")}
            onChange={(v) => setOpt("precision", v === "off" ? null : Number(v))}
            options={[
              { value: "off", label: "Off" },
              { value: "1", label: "1" },
              { value: "2", label: "2" },
              { value: "3", label: "3" },
              { value: "5", label: "5" },
            ]}
          />
        </Field>
      </PanelSection>

      <PanelSection title="Export PNG">
        <Field label="Scale">
          <SegmentedControl
            label="Scale"
            value={String(scale)}
            onChange={(v) => setScale(Number(v))}
            options={[1, 2, 3, 4, 8].map((n) => ({ value: String(n), label: `${n}×` }))}
          />
        </Field>
        <Field label="Custom width (px)">
          {(id) => (
            <NumberInput
              id={id}
              value={Math.round(result.info.intrinsic.w * scale)}
              min={1}
              max={16384}
              onChange={(w) => setScale(Math.max(0.01, w / result.info.intrinsic.w))}
            />
          )}
        </Field>
        <p className="text-2xs text-muted">
          Output {Math.round(result.info.intrinsic.w * scale)} × {Math.round(result.info.intrinsic.h * scale)}px
        </p>
        <Button icon={ImageDown} onClick={exportPng}>
          Download PNG
        </Button>
      </PanelSection>
    </>
  ) : null;

  return (
    <ToolLayout panel={panel} panelTitle="SVG" panelWidth={300}>
      <ToolActions>
        <Button size="sm" variant="ghost" onClick={() => setSource("")}>
          Close
        </Button>
        <CopyButton text={result?.ok ? result.optimized : ""} disabled={!result?.ok} label="Copy SVG" />
        <Button
          variant="primary"
          icon={Download}
          disabled={!result?.ok}
          onClick={() => result?.ok && downloadText(result.optimized, `${fileBase}.min.svg`, "image/svg+xml")}
        >
          Export SVG
        </Button>
      </ToolActions>

      <div className="flex h-full min-h-0 flex-col gap-3 p-3">
        {result?.ok && riskCount > 0 && (
          <Notice tone="warning" title="Unsafe content removed">
            This SVG contained{" "}
            {[
              result.before.risks.scripts &&
                `${result.before.risks.scripts} script${result.before.risks.scripts > 1 ? "s" : ""}`,
              result.before.risks.handlers &&
                `${result.before.risks.handlers} event handler${result.before.risks.handlers > 1 ? "s" : ""}`,
              result.before.risks.foreignObjects && `${result.before.risks.foreignObjects} foreignObject`,
              result.before.risks.externalRefs &&
                `${result.before.risks.externalRefs} external reference${result.before.risks.externalRefs > 1 ? "s" : ""}`,
            ]
              .filter(Boolean)
              .join(", ")}
            . They were stripped from the preview and the exported file.
          </Notice>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <SegmentedControl
            label="View"
            value={view}
            onChange={setView}
            options={[
              { value: "preview", label: "Preview" },
              { value: "code", label: "Code" },
            ]}
          />
          {view === "preview" && (
            <SegmentedControl
              label="Background"
              size="xs"
              value={bgMode}
              onChange={setBgMode}
              options={[
                { value: "checker", label: "Transparent" },
                { value: "light", label: "Light" },
                { value: "dark", label: "Dark" },
              ]}
            />
          )}
          <span className="ml-auto flex items-center gap-1.5 text-2xs text-muted">
            <ShieldCheck className="size-3.5 text-success" aria-hidden />
            Sanitized · rendered as an image
          </span>
        </div>

        {result && !result.ok && (
          <p role="alert" className="rounded-md border border-danger/25 bg-danger-muted p-3 text-sm text-danger">
            {result.error}
          </p>
        )}

        {view === "preview" ? (
          <div
            className={cn(
              "flex min-h-[280px] flex-1 items-center justify-center overflow-auto rounded-[var(--r-lg)] border border-border p-6",
              bgMode === "checker" && "checker",
              bgMode === "light" && "bg-white",
              bgMode === "dark" && "bg-[#111]"
            )}
          >
            {previewUrl && (
              <img
                src={previewUrl}
                alt="SVG preview"
                className="max-h-full max-w-full object-contain"
                style={{ minWidth: 32, minHeight: 32 }}
              />
            )}
          </div>
        ) : (
          <div className="grid min-h-0 flex-1 gap-3 md:grid-cols-2 max-md:grid-rows-2">
            <Pane title="Original" meta={formatBytes(rawSize)} onOpenFile={loadSvgText} accept=".svg" onClear={() => setSource("")}>
              <PlainTextArea label="Original SVG" value={source} onChange={setSource} wrap={false} />
            </Pane>
            <Pane title="Optimized & sanitized" meta={formatBytes(outSize)}>
              <PlainTextArea label="Optimized SVG" value={result?.ok ? result.optimized : ""} readOnly />
            </Pane>
          </div>
        )}
      </div>
    </ToolLayout>
  );
}
