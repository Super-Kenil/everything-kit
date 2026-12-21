"use client";

import { Fragment, useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ColorInput } from "@/components/tool/kit/color-input";
import { Dialog } from "@/components/tool/kit/dialog";
import { Notice } from "@/components/tool/kit/display";
import { Field, Input } from "@/components/tool/kit/inputs";
import { NumberInput } from "@/components/tool/kit/number-input";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Slider } from "@/components/tool/kit/slider";
import { Switch } from "@/components/tool/kit/switch";
import { formatBytes } from "@/lib/files/helpers";
import type { PdfEditorSettings, PdfEditorState } from "@/lib/pdf/editor-helpers";
import { parseRanges } from "@/lib/pdf/ranges";
import type { DispatchCommand, PdfOriginalMeta } from "./types";

function DialogSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-3 border-b border-[var(--line-soft)] pb-4 last:border-0">
      <h3 className="label">{title}</h3>
      {children}
    </section>
  );
}

interface BandSettings {
  enabled: boolean;
  text: string;
  size: number;
  color: string;
  align: "left" | "center" | "right";
}

function BandControls({
  label,
  band,
  onChange,
  hint,
}: {
  label: string;
  band: BandSettings;
  onChange: (patch: Partial<BandSettings>) => void;
  hint?: string;
}) {
  return (
    <DialogSection title={label}>
      <Switch label={`Add ${label.toLowerCase()}`} checked={band.enabled} onChange={(v) => onChange({ enabled: v })} />
      {band.enabled && (
        <Fragment>
          <Field label="Text" hint={hint ?? "{n} = page number, {total} = number of pages"}>
            {(id) => <Input id={id} value={band.text} onChange={(e) => onChange({ text: e.currentTarget.value })} />}
          </Field>
          <div className="grid grid-cols-[1fr_auto] items-end gap-3">
            <SegmentedControl
              label={`${label} alignment`}
              value={band.align}
              onChange={(v) => onChange({ align: v })}
              options={[
                { value: "left", label: "Left" },
                { value: "center", label: "Centre" },
                { value: "right", label: "Right" },
              ]}
            />
            <Field label="Size">
              {(id) => (
                <NumberInput id={id} value={band.size} min={5} max={48} onChange={(v) => onChange({ size: v })} className="w-20" />
              )}
            </Field>
          </div>
          <ColorInput label={`${label} colour`} value={band.color} onChange={(v) => onChange({ color: v })} />
        </Fragment>
      )}
    </DialogSection>
  );
}

export function DecorationsDialog({
  open,
  onClose,
  settings,
  dispatch,
}: {
  open: boolean;
  onClose: () => void;
  settings: PdfEditorSettings;
  dispatch: DispatchCommand;
}) {
  const update = (patch: Partial<PdfEditorSettings>, key: string) =>
    dispatch({ type: "setSettings", patch }, `deco:${key}`);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Header, footer and page decorations"
      footer={
        <Button variant="primary" onClick={onClose}>
          Done
        </Button>
      }
      className="max-w-xl"
    >
      <div className="grid max-h-[65vh] gap-4 overflow-x-hidden overflow-y-auto pr-1">
        <p className="text-sm text-[var(--ink-2)]">
          Applied to every page when you export. The pages show a live preview.
        </p>
        <BandControls
          label="Page numbers"
          band={settings.pageNumbers}
          onChange={(p) => update({ pageNumbers: { ...settings.pageNumbers, ...p } }, "pn")}
        />
        {settings.pageNumbers.enabled && (
          <div className="-mt-2 grid grid-cols-2 gap-3">
            <SegmentedControl
              label="Page number position"
              value={settings.pageNumbers.position}
              onChange={(v) => update({ pageNumbers: { ...settings.pageNumbers, position: v } }, "pnpos")}
              options={[
                { value: "top", label: "Top" },
                { value: "bottom", label: "Bottom" },
              ]}
            />
            <Field label="Start at">
              {(id) => (
                <NumberInput
                  id={id}
                  value={settings.pageNumbers.start}
                  min={0}
                  max={99999}
                  onChange={(v) => update({ pageNumbers: { ...settings.pageNumbers, start: v } }, "pnstart")}
                />
              )}
            </Field>
          </div>
        )}
        <BandControls
          label="Header"
          band={settings.header}
          onChange={(p) => update({ header: { ...settings.header, ...p } }, "h")}
        />
        <BandControls
          label="Footer"
          band={settings.footer}
          onChange={(p) => update({ footer: { ...settings.footer, ...p } }, "f")}
        />
        <DialogSection title="Watermark">
          <Switch
            label="Add a watermark"
            checked={settings.watermark.enabled}
            onChange={(v) => update({ watermark: { ...settings.watermark, enabled: v } }, "wm")}
          />
          {settings.watermark.enabled && (
            <Fragment>
              <Field label="Watermark text">
                {(id) => (
                  <Input
                    id={id}
                    value={settings.watermark.text}
                    onChange={(e) => update({ watermark: { ...settings.watermark, text: e.currentTarget.value } }, "wmt")}
                  />
                )}
              </Field>
              <Slider
                label="Size"
                value={settings.watermark.size}
                min={12}
                max={160}
                onChange={(v) => update({ watermark: { ...settings.watermark, size: v } }, "wms")}
                format={(v) => `${v} pt`}
              />
              <Slider
                label="Angle"
                value={settings.watermark.angle}
                min={-90}
                max={90}
                onChange={(v) => update({ watermark: { ...settings.watermark, angle: v } }, "wma")}
                format={(v) => `${v}°`}
                defaultValue={45}
              />
              <Slider
                label="Opacity"
                value={Math.round(100 * settings.watermark.opacity)}
                min={5}
                max={100}
                onChange={(v) => update({ watermark: { ...settings.watermark, opacity: v / 100 } }, "wmo")}
                format={(v) => `${v}%`}
              />
              <ColorInput
                label="Watermark colour"
                value={settings.watermark.color}
                onChange={(v) => update({ watermark: { ...settings.watermark, color: v } }, "wmc")}
              />
            </Fragment>
          )}
        </DialogSection>
        <DialogSection title="Page border">
          <Switch
            label="Draw a border"
            checked={settings.border.enabled}
            onChange={(v) => update({ border: { ...settings.border, enabled: v } }, "b")}
          />
          {settings.border.enabled && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Width (pt)">
                {(id) => (
                  <NumberInput
                    id={id}
                    value={settings.border.width}
                    min={0.5}
                    max={30}
                    step={0.5}
                    onChange={(v) => update({ border: { ...settings.border, width: v } }, "bw")}
                  />
                )}
              </Field>
              <Field label="Inset (pt)">
                {(id) => (
                  <NumberInput
                    id={id}
                    value={settings.border.inset}
                    min={0}
                    max={200}
                    onChange={(v) => update({ border: { ...settings.border, inset: v } }, "bi")}
                  />
                )}
              </Field>
              <ColorInput
                label="Border colour"
                value={settings.border.color}
                onChange={(v) => update({ border: { ...settings.border, color: v } }, "bc")}
                className="col-span-2"
              />
            </div>
          )}
        </DialogSection>
        <DialogSection title="Background and margins">
          <Checkbox
            label="Background colour (painted under the page content)"
            checked={!!settings.background}
            onChange={(v) => update({ background: v ? "#fff8e0" : null }, "bg")}
          />
          {settings.background && (
            <ColorInput label="Background colour" value={settings.background} onChange={(v) => update({ background: v }, "bgc")} />
          )}
          <Field label="Extra margin around every page (pt)" hint="Enlarges the pages; the content stays the same size.">
            {(id) => <NumberInput id={id} value={settings.margins} min={0} max={288} onChange={(v) => update({ margins: v }, "m")} />}
          </Field>
        </DialogSection>
      </div>
    </Dialog>
  );
}

export function PropertiesDialog({
  open,
  onClose,
  info,
  metadata,
  settings,
  dispatch,
}: {
  open: boolean;
  onClose: () => void;
  info: {
    name: string;
    pages: number;
    version: string;
    bytes: number;
    encrypted: boolean;
    hasForms: boolean;
    xfa: boolean;
    scripts: boolean;
    attachments: number;
    original: PdfOriginalMeta;
  } | null;
  metadata: PdfEditorState["metadata"];
  settings: PdfEditorSettings;
  dispatch: DispatchCommand;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Document properties"
      footer={
        <Button variant="primary" onClick={onClose}>
          Done
        </Button>
      }
      className="max-w-lg"
    >
      <div className="grid max-h-[65vh] gap-4 overflow-x-hidden overflow-y-auto pr-1">
        {info && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-[var(--ink-3)]">File</dt>
            <dd className="truncate">{info.name}</dd>
            <dt className="text-[var(--ink-3)]">Pages</dt>
            <dd>{info.pages}</dd>
            <dt className="text-[var(--ink-3)]">Size</dt>
            <dd>{formatBytes(info.bytes)}</dd>
            <dt className="text-[var(--ink-3)]">PDF version</dt>
            <dd>{info.version}</dd>
            <dt className="text-[var(--ink-3)]">Contains</dt>
            <dd>
              {[
                info.encrypted && "encryption (removed)",
                info.hasForms && "form fields",
                info.xfa && "XFA form",
                info.scripts && "JavaScript (never run)",
                info.attachments && `${info.attachments} attachment(s)`,
              ]
                .filter(Boolean)
                .join(", ") || "nothing unusual"}
            </dd>
            {info.original.producer && (
              <Fragment>
                <dt className="text-[var(--ink-3)]">Made with</dt>
                <dd className="truncate">{info.original.producer}</dd>
              </Fragment>
            )}
          </dl>
        )}
        <DialogSection title="Metadata (written on export)">
          {(["title", "author", "subject", "keywords"] as const).map((key) => (
            <Field
              key={key}
              label={key[0].toUpperCase() + key.slice(1)}
              hint={
                key === "keywords"
                  ? "Comma-separated"
                  : metadata[key]
                    ? undefined
                    : info?.original[key]
                      ? `Current: ${info.original[key]}`
                      : undefined
              }
            >
              {(id) => (
                <Input
                  id={id}
                  value={metadata[key]}
                  placeholder={info?.original[key] || ""}
                  onChange={(e) =>
                    dispatch({ type: "setMetadata", patch: { [key]: e.currentTarget.value } }, `meta:${key}`)
                  }
                />
              )}
            </Field>
          ))}
        </DialogSection>
        <DialogSection title="Privacy">
          <Checkbox
            label="Remove all metadata, attached files and document scripts on export"
            checked={settings.sanitizeMetadata}
            onChange={(v) => dispatch({ type: "setSettings", patch: { sanitizeMetadata: v } })}
          />
          <p className="text-xs text-[var(--ink-3)]">
            Removes the title, author, dates, producer, XMP metadata, attachments, named JavaScript and open actions. Fields you type above are written after the clean-up.
          </p>
        </DialogSection>
      </div>
    </Dialog>
  );
}

export type ExportRequest =
  | { kind: "all" }
  | { kind: "pages"; ids: string[] }
  | { kind: "split"; groups: string[][] };

export function ExportPdfDialog({
  open,
  onClose,
  pageIds,
  selectedIds,
  settings,
  hasForms,
  redactedPages,
  onExport,
  dispatch,
}: {
  open: boolean;
  onClose: () => void;
  pageIds: string[];
  selectedIds: string[];
  settings: PdfEditorSettings;
  hasForms: boolean;
  redactedPages: number;
  onExport: (req: ExportRequest) => void;
  dispatch: DispatchCommand;
}) {
  const [mode, setMode] = useState<"all" | "range" | "split">("all");
  const [rangeText, setRangeText] = useState("");
  const [chunkSize, setChunkSize] = useState(1);

  useEffect(() => {
    if (open && selectedIds.length > 1) {
      setMode("range");
      setRangeText(
        selectedIds
          .map((id) => pageIds.indexOf(id) + 1)
          .sort((a, b) => a - b)
          .join(", "),
      );
    }
  }, [open, selectedIds, pageIds]);

  let rangeError: string | null = null;
  let parsedGroups: number[][] = [];
  if (mode === "range") {
    try {
      parsedGroups = parseRanges(rangeText || "1", pageIds.length);
    } catch (err) {
      rangeError = (err as Error).message;
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Export PDF"
      className="max-w-lg"
      footer={
        <Fragment>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!!rangeError}
            onClick={() => {
              if (mode === "all") onExport({ kind: "all" });
              else if (mode === "range") {
                onExport({ kind: "pages", ids: parsedGroups.flat().map((idx) => pageIds[idx]) });
              } else {
                const groups = Array.from({ length: Math.ceil(pageIds.length / chunkSize) }, (_, i) =>
                  pageIds.slice(i * chunkSize, i * chunkSize + chunkSize),
                );
                onExport({ kind: "split", groups });
              }
            }}
          >
            {mode === "split" ? "Download ZIP" : "Download PDF"}
          </Button>
        </Fragment>
      }
    >
      <div className="grid gap-4">
        <SegmentedControl
          label="What to export"
          value={mode}
          onChange={setMode}
          options={[
            { value: "all", label: "Whole document" },
            { value: "range", label: "Some pages" },
            { value: "split", label: "Split" },
          ]}
        />
        {mode === "range" && (
          <Field label="Pages" hint={rangeError ?? "e.g. 1-3, 5, 8-  (extracts them into one PDF)"}>
            {(id) => (
              <Input
                id={id}
                value={rangeText}
                onChange={(e) => setRangeText(e.currentTarget.value)}
                placeholder="1-3, 5"
                aria-invalid={!!rangeError}
              />
            )}
          </Field>
        )}
        {mode === "split" && (
          <Field label="Pages per file" hint={`${Math.ceil(pageIds.length / chunkSize)} PDFs in a ZIP`}>
            {(id) => (
              <NumberInput id={id} value={chunkSize} min={1} max={pageIds.length} onChange={setChunkSize} />
            )}
          </Field>
        )}
        {hasForms && (
          <Checkbox
            label="Flatten form fields (values become regular page content)"
            checked={settings.flattenForms}
            onChange={(v) => dispatch({ type: "setSettings", patch: { flattenForms: v } })}
          />
        )}
        <Checkbox
          label="Remove metadata, attachments and scripts"
          checked={settings.sanitizeMetadata}
          onChange={(v) => dispatch({ type: "setSettings", patch: { sanitizeMetadata: v } })}
        />
        {redactedPages > 0 && (
          <Notice tone="warning">
            {redactedPages} page{redactedPages > 1 ? "s have" : " has"} redactions. Those pages are rebuilt from a 200 dpi image with the boxes burned in, so the hidden content is gone from the file. Text on those pages can no longer be selected or searched.
          </Notice>
        )}
        <p className="text-xs text-[var(--ink-3)]">The PDF is built on this device. Nothing is uploaded.</p>
      </div>
    </Dialog>
  );
}

export function PasswordDialog({
  open,
  name,
  error,
  onSubmit,
  onCancel,
}: {
  open: boolean;
  name: string;
  error: string | null;
  onSubmit: (password: string) => void;
  onCancel: () => void;
}) {
  const [pw, setPw] = useState("");
  useEffect(() => {
    setPw("");
  }, [open]);

  return (
    <Dialog
      open={open}
      onClose={onCancel}
      title="Password required"
      className="max-w-md"
      footer={
        <Fragment>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => onSubmit(pw)} disabled={!pw}>
            Open
          </Button>
        </Fragment>
      }
    >
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (pw) onSubmit(pw);
        }}
      >
        <p className="text-sm">
          <strong className="break-all">{name}</strong> is protected with a password. It is decrypted on this device.
        </p>
        <Field label="Password" hint={error ?? undefined}>
          {(id) => (
            <Input
              id={id}
              type="password"
              autoFocus
              value={pw}
              onChange={(e) => setPw(e.currentTarget.value)}
              aria-invalid={!!error}
              autoComplete="off"
            />
          )}
        </Field>
      </form>
    </Dialog>
  );
}

const SHORTCUTS: Array<[string, string]> = [
  ["V", "Select"],
  ["E", "Edit existing text"],
  ["T", "Add text"],
  ["P", "Pen"],
  ["H", "Highlight"],
  ["R", "Rectangle"],
  ["X", "Redact"],
  ["mod+Z / mod+shift+Z", "Undo / redo"],
  ["mod+C / mod+V / mod+D", "Copy / paste / duplicate"],
  ["Delete", "Delete selection"],
  ["Arrow keys", "Nudge 1 pt (Shift: 10 pt)"],
  ["mod+F", "Search"],
  ["mod+S", "Export"],
  ["mod+ +/-/0", "Zoom in / out / 100%"],
  ["Page Up / Down", "Previous / next page"],
  ["Esc", "Deselect, back to Select"],
];

export function HelpDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="PDF editor help"
      footer={
        <Button variant="primary" onClick={onClose}>
          Close
        </Button>
      }
      className="max-w-2xl"
    >
      <div className="grid max-h-[65vh] gap-5 overflow-x-hidden overflow-y-auto pr-1 text-sm">
        <DialogSection title="Keyboard shortcuts">
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1">
            {SHORTCUTS.map(([combo, desc]) => (
              <div className="contents" key={combo}>
                <dt className="font-mono text-xs font-bold">{combo.replaceAll("mod", "Ctrl/⌘")}</dt>
                <dd>{desc}</dd>
              </div>
            ))}
          </dl>
        </DialogSection>
        <DialogSection title="What is supported">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              New text, images, signatures, shapes, drawings, highlights, comments and links are added as real PDF content (text stays selectable; comments and links are standard PDF annotations).
            </li>
            <li>Page order, rotation, crop, inserted and deleted pages; merging other PDFs; extracting and splitting.</li>
            <li>Filling AcroForm fields (text, checkbox, radio, list) and optional flattening.</li>
            <li>
              Redaction removes content for real: redacted pages are rebuilt from an image with the boxes burned in, and the old page objects are deleted from the file.
            </li>
          </ul>
        </DialogSection>
        <DialogSection title="Honest limits">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <strong>Editing existing text is a visual replacement.</strong> PDFs store positioned glyphs, not paragraphs. The editor covers the old words with their background colour and draws your new text on top in the closest built-in font. The original stays in the file unless you also choose “erase the original”, which flattens that page.
            </li>
            <li>
              Built-in fonts are Helvetica, Times and Courier (Latin characters). Other scripts are replaced with “?” and you are told; use Office → PDF or Print for those.
            </li>
            <li>XFA forms, digital (certificate) signatures and PDF JavaScript are not supported. Signatures here are visual images.</li>
            <li>Redacted pages lose selectable text and become larger; very complex pages are rendered at 200 dpi.</li>
            <li>Encrypted PDFs are decrypted on this device and saved without a password.</li>
            <li>
              “Keep a recovery copy” stores the open PDFs and your edits in this browser (IndexedDB) so an interrupted session can be restored. It never leaves the device; closing the document deletes it, and you can turn it off in the status bar.
            </li>
          </ul>
        </DialogSection>
      </div>
    </Dialog>
  );
}
