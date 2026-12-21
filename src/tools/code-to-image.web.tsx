"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Copy, Download } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { readTextFile } from "@/components/tool/kit/files";
import { Field, Input, Textarea } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { PanelSection } from "@/components/tool/kit/panel";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Select } from "@/components/tool/kit/select";
import { Slider } from "@/components/tool/kit/slider";
import { toast } from "@/components/tool/kit/toast";
import { Toggle, ToggleGroup } from "@/components/ui/toggle";
import { copyImageBlob, downloadBlob } from "@/lib/design/helpers";
import { useIncomingFiles } from "@/lib/use-files";

type ThemeId = "ink" | "paper" | "midnight" | "solar";
type BgId = "sunset" | "acid" | "ocean" | "violet" | "mono" | "yellow" | "none";

const SAMPLE_CODE = `export async function compressImage(
  file: File,
  quality = 0.85
): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0);
  bitmap.close();
  return new Promise((resolve) =>
    canvas.toBlob((b) => resolve(b!), "image/webp", quality)
  );
}`;

const LANGUAGES = [
  "auto",
  "typescript",
  "javascript",
  "python",
  "css",
  "html",
  "json",
  "bash",
  "go",
  "rust",
  "java",
  "c",
  "sql",
  "php",
  "ruby",
  "yaml",
  "plain",
] as const;

const THEMES: Record<
  ThemeId,
  {
    name: string;
    card: string;
    chrome: string;
    text: string;
    muted: string;
    kw: string;
    str: string;
    num: string;
    comment: string;
    fn: string;
  }
> = {
  ink: {
    name: "Ink",
    card: "#141417",
    chrome: "#1c1c21",
    text: "#f4f4f6",
    muted: "#71717a",
    kw: "#ff7b72",
    str: "#a5d6ff",
    num: "#79c0ff",
    comment: "#8b949e",
    fn: "#d2a8ff",
  },
  paper: {
    name: "Paper",
    card: "#ffffff",
    chrome: "#f4f2ec",
    text: "#18181b",
    muted: "#71717a",
    kw: "#cf222e",
    str: "#0a3069",
    num: "#0550ae",
    comment: "#6e7781",
    fn: "#8250df",
  },
  midnight: {
    name: "Midnight",
    card: "#0f172a",
    chrome: "#1e293b",
    text: "#e2e8f0",
    muted: "#64748b",
    kw: "#38bdf8",
    str: "#4ade80",
    num: "#f472b6",
    comment: "#94a3b8",
    fn: "#facc15",
  },
  solar: {
    name: "Solar",
    card: "#002b36",
    chrome: "#073642",
    text: "#eee8d5",
    muted: "#586e75",
    kw: "#859900",
    str: "#2aa198",
    num: "#d33682",
    comment: "#657b83",
    fn: "#268bd2",
  },
};

const BACKGROUNDS: Record<BgId, { label: string; stops: [string, string] | null }> = {
  sunset: { label: "Sunset", stops: ["#ff8a4c", "#ff4f7b"] },
  acid: { label: "Acid", stops: ["#a3e635", "#22d3ee"] },
  ocean: { label: "Ocean", stops: ["#38bdf8", "#6366f1"] },
  violet: { label: "Violet", stops: ["#a855f7", "#ec4899"] },
  mono: { label: "Mono", stops: ["#27272a", "#09090b"] },
  yellow: { label: "Yellow", stops: ["#ffd84d", "#f59e0b"] },
  none: { label: "None", stops: null },
};

const KEYWORDS = new Set([
  "async",
  "await",
  "const",
  "let",
  "var",
  "function",
  "return",
  "export",
  "import",
  "from",
  "default",
  "if",
  "else",
  "for",
  "while",
  "switch",
  "case",
  "break",
  "new",
  "class",
  "interface",
  "type",
  "def",
  "fn",
  "pub",
  "struct",
  "impl",
  "SELECT",
  "FROM",
  "WHERE",
  "true",
  "false",
  "null",
  "undefined",
]);

function detectLang(code: string): string {
  if (/^\s*\{[\s\S]*\}\s*$/.test(code) && /"[^"]+"\s*:/.test(code)) return "json";
  if (/^\s*<!doctype|<html|<div|<svg/i.test(code)) return "html";
  if (/\bexport\s+|\binterface\s+|:\s*(string|number|Blob|File)\b/.test(code)) return "typescript";
  if (/\bdef\s+\w+\(/.test(code)) return "python";
  if (/\bfn\s+main\(/.test(code)) return "rust";
  if (/[.#@][a-zA-Z-]+\s*\{/.test(code)) return "css";
  return "javascript";
}

interface Token {
  text: string;
  kind: "plain" | "kw" | "str" | "num" | "comment" | "fn";
}

function tokenizeLine(line: string, lang: string): Token[] {
  if (lang === "plain") return [{ text: line, kind: "plain" }];
  const tokens: Token[] = [];
  let i = 0;

  while (i < line.length) {
    if ((line[i] === "/" && line[i + 1] === "/") || (line[i] === "#" && (lang === "python" || lang === "bash" || lang === "yaml"))) {
      tokens.push({ text: line.slice(i), kind: "comment" });
      break;
    }
    if (line[i] === '"' || line[i] === "'" || line[i] === "`") {
      const q = line[i];
      let j = i + 1;
      while (j < line.length && line[j] !== q) {
        if (line[j] === "\\") j += 2;
        else j++;
      }
      tokens.push({ text: line.slice(i, Math.min(line.length, j + 1)), kind: "str" });
      i = j + 1;
      continue;
    }
    if (/\d/.test(line[i]) && (i === 0 || !/[A-Za-z_$]/.test(line[i - 1]))) {
      let j = i;
      while (j < line.length && /[\d._a-fA-FxXoObB]/.test(line[j])) j++;
      tokens.push({ text: line.slice(i, j), kind: "num" });
      i = j;
      continue;
    }
    if (/[A-Za-z_$]/.test(line[i])) {
      let j = i;
      while (j < line.length && /[A-Za-z0-9_$-]/.test(line[j])) j++;
      const word = line.slice(i, j);
      const isCall = line[j] === "(";
      tokens.push({
        text: word,
        kind: KEYWORDS.has(word) ? "kw" : isCall ? "fn" : "plain",
      });
      i = j;
      continue;
    }
    tokens.push({ text: line[i], kind: "plain" });
    i++;
  }
  return tokens;
}

export default function CodeToImage() {
  const [code, setCode] = useState(SAMPLE_CODE);
  const [language, setLanguage] = useState<string>("auto");
  const [title, setTitle] = useState("compress.ts");
  const [controls, setControls] = useState(true);
  const [lineNumbers, setLineNumbers] = useState(false);
  const [themeId, setThemeId] = useState<ThemeId>("ink");
  const [bgId, setBgId] = useState<BgId>("sunset");
  const [fontSize, setFontSize] = useState(15);
  const [padding, setPadding] = useState(56);
  const [scale, setScale] = useState(2);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useIncomingFiles(async (files) => {
    const f = files[0];
    if (!f) return;
    const txt = await readTextFile(f);
    if (txt !== null) {
      setCode(txt);
      setTitle(f.name);
    }
  });

  const resolvedLang = useMemo(
    () => (language === "auto" ? detectLang(code) : language),
    [language, code]
  );

  const theme = THEMES[themeId];
  const bg = BACKGROUNDS[bgId];
  const lines = useMemo(() => (code || " ").split("\n"), [code]);

  const drawCanvas = useMemo(
    () => (targetCanvas: HTMLCanvasElement, exportScale: number) => {
      const ctx = targetCanvas.getContext("2d")!;
      const font = `${fontSize}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
      ctx.font = font;

      const lineHeight = Math.round(fontSize * 1.6);
      const gutterWidth = lineNumbers
        ? Math.ceil(ctx.measureText(String(lines.length)).width) + 22
        : 0;
      const codePadX = 24;
      const codePadY = 20;
      const headerHeight = controls || title.trim() ? 40 : 0;

      const maxLineWidth = Math.max(
        260,
        ...lines.map((l) => Math.ceil(ctx.measureText(l.replace(/\t/g, "  ")).width))
      );

      const cardW = Math.min(1400, maxLineWidth + gutterWidth + codePadX * 2);
      const cardH = headerHeight + lines.length * lineHeight + codePadY * 2;
      const outerPad = bg.stops ? padding : 0;
      const totalW = cardW + outerPad * 2;
      const totalH = cardH + outerPad * 2;

      targetCanvas.width = Math.round(totalW * exportScale);
      targetCanvas.height = Math.round(totalH * exportScale);
      ctx.save();
      ctx.scale(exportScale, exportScale);

      if (bg.stops) {
        const grad = ctx.createLinearGradient(0, 0, totalW, totalH);
        grad.addColorStop(0, bg.stops[0]);
        grad.addColorStop(1, bg.stops[1]);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, totalW, totalH);
      } else {
        ctx.clearRect(0, 0, totalW, totalH);
      }

      const x0 = outerPad;
      const y0 = outerPad;

      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.35)";
      ctx.shadowBlur = 28;
      ctx.shadowOffsetY = 14;
      ctx.beginPath();
      ctx.roundRect(x0, y0, cardW, cardH, 14);
      ctx.fillStyle = theme.card;
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x0, y0, cardW, cardH, 14);
      ctx.clip();

      if (headerHeight > 0) {
        ctx.fillStyle = theme.chrome;
        ctx.fillRect(x0, y0, cardW, headerHeight);
        if (controls) {
          const dots = ["#ff5f57", "#febc2e", "#28c840"];
          dots.forEach((c, idx) => {
            ctx.beginPath();
            ctx.arc(x0 + 20 + idx * 18, y0 + headerHeight / 2, 5.5, 0, Math.PI * 2);
            ctx.fillStyle = c;
            ctx.fill();
          });
        }
        if (title.trim()) {
          ctx.fillStyle = theme.muted;
          ctx.font = `600 12px ui-sans-serif, system-ui, sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(title.trim(), x0 + cardW / 2, y0 + headerHeight / 2);
        }
      }

      ctx.font = font;
      ctx.textBaseline = "middle";
      lines.forEach((rawLine, idx) => {
        const line = rawLine.replace(/\t/g, "  ");
        const cy = y0 + headerHeight + codePadY + idx * lineHeight + lineHeight / 2;

        if (lineNumbers) {
          ctx.fillStyle = theme.muted;
          ctx.textAlign = "right";
          ctx.fillText(String(idx + 1), x0 + codePadX + gutterWidth - 16, cy);
        }

        ctx.textAlign = "left";
        let cx = x0 + codePadX + gutterWidth;
        const toks = tokenizeLine(line, resolvedLang);
        for (const t of toks) {
          ctx.fillStyle =
            t.kind === "kw"
              ? theme.kw
              : t.kind === "str"
                ? theme.str
                : t.kind === "num"
                  ? theme.num
                  : t.kind === "comment"
                    ? theme.comment
                    : t.kind === "fn"
                      ? theme.fn
                      : theme.text;
          ctx.fillText(t.text, cx, cy);
          cx += ctx.measureText(t.text).width;
        }
      });

      ctx.restore();
      ctx.restore();
      return { width: totalW, height: totalH };
    },
    [lines, resolvedLang, title, controls, lineNumbers, theme, bg, fontSize, padding]
  );

  const [dims, setDims] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const res = drawCanvas(canvas, 1);
    setDims(res);
  }, [drawCanvas]);

  const exportBlob = async (): Promise<Blob> => {
    const c = document.createElement("canvas");
    drawCanvas(c, scale);
    return new Promise<Blob>((resolve, reject) =>
      c.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not encode PNG"))), "image/png")
    );
  };

  const onDownload = async () => {
    try {
      const blob = await exportBlob();
      const base = title.trim().replace(/\.[^.]+$/, "") || "code-snippet";
      downloadBlob(blob, `${base}.png`);
      toast(`Downloaded ${base}.png (${scale}×)`, "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Export failed", "error");
    }
  };

  const onCopyImage = async () => {
    try {
      const blob = await exportBlob();
      if (await copyImageBlob(blob)) toast("Copied image to clipboard", "success");
      else toast("Clipboard image copy was blocked by the browser", "error");
    } catch {
      toast("Could not copy image", "error");
    }
  };

  useToolStatus(
    `${lines.length} lines · ${resolvedLang} · ${dims.width * scale} × ${dims.height * scale} px PNG`
  );

  return (
    <>
      <ToolActions>
        <Button icon={Copy} onClick={onCopyImage}>
          Copy image
        </Button>
        <Button variant="primary" icon={Download} onClick={onDownload}>
          Export PNG
        </Button>
      </ToolActions>

      <ToolLayout
        panelWidth={324}
        panel={
          <>
            <PanelSection title="Source code">
              <Field label="Snippet">
                <Textarea
                  mono
                  rows={7}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                />
              </Field>
              <div className="grid grid-cols-2 gap-2.5">
                <Field label="Language">
                  <Select value={language} onChange={(e) => setLanguage(e.target.value)}>
                    {LANGUAGES.map((l) => (
                      <option key={l} value={l}>
                        {l === "auto" ? `auto (${resolvedLang})` : l}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Window title">
                  <Input value={title} onChange={(e) => setTitle(e.target.value)} />
                </Field>
              </div>
              <div className="flex flex-wrap gap-4 pt-1">
                <Checkbox checked={controls} onChange={setControls} label="Window dots" />
                <Checkbox checked={lineNumbers} onChange={setLineNumbers} label="Line numbers" />
              </div>
            </PanelSection>

            <PanelSection title="Appearance">
              <Field label="Syntax theme">
                <SegmentedControl
                  label="Theme"
                  value={themeId}
                  onChange={setThemeId}
                  options={(Object.keys(THEMES) as ThemeId[]).map((k) => ({
                    value: k,
                    label: THEMES[k].name,
                  }))}
                />
              </Field>
              <Field label="Background">
                <ToggleGroup
                  aria-label="Background"
                  className="flex-wrap gap-2"
                  value={[bgId]}
                  onValueChange={(next) => {
                    if (next[0]) setBgId(next[0] as BgId);
                  }}
                >
                  {(Object.keys(BACKGROUNDS) as BgId[]).map((id) => {
                    const entry = BACKGROUNDS[id];
                    return (
                      <Toggle
                        key={id}
                        value={id}
                        variant="outline"
                        size="xs"
                        aria-label={entry.label}
                        title={entry.label}
                        className={`size-8 min-w-8 rounded-md border-2 p-0 transition-transform data-[pressed]:scale-105 data-[pressed]:border-primary data-[pressed]:ring-2 data-[pressed]:ring-ring/50 ${
                          !entry.stops ? "checker" : ""
                        }`}
                        style={
                          entry.stops
                            ? {
                                background: `linear-gradient(135deg, ${entry.stops[0]}, ${entry.stops[1]})`,
                              }
                            : undefined
                        }
                      />
                    );
                  })}
                </ToggleGroup>
              </Field>
              <Slider
                label="Font size"
                value={fontSize}
                min={10}
                max={28}
                defaultValue={15}
                format={(v) => `${v}px`}
                onChange={setFontSize}
              />
              <Slider
                label="Padding"
                value={padding}
                min={16}
                max={128}
                defaultValue={56}
                format={(v) => `${v}px`}
                onChange={setPadding}
              />
              <Slider
                label="Export scale"
                value={scale}
                min={1}
                max={4}
                defaultValue={2}
                format={(v) => `${v}×`}
                onChange={setScale}
              />
            </PanelSection>
          </>
        }
      >
        <div className="checker flex h-full items-center justify-center overflow-auto p-6">
          <canvas
            ref={canvasRef}
            aria-label="Code snippet image preview"
            className="max-h-full max-w-full rounded-lg border border-ink/20 shadow-md"
          />
        </div>
      </ToolLayout>
    </>
  );
}
