"use client";

import { useEffect, useMemo, useState } from "react";
import { Dices, Lock, LockOpen, Pipette } from "lucide-react";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { useHotkey } from "@/components/tool/kit/hooks";
import { Input } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Slider } from "@/components/tool/kit/slider";
import { Tabs } from "@/components/tool/kit/tabs";
import { toast } from "@/components/tool/kit/toast";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { cn } from "@/lib/utils";
import { Button as ShadcnButton } from "@/components/ui/button";
import {
  ColorPicker,
  ColorPickerArea,
  ColorPickerAreaCanvas,
  ColorPickerAreaThumb,
  ColorPickerSlider,
  ColorPickerSliderThumb,
} from "@/components/ui/color-picker";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Toggle } from "@/components/ui/toggle";
import {
  formatHsl,
  formatHsv,
  formatRgb,
  harmony,
  hslToRgb,
  parseColor,
  randomColor,
  readableTextOn,
  rgbToHex,
  rgbToHsl,
  scale,
  shades,
  tints,
  type HarmonyKind,
  type RGBA,
} from "@/lib/design/color";
import { copyText, presetString, type ToolPreset } from "@/lib/design/helpers";

interface EyeDropperResult {
  sRGBHex: string;
}

function Swatch({
  color,
  label,
  className,
  onSelect,
  size = "md",
}: {
  color: RGBA;
  label?: string;
  className?: string;
  onSelect?: (c: RGBA) => void;
  size?: "sm" | "md" | "lg";
}) {
  const hex = rgbToHex(color);
  const fg = rgbToHex(readableTextOn(color));
  return (
    <ShadcnButton
      type="button"
      variant="ghost"
      onClick={async () => {
        if (onSelect) {
          onSelect(color);
        } else if (await copyText(hex)) {
          toast(`Copied ${hex}`);
        }
      }}
      title={onSelect ? `Use ${hex}` : `Copy ${hex}`}
      aria-label={`${label ? `${label} ` : ""}${hex}${onSelect ? ", use this color" : ", copy"}`}
      className={cn(
        "group relative flex h-auto w-full min-w-0 flex-col items-stretch justify-end overflow-hidden rounded-md border border-black/20 p-0 text-left font-normal transition-transform hover:scale-[1.02] hover:bg-transparent",
        size === "sm" ? "h-10" : size === "md" ? "h-16" : "h-24",
        className
      )}
      style={{ background: hex }}
    >
      <span
        className="truncate px-1.5 pb-1 font-mono text-2xs opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
        style={{ color: fg }}
      >
        {label && <span className="mr-1 opacity-70">{label}</span>}
        {hex}
      </span>
    </ShadcnButton>
  );
}

const HARMONY_OPTIONS: { value: HarmonyKind; label: string }[] = [
  { value: "complementary", label: "Complementary" },
  { value: "analogous", label: "Analogous" },
  { value: "triadic", label: "Triadic" },
  { value: "split", label: "Split" },
  { value: "tetradic", label: "Tetradic" },
  { value: "monochromatic", label: "Mono" },
];

function ConvertTab({ color, setColor }: { color: RGBA; setColor: (c: RGBA) => void }) {
  const [raw, setRaw] = useState(() => rgbToHex(color));
  const [invalid, setInvalid] = useState(false);
  const [hasEyeDropper, setHasEyeDropper] = useState(false);
  const hsl = rgbToHsl(color);
  const hex = rgbToHex(color);

  useEffect(() => {
    setHasEyeDropper("EyeDropper" in window);
  }, []);

  useEffect(() => {
    setRaw((prev) => {
      const parsed = parseColor(prev);
      return parsed && rgbToHex(parsed) === hex ? prev : hex;
    });
    setInvalid(false);
  }, [hex]);

  const rows: [string, string][] = [
    ["HEX", hex],
    ["RGB", formatRgb(color)],
    ["HSL", formatHsl(color)],
    ["HSV", formatHsv(color)],
    ["CSS var", `--color: ${hex};`],
  ];

  const openEyeDropper = async () => {
    try {
      const Ctor = (window as unknown as { EyeDropper?: new () => { open: () => Promise<EyeDropperResult> } })
        .EyeDropper;
      if (!Ctor) return;
      const res = await new Ctor().open();
      const parsed = parseColor(res.sRGBHex);
      if (parsed) setColor(parsed);
    } catch {
      // Cancelled by user
    }
  };

  return (
    <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex flex-col gap-3">
        <div
          className="flex h-40 items-end rounded-lg border border-line-mid p-3"
          style={{ background: hex }}
        >
          <span className="font-mono text-lg font-medium" style={{ color: rgbToHex(readableTextOn(color)) }}>
            {hex}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Popover>
            <PopoverTrigger
              render={
                <ShadcnButton
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label="Pick color"
                  className="size-9 shrink-0 p-0"
                  style={{ background: hex }}
                />
              }
            />
            <PopoverContent className="w-60 p-3">
              <ColorPicker
                value={hex.slice(0, 7)}
                onValueChange={(nextHex) => {
                  const p = parseColor(nextHex);
                  if (p) setColor({ ...p, a: color.a });
                }}
              >
                <ColorPickerArea>
                  <ColorPickerAreaCanvas />
                  <ColorPickerAreaThumb />
                </ColorPickerArea>
                <ColorPickerSlider channel="hue">
                  <ColorPickerSliderThumb />
                </ColorPickerSlider>
              </ColorPicker>
            </PopoverContent>
          </Popover>
          <Input
            aria-label="Color value"
            aria-invalid={invalid}
            value={raw}
            onChange={(e) => {
              setRaw(e.target.value);
              const parsed = parseColor(e.target.value);
              setInvalid(!parsed);
              if (parsed) setColor(parsed);
            }}
            className={cn("h-9 font-mono", invalid && "border-danger")}
            placeholder="#7b9cff, rgb(…), hsl(…), or a name"
          />
          {hasEyeDropper && (
            <Button
              size="sm"
              variant="secondary"
              icon={Pipette}
              aria-label="Pick a color from the screen"
              onClick={openEyeDropper}
            >
              Pick
            </Button>
          )}
        </div>
        {invalid && (
          <p className="text-xs text-danger">
            Not a recognized color. Try #rrggbb, rgb(r, g, b), hsl(h, s%, l%) or a CSS name.
          </p>
        )}
        <Slider
          label="Hue"
          min={0}
          max={360}
          value={Math.round(hsl.h)}
          onChange={(h) => setColor(hslToRgb({ ...hsl, h }, color.a))}
          format={(v) => `${v}°`}
        />
        <Slider
          label="Saturation"
          min={0}
          max={100}
          value={Math.round(hsl.s)}
          onChange={(s) => setColor(hslToRgb({ ...hsl, s }, color.a))}
          format={(v) => `${v}%`}
        />
        <Slider
          label="Lightness"
          min={0}
          max={100}
          value={Math.round(hsl.l)}
          onChange={(l) => setColor(hslToRgb({ ...hsl, l }, color.a))}
          format={(v) => `${v}%`}
        />
        <Slider
          label="Alpha"
          min={0}
          max={100}
          value={Math.round(100 * color.a)}
          onChange={(a) => setColor({ ...color, a: a / 100 })}
          format={(v) => `${v}%`}
        />
      </div>

      <div className="flex flex-col gap-4">
        <ul className="card-flat divide-y divide-subtle">
          {rows.map(([label, value]) => (
            <li key={label} className="flex items-center gap-3 px-3 py-2">
              <span className="w-14 text-xs text-muted">{label}</span>
              <code className="min-w-0 flex-1 truncate font-mono text-sm text-primary">{value}</code>
              <CopyButton iconOnly size="xs" label={`Copy ${label}`} text={value} />
            </li>
          ))}
        </ul>
        <section>
          <h3 className="mb-1.5 text-2xs font-medium tracking-wider text-muted uppercase">Tints</h3>
          <div className="grid grid-cols-5 gap-1.5">
            {tints(color).map((c, idx) => (
              <Swatch key={idx} color={c} size="sm" />
            ))}
          </div>
        </section>
        <section>
          <h3 className="mb-1.5 text-2xs font-medium tracking-wider text-muted uppercase">Shades</h3>
          <div className="grid grid-cols-5 gap-1.5">
            {shades(color).map((c, idx) => (
              <Swatch key={idx} color={c} size="sm" />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

function HarmonyTab({ color, setColor }: { color: RGBA; setColor: (c: RGBA) => void }) {
  const [kind, setKind] = useState<HarmonyKind>("complementary");
  const colors = harmony(color, kind);
  const css = `:root {\n${colors.map((c, idx) => `  --harmony-${idx + 1}: ${rgbToHex(c)};`).join("\n")}\n}`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <SegmentedControl label="Harmony" value={kind} onChange={setKind} options={HARMONY_OPTIONS} />
        <CopyButton text={css} label="Copy CSS" />
      </div>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${colors.length}, minmax(0, 1fr))` }}>
        {colors.map((c, idx) => (
          <div key={idx} className="flex flex-col gap-1.5">
            <Swatch color={c} size="lg" />
            <div className="flex items-center justify-between font-mono text-xs text-secondary">
              {rgbToHex(c)}
              <ShadcnButton
                type="button"
                variant="link"
                size="xs"
                className="h-auto p-0 text-2xs text-primary"
                onClick={() => setColor(c)}
              >
                Use
              </ShadcnButton>
            </div>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted">
        Hues are rotated on the HSL color wheel. Click a swatch to copy it.
      </p>
    </div>
  );
}

function ScaleTab({ color }: { color: RGBA }) {
  const [name, setName] = useState("brand");
  const stops = scale(color);
  const css = `:root {\n${stops.map((s) => `  --${name}-${s.stop}: ${rgbToHex(s.color)};`).join("\n")}\n}`;
  const tailwind = `${name}: {\n${stops.map((s) => `  ${s.stop}: "${rgbToHex(s.color)}",`).join("\n")}\n}`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Input
          aria-label="Scale name"
          value={name}
          onChange={(e) => setName(e.target.value.replace(/[^\w-]/g, "") || "brand")}
          className="w-36 font-mono"
        />
        <CopyButton text={css} label="Copy CSS variables" />
        <CopyButton text={tailwind} label="Copy Tailwind" variant="ghost" />
      </div>
      <div className="grid grid-cols-11 gap-1 max-sm:grid-cols-6">
        {stops.map((s) => (
          <div key={s.stop} className="flex flex-col gap-1">
            <Swatch color={s.color} size="lg" />
            <span className="text-center font-mono text-2xs text-muted">{s.stop}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function PaletteTab() {
  const [entries, setEntries] = useState<{ color: RGBA; locked: boolean }[]>(() =>
    Array.from({ length: 5 }, () => ({ color: randomColor(), locked: false }))
  );

  const generate = () => {
    const base = randomColor();
    const { h, s } = rgbToHsl(base);
    const offsets = [0, 28, 160, 200, 330];
    setEntries((prev) =>
      prev.map((item, idx) =>
        item.locked
          ? item
          : {
              locked: false,
              color: hslToRgb({
                h: (h + offsets[idx]) % 360,
                s: Math.max(30, s - 6 * idx),
                l: [28, 45, 62, 78, 90][(3 * idx) % 5],
              }),
            }
      )
    );
  };

  useHotkey("space", generate);

  const css = `:root {\n${entries.map((item, idx) => `  --palette-${idx + 1}: ${rgbToHex(item.color)};`).join("\n")}\n}`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button icon={Dices} onClick={generate} shortcut="space">
          Generate
        </Button>
        <CopyButton text={css} label="Copy CSS" variant="ghost" />
        <span className="text-xs text-muted">Lock colors you like, then generate again.</span>
      </div>
      <div className="grid h-64 grid-cols-5 overflow-hidden rounded-[var(--r-lg)] border border-line-mid">
        {entries.map((item, idx) => {
          const hex = rgbToHex(item.color);
          const fg = rgbToHex(readableTextOn(item.color));
          return (
            <div
              key={idx}
              className="flex flex-col items-center justify-end gap-2 pb-4"
              style={{ background: hex, color: fg }}
            >
              <Toggle
                pressed={item.locked}
                aria-label={item.locked ? "Unlock color" : "Lock color"}
                size="xs"
                onPressedChange={() =>
                  setEntries((prev) =>
                    prev.map((entry, i) => (i === idx ? { ...entry, locked: !entry.locked } : entry))
                  )
                }
                className="h-auto min-w-0 border-0 bg-transparent p-1.5 text-current hover:bg-black/10 hover:text-current data-[pressed]:bg-black/15 data-[pressed]:text-current"
              >
                {item.locked ? <Lock className="size-4" aria-hidden="true" /> : <LockOpen className="size-4 opacity-60" aria-hidden="true" />}
              </Toggle>
              <span className="flex items-center gap-1 font-mono text-xs">
                {hex.toUpperCase()}
                <CopyButton iconOnly size="xs" label={`Copy ${hex}`} text={hex} />
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function ColorTools({ preset }: { preset?: ToolPreset }) {
  const [color, setColor] = useState<RGBA>({ r: 123, g: 156, b: 255, a: 1 });
  const [tab, setTab] = useState<"convert" | "harmony" | "scale" | "palette">(
    () => presetString(preset, "tab", ["convert", "harmony", "scale", "palette"]) ?? "convert"
  );

  const hex = useMemo(() => rgbToHex(color), [color]);
  useToolStatus(`${hex} · ${formatRgb(color)} · ${formatHsl(color)}`);

  return (
    <ToolPage wide>
      <ToolActions>
        <Button size="sm" variant="ghost" icon={Dices} onClick={() => setColor(randomColor())}>
          Random
        </Button>
      </ToolActions>
      <Tabs
        label="Color tools"
        value={tab}
        onChange={setTab}
        className="border-b border-line-soft"
        items={[
          { value: "convert", label: "Convert" },
          { value: "harmony", label: "Harmonies" },
          { value: "scale", label: "Scale" },
          { value: "palette", label: "Palette generator" },
        ]}
      />
      {tab === "convert" && <ConvertTab color={color} setColor={setColor} />}
      {tab === "harmony" && <HarmonyTab color={color} setColor={setColor} />}
      {tab === "scale" && <ScaleTab color={color} />}
      {tab === "palette" && <PaletteTab />}
    </ToolPage>
  );
}
