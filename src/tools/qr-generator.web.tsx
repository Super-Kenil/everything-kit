"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Download } from "lucide-react";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ColorInput } from "@/components/tool/kit/color-input";
import { Field, Input, Textarea } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { PanelSection } from "@/components/tool/kit/panel";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Select } from "@/components/tool/kit/select";
import { Slider } from "@/components/tool/kit/slider";
import { presetString, type ToolPreset } from "@/lib/design/helpers";
import { downloadBlob, downloadText } from "@/lib/files/helpers";
import {
  QrTooLongError,
  drawQr,
  makeQr,
  qrPayload,
  qrSvg,
  type QrEcLevel,
  type QrKind,
} from "@/lib/utilities/qr";

const QR_KINDS: Array<{ value: QrKind; label: string }> = [
  { value: "url", label: "Link" },
  { value: "text", label: "Text" },
  { value: "wifi", label: "Wi-Fi" },
  { value: "email", label: "Email" },
  { value: "phone", label: "Phone" },
  { value: "sms", label: "SMS" },
  { value: "vcard", label: "Contact" },
  { value: "geo", label: "Location" },
];

type FieldDef = { key: string; label: string; area?: boolean; options?: string[]; type?: "check" };

const KIND_FIELDS: Record<QrKind, FieldDef[]> = {
  url: [{ key: "url", label: "URL" }],
  text: [{ key: "text", label: "Text", area: true }],
  wifi: [
    { key: "ssid", label: "Network name (SSID)" },
    { key: "password", label: "Password" },
    { key: "security", label: "Security", options: ["WPA", "WEP", "nopass"] },
    { key: "hidden", label: "Hidden network", type: "check" },
  ],
  email: [
    { key: "to", label: "To" },
    { key: "subject", label: "Subject" },
    { key: "body", label: "Message", area: true },
  ],
  phone: [{ key: "phone", label: "Phone number" }],
  sms: [
    { key: "phone", label: "Phone number" },
    { key: "message", label: "Message", area: true },
  ],
  vcard: [
    { key: "first", label: "First name" },
    { key: "last", label: "Last name" },
    { key: "org", label: "Organization" },
    { key: "title", label: "Job title" },
    { key: "phone", label: "Phone" },
    { key: "email", label: "Email" },
    { key: "url", label: "Website" },
  ],
  geo: [
    { key: "lat", label: "Latitude" },
    { key: "lng", label: "Longitude" },
  ],
};

const DEFAULT_FIELDS: Record<string, string> = {
  url: "https://example.com",
  text: "Everything runs in your browser.",
  ssid: "Home Wi-Fi",
  password: "",
  security: "WPA",
  first: "Ada",
  last: "Lovelace",
  lat: "51.5007",
  lng: "-0.1246",
  phone: "+1 415 555 0100",
};

const luminance = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return (((n >> 16) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114) / 255);
};

export default function QrGeneratorTool({ preset }: { preset?: ToolPreset }) {
  const [kind, setKind] = useState<QrKind>(
    presetString(preset, "kind", QR_KINDS.map((k) => k.value)) ?? "url",
  );
  const [fields, setFields] = useState<Record<string, string>>(DEFAULT_FIELDS);
  const [ecLevel, setEcLevel] = useState<QrEcLevel>("M");
  const [fg, setFg] = useState("#111111");
  const [bg, setBg] = useState("#ffffff");
  const [margin, setMargin] = useState(4);
  const [rounded, setRounded] = useState(false);
  const [scale, setScale] = useState(16);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const payload = qrPayload(kind, fields);
  const qr = useMemo(() => {
    if (!payload.trim()) return { matrix: null, error: "Enter some content." };
    try {
      return { matrix: makeQr(payload, ecLevel), error: null };
    } catch (err) {
      return {
        matrix: null,
        error: err instanceof QrTooLongError ? err.message : "Couldn’t create the QR code.",
      };
    }
  }, [payload, ecLevel]);

  const style = { fg, bg, margin, rounded };

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (qr.matrix && ctx) drawQr(ctx, qr.matrix, style, scale);
  }, [qr.matrix, fg, bg, margin, rounded, scale]);

  useToolStatus(
    qr.error || !qr.matrix
      ? { text: qr.error ?? "Enter some content.", tone: "error" }
      : `Version ${qr.matrix.version} · ${qr.matrix.size}×${qr.matrix.size} modules · ${new TextEncoder().encode(payload).length} bytes`,
  );

  const lowContrast =
    /^#[0-9a-f]{6}$/i.test(fg) && /^#[0-9a-f]{6}$/i.test(bg) && luminance(bg) - luminance(fg) < 0.4;

  const panel = (
    <>
      <PanelSection title="Content">
        <Field label="Type">
          {(id) => (
            <Select id={id} value={kind} onChange={(e) => setKind(e.target.value as QrKind)}>
              {QR_KINDS.map((k) => (
                <option value={k.value} key={k.value}>
                  {k.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {KIND_FIELDS[kind].map((f) =>
          f.type === "check" ? (
            <Checkbox
              key={f.key}
              label={f.label}
              checked={fields[f.key] === "true"}
              onChange={(checked) => setFields({ ...fields, [f.key]: String(checked) })}
            />
          ) : f.options ? (
            <Field key={f.key} label={f.label}>
              <SegmentedControl
                label={f.label}
                size="xs"
                value={fields[f.key] || f.options[0]}
                onChange={(val) => setFields({ ...fields, [f.key]: val })}
                options={f.options.map((opt) => ({ value: opt, label: opt === "nopass" ? "Open" : opt }))}
              />
            </Field>
          ) : (
            <Field key={f.key} label={f.label}>
              {(id) =>
                f.area ? (
                  <Textarea
                    id={id}
                    rows={3}
                    value={fields[f.key] ?? ""}
                    onChange={(e) => setFields({ ...fields, [f.key]: e.target.value })}
                  />
                ) : (
                  <Input
                    id={id}
                    value={fields[f.key] ?? ""}
                    onChange={(e) => setFields({ ...fields, [f.key]: e.target.value })}
                  />
                )
              }
            </Field>
          ),
        )}
      </PanelSection>

      <PanelSection title="Style">
        <Field label="Error correction" hint="Higher survives damage and logos, but makes a denser code">
          <SegmentedControl
            label="Error correction"
            value={ecLevel}
            onChange={setEcLevel}
            options={(["L", "M", "Q", "H"] as const).map((lvl) => ({ value: lvl, label: lvl }))}
          />
        </Field>
        <ColorInput label="Foreground" value={fg} onChange={setFg} />
        <ColorInput label="Background" value={bg} onChange={setBg} />
        {lowContrast && (
          <p className="text-xs font-bold text-danger">
            Low contrast: many scanners need a dark code on a light background.
          </p>
        )}
        <Slider
          label="Quiet zone"
          min={0}
          max={10}
          value={margin}
          onChange={setMargin}
          format={(v) => `${v} modules`}
        />
        <Slider
          label="PNG size"
          min={4}
          max={40}
          value={scale}
          onChange={setScale}
          format={(v) => `${v * ((qr.matrix?.size ?? 25) + 2 * margin)}px`}
        />
        <Checkbox label="Round dots" checked={rounded} onChange={setRounded} />
      </PanelSection>
    </>
  );

  return (
    <ToolLayout panel={panel} panelTitle="QR code" panelWidth={320}>
      <ToolActions>
        <CopyButton text={payload} label="Copy content" />
        <Button
          icon={Download}
          disabled={!qr.matrix}
          onClick={() => qr.matrix && downloadText(qrSvg(qr.matrix, style), "qr-code.svg", "image/svg+xml")}
        >
          SVG
        </Button>
        <Button
          variant="primary"
          icon={Download}
          disabled={!qr.matrix}
          onClick={() => canvasRef.current?.toBlob((blob) => blob && downloadBlob(blob, "qr-code.png"), "image/png")}
        >
          PNG
        </Button>
      </ToolActions>

      <div className="flex h-full flex-col items-center justify-center gap-4 p-6">
        {qr.matrix ? (
          <canvas
            ref={canvasRef}
            aria-label={`QR code for ${payload.slice(0, 80)}`}
            className="card max-h-[70vh] max-w-full p-0 [image-rendering:pixelated]"
            style={{ width: Math.min(480, (qr.matrix.size + 2 * margin) * scale) }}
          />
        ) : (
          <p className="card p-6 font-bold">{qr.error}</p>
        )}
        <code className="max-w-xl truncate font-mono text-xs text-secondary">{payload.split("\n")[0]}</code>
      </div>
    </ToolLayout>
  );
}
