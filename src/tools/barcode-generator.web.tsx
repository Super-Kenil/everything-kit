"use client";

import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ColorInput } from "@/components/tool/kit/color-input";
import { Field, Input } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Slider } from "@/components/tool/kit/slider";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { downloadBlob, downloadText, presetString, type ToolPreset } from "@/lib/design/helpers";
import { BarcodeError, barcodeSvg, encodeBarcode } from "@/lib/utilities/barcode";

const FORMATS = [
  { value: "code128", label: "Code 128", sample: "JELLYKIT-2025", hint: "Letters, digits and symbols, shipping labels, inventory" },
  { value: "ean13", label: "EAN-13", sample: "400638133393", hint: "12 digits: retail products (check digit added)" },
  { value: "upca", label: "UPC-A", sample: "03600029145", hint: "11 digits: US/Canada retail (check digit added)" },
  { value: "ean8", label: "EAN-8", sample: "9638507", hint: "7 digits: small packages (check digit added)" },
  { value: "code39", label: "Code 39", sample: "ABC-1234", hint: "A–Z, 0–9 and - . $ / + % space" },
];

export default function BarcodeGenerator({ preset }: { preset?: ToolPreset }) {
  const [format, setFormat] = useState(presetString(preset, "format", FORMATS.map((item) => item.value) as string[]) ?? "code128");
  const [value, setValue] = useState(FORMATS.find((item) => item.value === format)!.sample);
  const [barWidth, setBarWidth] = useState(3);
  const [height, setHeight] = useState(110);
  const [showText, setShowText] = useState(true);
  const [fg, setFg] = useState("#111111");
  const [bg, setBg] = useState("#ffffff");

  const result = useMemo(() => {
    try {
      return { svg: barcodeSvg(encodeBarcode(format, value), { module: barWidth, height, showText, fg, bg }), error: null };
    } catch (error) {
      return { svg: "", error: error instanceof BarcodeError ? error.message : "Couldn’t encode this value." };
    }
  }, [format, value, barWidth, height, showText, fg, bg]);

  useToolStatus(result.error ? { text: result.error, tone: "error" } : `${FORMATS.find((item) => item.value === format)!.label} ready`);

  const savePng = () => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 2 * image.width;
      canvas.height = 2 * image.height;
      const ctx = canvas.getContext("2d")!;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => blob && downloadBlob(blob, `barcode-${format}.png`), "image/png");
    };
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(result.svg)}`;
  };

  return (
    <ToolPage wide>
      <ToolActions>
        <Button icon={Download} disabled={!result.svg} onClick={() => downloadText(result.svg, `barcode-${format}.svg`, "image/svg+xml")}>
          SVG
        </Button>
        <Button variant="primary" icon={Download} disabled={!result.svg} onClick={savePng}>
          PNG
        </Button>
      </ToolActions>
      <section className="card flex flex-col gap-4 p-5">
        <SegmentedControl
          label="Format"
          value={format}
          onChange={(next) => {
            setFormat(next);
            setValue(FORMATS.find((item) => item.value === next)!.sample);
          }}
          options={FORMATS.map((item) => ({ value: item.value, label: item.label }))}
        />
        <Field label="Value" hint={FORMATS.find((item) => item.value === format)!.hint}>
          {(id) => <Input id={id} value={value} onChange={(e) => setValue(e.target.value)} aria-invalid={!!result.error} className="h-11 font-mono text-[17px]" />}
        </Field>
      </section>
      <div className="card checker flex min-h-[220px] items-center justify-center overflow-auto p-6">
        {result.error ? (
          <p className="bg-surface p-3 font-bold text-danger">{result.error}</p>
        ) : (
          <div aria-label={`Barcode for ${value}`} role="img" dangerouslySetInnerHTML={{ __html: result.svg }} />
        )}
      </div>
      <section className="card grid gap-4 p-5 md:grid-cols-3">
        <Slider label="Bar width" min={1} max={6} value={barWidth} onChange={setBarWidth} format={(v) => `${v}px`} />
        <Slider label="Height" min={40} max={240} value={height} onChange={setHeight} format={(v) => `${v}px`} />
        <div className="flex flex-col gap-2">
          <Checkbox label="Show text" checked={showText} onChange={setShowText} />
          <ColorInput label="Bars" value={fg} onChange={setFg} />
          <ColorInput label="Background" value={bg} onChange={setBg} />
        </div>
      </section>
    </ToolPage>
  );
}
