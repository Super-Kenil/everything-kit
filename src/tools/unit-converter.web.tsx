"use client";

import { useState } from "react";
import { ArrowDownUp } from "lucide-react";
import { CopyButton, IconButton } from "@/components/tool/kit/buttons";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { Field, Input } from "@/components/tool/kit/inputs";
import { Select } from "@/components/tool/kit/select";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { cn } from "@/lib/utils";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs";
import { presetString, type ToolPreset } from "@/lib/design/helpers";

type UnitDef =
  | { id: string; name: string; symbol: string; factor: number; toBase?: undefined; fromBase?: undefined }
  | {
      id: string;
      name: string;
      symbol: string;
      toBase: (v: number) => number;
      fromBase: (v: number) => number;
      factor?: undefined;
    };

const linear = (id: string, name: string, symbol: string, factor: number): UnitDef => ({ id, name, symbol, factor });

const CATEGORIES: Array<{ id: string; name: string; units: UnitDef[] }> = [
  {
    id: "length",
    name: "Length",
    units: [
      linear("nm", "Nanometer", "nm", 1e-9),
      linear("um", "Micrometer", "µm", 1e-6),
      linear("mm", "Millimeter", "mm", 0.001),
      linear("cm", "Centimeter", "cm", 0.01),
      linear("m", "Meter", "m", 1),
      linear("km", "Kilometer", "km", 1e3),
      linear("in", "Inch", "in", 0.0254),
      linear("ft", "Foot", "ft", 0.3048),
      linear("yd", "Yard", "yd", 0.9144),
      linear("mi", "Mile", "mi", 1609.344),
      linear("nmi", "Nautical mile", "nmi", 1852),
      linear("pt", "Point (typographic)", "pt", 0.0254 / 72),
      linear("px", "CSS pixel (96 dpi)", "px", 0.0254 / 96),
    ],
  },
  {
    id: "area",
    name: "Area",
    units: [
      linear("mm2", "Square millimeter", "mm²", 1e-6),
      linear("cm2", "Square centimeter", "cm²", 1e-4),
      linear("m2", "Square meter", "m²", 1),
      linear("ha", "Hectare", "ha", 1e4),
      linear("km2", "Square kilometer", "km²", 1e6),
      linear("in2", "Square inch", "in²", 0.00064516),
      linear("ft2", "Square foot", "ft²", 0.09290304),
      linear("yd2", "Square yard", "yd²", 0.83612736),
      linear("ac", "Acre", "ac", 4046.8564224),
      linear("mi2", "Square mile", "mi²", 2589988.110336),
    ],
  },
  {
    id: "volume",
    name: "Volume",
    units: [
      linear("ml", "Milliliter", "mL", 0.001),
      linear("l", "Liter", "L", 1),
      linear("m3", "Cubic meter", "m³", 1e3),
      linear("tsp", "Teaspoon (US)", "tsp", 0.00492892159375),
      linear("tbsp", "Tablespoon (US)", "tbsp", 0.01478676478125),
      linear("floz", "Fluid ounce (US)", "fl oz", 0.0295735295625),
      linear("cup", "Cup (US)", "cup", 0.2365882365),
      linear("pt", "Pint (US)", "pt", 0.473176473),
      linear("qt", "Quart (US)", "qt", 0.946352946),
      linear("gal", "Gallon (US)", "gal", 3.785411784),
      linear("galuk", "Gallon (UK)", "gal (UK)", 4.54609),
      linear("in3", "Cubic inch", "in³", 0.016387064),
      linear("ft3", "Cubic foot", "ft³", 28.316846592),
    ],
  },
  {
    id: "mass",
    name: "Mass",
    units: [
      linear("mg", "Milligram", "mg", 1e-6),
      linear("g", "Gram", "g", 0.001),
      linear("kg", "Kilogram", "kg", 1),
      linear("t", "Metric ton", "t", 1e3),
      linear("oz", "Ounce", "oz", 0.028349523125),
      linear("lb", "Pound", "lb", 0.45359237),
      linear("st", "Stone", "st", 6.35029318),
      linear("ton", "Short ton (US)", "ton", 907.18474),
    ],
  },
  {
    id: "temperature",
    name: "Temperature",
    units: [
      { id: "c", name: "Celsius", symbol: "°C", toBase: (v) => v, fromBase: (v) => v },
      { id: "f", name: "Fahrenheit", symbol: "°F", toBase: (v) => ((v - 32) * 5) / 9, fromBase: (v) => (9 * v) / 5 + 32 },
      { id: "k", name: "Kelvin", symbol: "K", toBase: (v) => v - 273.15, fromBase: (v) => v + 273.15 },
      { id: "r", name: "Rankine", symbol: "°R", toBase: (v) => ((v - 491.67) * 5) / 9, fromBase: (v) => ((v + 273.15) * 9) / 5 },
    ],
  },
  {
    id: "speed",
    name: "Speed",
    units: [
      linear("mps", "Meters per second", "m/s", 1),
      linear("kph", "Kilometers per hour", "km/h", 1 / 3.6),
      linear("mph", "Miles per hour", "mph", 0.44704),
      linear("kn", "Knot", "kn", 1852 / 3600),
      linear("fps", "Feet per second", "ft/s", 0.3048),
    ],
  },
  {
    id: "time",
    name: "Time",
    units: [
      linear("ns", "Nanosecond", "ns", 1e-9),
      linear("us", "Microsecond", "µs", 1e-6),
      linear("ms", "Millisecond", "ms", 0.001),
      linear("s", "Second", "s", 1),
      linear("min", "Minute", "min", 60),
      linear("h", "Hour", "h", 3600),
      linear("d", "Day", "d", 86400),
      linear("wk", "Week", "wk", 604800),
      linear("mo", "Month (avg)", "mo", 2629746),
      linear("yr", "Year (avg)", "yr", 31557600),
    ],
  },
  {
    id: "data",
    name: "Data",
    units: [
      linear("bit", "Bit", "bit", 1 / 8),
      linear("B", "Byte", "B", 1),
      linear("KB", "Kilobyte", "KB", 1e3),
      linear("MB", "Megabyte", "MB", 1e6),
      linear("GB", "Gigabyte", "GB", 1e9),
      linear("TB", "Terabyte", "TB", 1e12),
      linear("KiB", "Kibibyte", "KiB", 1024),
      linear("MiB", "Mebibyte", "MiB", 1048576),
      linear("GiB", "Gibibyte", "GiB", 1073741824),
      linear("TiB", "Tebibyte", "TiB", 1099511627776),
    ],
  },
  {
    id: "pressure",
    name: "Pressure",
    units: [
      linear("pa", "Pascal", "Pa", 1),
      linear("kpa", "Kilopascal", "kPa", 1e3),
      linear("bar", "Bar", "bar", 1e5),
      linear("atm", "Atmosphere", "atm", 101325),
      linear("psi", "Pounds per sq inch", "psi", 6894.757293168),
      linear("mmhg", "mm of mercury", "mmHg", 133.322387415),
    ],
  },
  {
    id: "energy",
    name: "Energy",
    units: [
      linear("j", "Joule", "J", 1),
      linear("kj", "Kilojoule", "kJ", 1e3),
      linear("cal", "Calorie", "cal", 4.184),
      linear("kcal", "Kilocalorie", "kcal", 4184),
      linear("wh", "Watt-hour", "Wh", 3600),
      linear("kwh", "Kilowatt-hour", "kWh", 36e5),
      linear("btu", "BTU", "BTU", 1055.05585262),
    ],
  },
  {
    id: "angle",
    name: "Angle",
    units: [
      linear("deg", "Degree", "°", Math.PI / 180),
      linear("rad", "Radian", "rad", 1),
      linear("grad", "Gradian", "grad", Math.PI / 200),
      linear("turn", "Turn", "turn", 2 * Math.PI),
      linear("arcmin", "Arcminute", "′", Math.PI / 10800),
      linear("arcsec", "Arcsecond", "″", Math.PI / 648e3),
    ],
  },
];

function convertUnit(val: number, from: UnitDef, to: UnitDef): number {
  const base = from.toBase ? from.toBase(val) : val * from.factor!;
  return to.fromBase ? to.fromBase(base) : base / to.factor!;
}

function formatNum(val: number, sig = 10): string {
  if (!Number.isFinite(val)) return "-";
  if (val === 0) return "0";
  const abs = Math.abs(val);
  if (abs >= 1e15 || abs < 1e-9) return val.toExponential(6).replace(/\.?0+e/, "e");
  return Number(val.toPrecision(sig)).toLocaleString(undefined, { maximumFractionDigits: 12 });
}

export default function UnitConverterTool({ preset }: { preset?: ToolPreset }) {
  const initialCat = CATEGORIES.find((c) => c.id === presetString(preset, "category")) ?? CATEGORIES[0];
  const [catId, setCatId] = useState(initialCat.id);
  const cat = CATEGORIES.find((c) => c.id === catId) ?? CATEGORIES[0];
  const [fromId, setFromId] = useState(initialCat.id === "length" ? "m" : initialCat.units[0].id);
  const [toId, setToId] = useState(initialCat.id === "length" ? "ft" : (initialCat.units[1]?.id ?? initialCat.units[0].id));
  const [rawValue, setRawValue] = useState("1");

  const fromUnit = cat.units.find((u) => u.id === fromId) ?? cat.units[0];
  const toUnit = cat.units.find((u) => u.id === toId) ?? cat.units[1] ?? cat.units[0];
  const numVal = Number(rawValue.replace(/,/g, ""));
  const valid = rawValue.trim() !== "" && Number.isFinite(numVal);
  const outVal = valid ? convertUnit(numVal, fromUnit, toUnit) : NaN;

  useToolStatus(valid ? `${formatNum(numVal)} ${fromUnit.symbol} = ${formatNum(outVal)} ${toUnit.symbol}` : { text: "Enter a number", tone: "error" });

  const converterBody = (
    <>
      <div className="grid items-end gap-3 card-flat p-4 md:grid-cols-[1fr_auto_1fr]">
        <div className="flex flex-col gap-2">
          <Field label="From">
            {(id) => (
              <Select id={id} value={fromUnit.id} onChange={(e) => setFromId(e.target.value)}>
                {cat.units.map((u) => (
                  <option value={u.id} key={u.id}>
                    {u.name} ({u.symbol})
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Input
            aria-label="Value"
            value={rawValue}
            onChange={(e) => setRawValue(e.target.value)}
            inputMode="decimal"
            className="h-10 text-lg tabular-nums"
            aria-invalid={!valid}
          />
        </div>

        <IconButton
          icon={ArrowDownUp}
          label="Swap units"
          variant="secondary"
          className="mb-1.5 md:rotate-90"
          onClick={() => {
            setFromId(toUnit.id);
            setToId(fromUnit.id);
          }}
        />

        <div className="flex flex-col gap-2">
          <Field label="To">
            {(id) => (
              <Select id={id} value={toUnit.id} onChange={(e) => setToId(e.target.value)}>
                {cat.units.map((u) => (
                  <option value={u.id} key={u.id}>
                    {u.name} ({u.symbol})
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <div className="flex h-10 items-center gap-2 rounded-md border border-input bg-muted/40 px-2 text-lg tabular-nums">
            <span className="min-w-0 flex-1 truncate">{valid ? formatNum(outVal) : "-"}</span>
            <CopyButton
              iconOnly
              size="xs"
              label="Copy result"
              text={valid ? String(Number(outVal.toPrecision(12))) : ""}
              disabled={!valid}
            />
          </div>
        </div>
      </div>

      <section>
        <h2 className="mb-2 text-2xs font-medium tracking-wider text-muted uppercase">
          {valid ? `${formatNum(numVal)} ${fromUnit.symbol} in every ${cat.name.toLowerCase()} unit` : "All units"}
        </h2>
        <ul className="divide-y divide-subtle rounded-lg border border-border">
          {cat.units.map((u) => {
            const val = valid ? convertUnit(numVal, fromUnit, u) : NaN;
            return (
              <li
                key={u.id}
                className={cn("flex items-center gap-3 px-3 py-2", u.id === fromUnit.id && "bg-muted/50")}
              >
                <span className="w-44 truncate text-sm text-secondary">{u.name}</span>
                <span className="min-w-0 flex-1 truncate text-right font-mono text-sm text-foreground tabular-nums">
                  {valid ? formatNum(val) : "-"}
                </span>
                <span className="w-12 text-xs text-muted">{u.symbol}</span>
                <CopyButton
                  iconOnly
                  size="xs"
                  label={`Copy ${u.name}`}
                  text={valid ? String(Number(val.toPrecision(12))) : ""}
                  disabled={!valid}
                />
              </li>
            );
          })}
        </ul>
        {cat.id === "data" && (
          <p className="mt-2 text-xs text-muted">KB/MB/GB are decimal (1000); KiB/MiB/GiB are binary (1024).</p>
        )}
      </section>
    </>
  );

  return (
    <ToolPage>
      <Tabs
        value={catId}
        onValueChange={(next) => {
          if (!next) return;
          const target = CATEGORIES.find((x) => x.id === next);
          if (!target) return;
          setCatId(next);
          setFromId(target.units[0].id);
          setToId(target.units[1]?.id ?? target.units[0].id);
        }}
        className="flex flex-col gap-3"
      >
        <TabsList aria-label="Category" className="h-auto w-full flex-wrap justify-start gap-1 p-1">
          {CATEGORIES.map((c) => (
            <TabsTab key={c.id} value={c.id} className="h-8 flex-none">
              {c.name}
            </TabsTab>
          ))}
        </TabsList>

        {CATEGORIES.map((c) => (
          <TabsPanel key={c.id} value={c.id} className="flex flex-col gap-4">
            {c.id === cat.id ? converterBody : null}
          </TabsPanel>
        ))}
      </Tabs>
    </ToolPage>
  );
}
