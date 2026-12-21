"use client";

import { Fragment, useMemo, useState } from "react";
import { Download, Image as ImageIcon, RotateCcw } from "lucide-react";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { FileDropZone } from "@/components/tool/kit/files";
import { Field } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { PanelSection } from "@/components/tool/kit/panel";
import { Select } from "@/components/tool/kit/select";
import { Slider } from "@/components/tool/kit/slider";
import { ASCII_RAMPS, pixelsOf, toAscii, type AsciiRamp } from "@/lib/text/ascii";
import { downloadBlob, downloadText } from "@/lib/text/helpers";
import { useIncomingFiles } from "@/lib/use-files";

const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);

export default function ImageAsciiTool() {
  const [file, setFile] = useState<File | null>(null);
  const [bmp, setBmp] = useState<ImageBitmap | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [cols, setCols] = useState(100);
  const [ramp, setRamp] = useState<AsciiRamp>("standard");
  const [invert, setInvert] = useState(false);
  const [color, setColor] = useState(false);

  const px = useMemo(() => (bmp ? pixelsOf(bmp, 800) : null), [bmp]);
  const art = useMemo(() => (px ? toAscii(px.data, px.width, px.height, cols, { ramp, invert, color }) : null), [px, cols, ramp, invert, color]);
  const text = art ? art.lines.join("\n") : "";

  const open = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    try {
      const next = await createImageBitmap(f, { imageOrientation: "from-image" });
      setBmp(next);
      setFile(f);
      setErr(null);
    } catch {
      setErr("This file couldn’t be opened as an image.");
    }
  };

  useIncomingFiles(open);
  useToolStatus(err ? { text: err, tone: "error" } : art ? `${cols} × ${art.lines.length} characters` : "Drop an image");

  const exportPng = () => {
    if (!art || !file) return;
    const probe = document.createElement("canvas").getContext("2d")!;
    probe.font = "12px ui-monospace, Menlo, Consolas, monospace";
    const cw = probe.measureText("M").width;
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(cw * cols + 24);
    canvas.height = Math.ceil(12 * art.lines.length + 24);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = invert ? "#000" : "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.font = probe.font;
    ctx.textBaseline = "top";
    art.lines.forEach((line, r) => {
      [...line].forEach((ch, c) => {
        ctx.fillStyle = art.colors ? art.colors[r][c] : invert ? "#fff" : "#000";
        ctx.fillText(ch, 12 + c * cw, 12 + 12 * r);
      });
    });
    canvas.toBlob((blob) => blob && downloadBlob(blob, `${file.name.replace(/\.[^.]+$/, "")}-ascii.png`), "image/png");
  };

  if (!bmp) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6">
        <FileDropZone
          onFiles={open}
          accept="image/*"
          title="Drop an image"
          hint="High-contrast images and portraits give the clearest ASCII art."
          icon={ImageIcon}
        />
        {err && <p className="text-sm font-bold text-danger">{err}</p>}
      </div>
    );
  }

  const base = file?.name.replace(/\.[^.]+$/, "") ?? "image";

  const panel = (
    <Fragment>
      <PanelSection title="Characters">
        <Slider label="Width" min={20} max={300} value={cols} onChange={setCols} format={(v) => `${v} chars`} />
        <Field label="Character set">
          {(id) => (
            <Select id={id} value={ramp} onChange={(e) => setRamp(e.target.value as AsciiRamp)}>
              {(Object.keys(ASCII_RAMPS) as AsciiRamp[]).map((k) => (
                <option value={k} key={k}>
                  {`${k[0].toUpperCase() + k.slice(1)}: ${ASCII_RAMPS[k].trim().slice(0, 12)}`}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Checkbox label="Light text on dark background" checked={invert} onChange={setInvert} />
        <Checkbox label="Colour (HTML and PNG)" checked={color} onChange={setColor} />
      </PanelSection>
      <PanelSection title="Export">
        <CopyButton text={text} label="Copy text" />
        <Button size="sm" icon={Download} onClick={() => downloadText(text + "\n", `${base}-ascii.txt`)}>
          Text file
        </Button>
        <Button
          size="sm"
          icon={Download}
          onClick={() => {
            const body = art?.colors
              ? art.lines.map((l, r) => [...l].map((ch, c) => `<span style="color:${art.colors![r][c]}">${esc(ch)}</span>`).join("")).join("\n")
              : esc(text);
            downloadText(
              `<!doctype html><meta charset="utf-8"><title>ASCII art</title><pre style="font:10px/1 ui-monospace,Menlo,Consolas,monospace;background:${invert ? "#000" : "#fff"};color:${invert ? "#fff" : "#000"};padding:16px">${body}</pre>\n`,
              `${base}-ascii.html`,
              "text/html;charset=utf-8",
            );
          }}
        >
          HTML
        </Button>
      </PanelSection>
    </Fragment>
  );

  return (
    <ToolLayout panel={panel} panelTitle="ASCII">
      <ToolActions>
        <Button variant="ghost" icon={RotateCcw} onClick={() => (setBmp(null), setFile(null))}>
          New image
        </Button>
        <Button variant="primary" icon={Download} onClick={exportPng}>
          Export PNG
        </Button>
      </ToolActions>
      <div className="h-full overflow-auto p-4">
        <pre
          aria-label="ASCII art"
          className="w-max border border-border p-3 font-mono leading-none"
          style={{ fontSize: Math.max(4, Math.min(12, 1100 / cols)), background: invert ? "#000" : "#fff", color: invert ? "#fff" : "#000" }}
        >
          {art?.colors
            ? art.lines.map((line, r) => (
                <span key={r}>
                  {[...line].map((ch, c) => (
                    <span style={{ color: art.colors![r][c] }} key={c}>
                      {ch}
                    </span>
                  ))}
                  {"\n"}
                </span>
              ))
            : text}
        </pre>
      </div>
    </ToolLayout>
  );
}
