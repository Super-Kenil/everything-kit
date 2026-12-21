"use client";

import { useState } from "react";
import { Download, PanelTop, X } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ColorInput } from "@/components/tool/kit/color-input";
import { ErrorNotice } from "@/components/tool/kit/display";
import { FileDropZone } from "@/components/tool/kit/files";
import { Field, Input } from "@/components/tool/kit/inputs";
import { NumberInput } from "@/components/tool/kit/number-input";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Slider } from "@/components/tool/kit/slider";
import { toast } from "@/components/tool/kit/toast";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { usePdfFile } from "@/components/tool/pdf-kit";
import { presetString } from "@/lib/design/helpers";
import { baseName } from "@/lib/files";
import { COMMON_ERRORS, describeError, downloadBlob } from "@/lib/files/helpers";
import { pdfBlob, pdfOps } from "@/lib/pdf/ops";

const SLOTS = ["top-left", "top-center", "top-right", "bottom-left", "bottom-center", "bottom-right"] as const;
const SLOT_PRESETS: Record<"header-footer" | "date" | "bates", Record<string, string>> = {
  "header-footer": { "top-left": "{file}", "top-right": "{date}", "bottom-center": "Page {page} of {pages}" },
  date: { "top-right": "{date} {time}" },
  bates: { "bottom-right": "{bates}" },
};

export default function PdfStampTool({
  initial,
  preset,
}: {
  initial?: { files?: File[] };
  preset?: Record<string, unknown>;
}) {
  const mode = presetString(preset, "mode", ["header-footer", "date", "bates"] as const) ?? "header-footer";
  const pdf = usePdfFile(initial);
  const [slots, setSlots] = useState<Record<string, string>>(SLOT_PRESETS[mode]);
  const [size, setSize] = useState(9);
  const [margin, setMargin] = useState(28);
  const [color, setColor] = useState("#333333");
  const [font, setFont] = useState<"Helvetica" | "Times" | "Courier">(mode === "bates" ? "Courier" : "Helvetica");
  const [pages, setPages] = useState("all");
  const [startAt, setStartAt] = useState(1);
  const [batesPrefix, setBatesPrefix] = useState("DOC-");
  const [batesDigits, setBatesDigits] = useState(6);
  const [dateStr, setDateStr] = useState(() => new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);

  useToolStatus(pdf.file ? `${pdf.pages} pages` : "Open a PDF");

  const handleApply = async () => {
    if (!pdf.file) return;
    setBusy(true);
    pdf.setError(null);
    try {
      const parsedDate = new Date(`${dateStr}T${new Date().toTimeString().slice(0, 8)}`);
      const res = await pdfOps.call<{ bytes: Uint8Array; replaced: number }>("stamp", {
        file: pdf.file,
        opts: {
          slots,
          size,
          margin,
          color,
          font,
          pages,
          startAt,
          batesPrefix,
          batesDigits,
          fileName: pdf.file.name,
          date: Number.isFinite(parsedDate.getTime()) ? parsedDate : new Date(),
        },
      });
      downloadBlob(pdfBlob(res.bytes), `${baseName(pdf.file.name)}-${mode === "bates" ? "bates" : "stamped"}.pdf`);
      toast(
        res.replaced
          ? `Saved: ${res.replaced} character(s) the built-in PDF font can’t draw were replaced with “?”`
          : "Saved",
        res.replaced ? "info" : "success",
      );
    } catch (err) {
      pdf.setError(
        describeError(err, {
          ...COMMON_ERRORS.pdfExport,
          reason: (err as Error)?.message || COMMON_ERRORS.pdfExport.reason,
        }),
      );
    } finally {
      setBusy(false);
    }
  };

  if (!pdf.file) {
    return (
      <ToolPage>
        <FileDropZone
          onFiles={(files) => files[0] && pdf.setFile(files[0])}
          accept=".pdf,application/pdf"
          title="Drop a PDF"
          hint="Add headers, footers, dates or Bates numbers to every page."
          icon={PanelTop}
        />
        {pdf.error && <ErrorNotice error={pdf.error} />}
      </ToolPage>
    );
  }

  return (
    <ToolPage wide>
      <ToolActions>
        <Button variant="ghost" icon={X} onClick={pdf.reset}>
          Close
        </Button>
        <Button variant="primary" icon={Download} loading={busy} onClick={() => void handleApply()}>
          Apply & download
        </Button>
      </ToolActions>
      {pdf.error && <ErrorNotice error={pdf.error} />}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <section className="card flex flex-col gap-3 p-4">
          <p className="text-sm">
            <b>{pdf.file.name}</b> · {pdf.pages} pages
          </p>
          <div className="grid grid-cols-3 gap-2">
            {SLOTS.map((slot) => (
              <Field key={slot} label={slot.replace("-", " ")}>
                {(id) => (
                  <Input
                    id={id}
                    value={slots[slot] ?? ""}
                    onChange={(e) => setSlots({ ...slots, [slot]: e.target.value })}
                    placeholder="-"
                    className="font-mono text-xs"
                  />
                )}
              </Field>
            ))}
          </div>
          <p className="text-xs">
            Tokens: <code className="font-mono">{"{page} {pages} {date} {isodate} {time} {file} {bates}"}</code>
          </p>
        </section>
        <section className="card flex flex-col gap-3 p-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Pages" hint="all, 2-, odd, 1-3, 7">
              {(id) => <Input id={id} value={pages} onChange={(e) => setPages(e.target.value)} className="font-mono" />}
            </Field>
            <Field label="Start numbering at">
              {(id) => <NumberInput id={id} value={startAt} min={0} max={9999999} onChange={setStartAt} />}
            </Field>
            <Field label="Date">
              {(id) => <Input id={id} type="date" value={dateStr} onChange={(e) => setDateStr(e.target.value)} />}
            </Field>
            <Field label="Font">
              <SegmentedControl
                label="Font"
                size="xs"
                value={font}
                onChange={setFont}
                options={[
                  { value: "Helvetica", label: "Sans" },
                  { value: "Times", label: "Serif" },
                  { value: "Courier", label: "Mono" },
                ]}
              />
            </Field>
            {(mode === "bates" || Object.values(slots).some((v) => v?.includes("{bates}"))) && (
              <>
                <Field label="Bates prefix">
                  {(id) => (
                    <Input id={id} value={batesPrefix} onChange={(e) => setBatesPrefix(e.target.value)} className="font-mono" />
                  )}
                </Field>
                <Field label="Digits">
                  {(id) => <NumberInput id={id} value={batesDigits} min={1} max={12} onChange={setBatesDigits} />}
                </Field>
              </>
            )}
          </div>
          <Slider label="Text size" min={6} max={24} value={size} onChange={setSize} format={(v) => `${v} pt`} />
          <Slider label="Margin" min={8} max={72} value={margin} onChange={setMargin} format={(v) => `${v} pt`} />
          <ColorInput label="Color" value={color} onChange={setColor} />
        </section>
      </div>
      <section className="card p-4" aria-label="Preview of the first stamped page">
        <span className="label">First page preview</span>
        <div
          className="relative mx-auto mt-3 aspect-[8.5/11] w-full max-w-[340px] border border-border bg-white text-[#333] shadow-[var(--sh)]"
          style={{
            fontFamily: font === "Courier" ? "monospace" : font === "Times" ? "serif" : "sans-serif",
            fontSize: Math.max(8, size),
            color,
          }}
        >
          {SLOTS.map((slot) => {
            const [vAlign, hAlign] = slot.split("-") as ["top" | "bottom", "left" | "center" | "right"];
            const raw = slots[slot];
            if (!raw?.trim()) return null;
            const formatted = raw
              .replace(/\{page\}/g, String(startAt))
              .replace(/\{pages\}/g, String(startAt + pdf.pages - 1))
              .replace(/\{file\}/g, pdf.file!.name)
              .replace(/\{date\}/g, new Date(dateStr).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }))
              .replace(/\{isodate\}/g, dateStr)
              .replace(/\{time\}/g, new Date().toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }))
              .replace(/\{bates\}/g, `${batesPrefix}${String(startAt).padStart(batesDigits, "0")}`);
            return (
              <span
                key={slot}
                className="absolute max-w-[45%] truncate"
                style={{
                  [vAlign]: margin / 3,
                  ...(hAlign === "center" ? { left: "50%", transform: "translateX(-50%)" } : { [hAlign]: margin / 3 }),
                }}
              >
                {formatted}
              </span>
            );
          })}
          <div className="absolute inset-x-8 top-16 flex flex-col gap-2" aria-hidden="true">
            {[90, 70, 85, 60, 80, 75].map((w, idx) => (
              <span key={idx} className="h-2 rounded-full bg-[#ddd]" style={{ width: `${w}%` }} />
            ))}
          </div>
        </div>
      </section>
    </ToolPage>
  );
}
