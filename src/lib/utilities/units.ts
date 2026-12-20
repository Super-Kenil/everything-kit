export type UnitDef = {
  id: string;
  name: string;
  symbol: string;
  toBase: (value: number) => number;
  fromBase: (base: number) => number;
};

export type UnitCategory = {
  id: string;
  name: string;
  units: UnitDef[];
  note?: string;
};

const linear = (id: string, name: string, symbol: string, factor: number): UnitDef => ({
  id,
  name,
  symbol,
  toBase: (v) => v * factor,
  fromBase: (b) => b / factor,
});

export const UNIT_CATEGORIES: UnitCategory[] = [
  {
    id: "length",
    name: "Length",
    units: [
      linear("mm", "Millimeter", "mm", 0.001),
      linear("cm", "Centimeter", "cm", 0.01),
      linear("m", "Meter", "m", 1),
      linear("km", "Kilometer", "km", 1000),
      linear("in", "Inch", "in", 0.0254),
      linear("ft", "Foot", "ft", 0.3048),
      linear("yd", "Yard", "yd", 0.9144),
      linear("mi", "Mile", "mi", 1609.344),
      linear("nmi", "Nautical mile", "nmi", 1852),
    ],
  },
  {
    id: "weight",
    name: "Weight",
    units: [
      linear("mg", "Milligram", "mg", 0.001),
      linear("g", "Gram", "g", 1),
      linear("kg", "Kilogram", "kg", 1000),
      linear("t", "Metric ton", "t", 1_000_000),
      linear("oz", "Ounce", "oz", 28.349523125),
      linear("lb", "Pound", "lb", 453.59237),
      linear("st", "Stone", "st", 6350.29318),
    ],
  },
  {
    id: "temperature",
    name: "Temperature",
    units: [
      { id: "c", name: "Celsius", symbol: "°C", toBase: (v) => v, fromBase: (b) => b },
      { id: "f", name: "Fahrenheit", symbol: "°F", toBase: (v) => ((v - 32) * 5) / 9, fromBase: (b) => (b * 9) / 5 + 32 },
      { id: "k", name: "Kelvin", symbol: "K", toBase: (v) => v - 273.15, fromBase: (b) => b + 273.15 },
      { id: "r", name: "Rankine", symbol: "°R", toBase: (v) => ((v - 491.67) * 5) / 9, fromBase: (b) => ((b + 273.15) * 9) / 5 },
    ],
  },
  {
    id: "area",
    name: "Area",
    units: [
      linear("cm2", "Square cm", "cm²", 0.0001),
      linear("m2", "Square meter", "m²", 1),
      linear("km2", "Square km", "km²", 1_000_000),
      linear("ha", "Hectare", "ha", 10_000),
      linear("sqft", "Square foot", "ft²", 0.09290304),
      linear("sqyd", "Square yard", "yd²", 0.83612736),
      linear("acre", "Acre", "ac", 4046.8564224),
      linear("sqmi", "Square mile", "mi²", 2_589_988.110336),
    ],
  },
  {
    id: "volume",
    name: "Volume",
    units: [
      linear("ml", "Milliliter", "mL", 0.001),
      linear("l", "Liter", "L", 1),
      linear("m3", "Cubic meter", "m³", 1000),
      linear("tsp", "US teaspoon", "tsp", 0.00492892159375),
      linear("tbsp", "US tablespoon", "tbsp", 0.01478676478125),
      linear("floz", "US fluid oz", "fl oz", 0.0295735295625),
      linear("cup", "US cup", "cup", 0.2365882365),
      linear("pt", "US pint", "pt", 0.473176473),
      linear("qt", "US quart", "qt", 0.946352946),
      linear("gal", "US gallon", "gal", 3.785411784),
    ],
  },
  {
    id: "speed",
    name: "Speed",
    units: [
      linear("mps", "Meters / sec", "m/s", 1),
      linear("kmh", "Kilometers / hour", "km/h", 1 / 3.6),
      linear("mph", "Miles / hour", "mph", 0.44704),
      linear("kn", "Knot", "kn", 1852 / 3600),
      linear("fps", "Feet / sec", "ft/s", 0.3048),
      linear("mach", "Mach (sea level)", "M", 340.29),
    ],
  },
  {
    id: "time",
    name: "Time",
    units: [
      linear("ms", "Millisecond", "ms", 0.001),
      linear("s", "Second", "s", 1),
      linear("min", "Minute", "min", 60),
      linear("h", "Hour", "h", 3600),
      linear("d", "Day", "d", 86400),
      linear("wk", "Week", "wk", 604800),
      linear("mo", "Month (30.44d)", "mo", 2629746),
      linear("yr", "Year (365.25d)", "yr", 31557600),
    ],
  },
  {
    id: "data",
    name: "Data Size",
    note: "KB/MB/GB use decimal SI (1000); KiB/MiB/GiB use binary IEC (1024).",
    units: [
      linear("bit", "Bit", "b", 1 / 8),
      linear("B", "Byte", "B", 1),
      linear("KB", "Kilobyte (1000)", "KB", 1e3),
      linear("MB", "Megabyte (1000)", "MB", 1e6),
      linear("GB", "Gigabyte (1000)", "GB", 1e9),
      linear("TB", "Terabyte (1000)", "TB", 1e12),
      linear("KiB", "Kibibyte (1024)", "KiB", 1024),
      linear("MiB", "Mebibyte (1024)", "MiB", 1024 ** 2),
      linear("GiB", "Gibibyte (1024)", "GiB", 1024 ** 3),
      linear("TiB", "Tebibyte (1024)", "TiB", 1024 ** 4),
    ],
  },
  {
    id: "pressure",
    name: "Pressure",
    units: [
      linear("pa", "Pascal", "Pa", 1),
      linear("kpa", "Kilopascal", "kPa", 1000),
      linear("bar", "Bar", "bar", 100_000),
      linear("psi", "PSI", "psi", 6894.757293168),
      linear("atm", "Atmosphere", "atm", 101_325),
      linear("mmhg", "Millimeter Hg", "mmHg", 133.322387415),
    ],
  },
  {
    id: "energy",
    name: "Energy",
    units: [
      linear("j", "Joule", "J", 1),
      linear("kj", "Kilojoule", "kJ", 1000),
      linear("cal", "Calorie (therm)", "cal", 4.184),
      linear("kcal", "Kilocalorie (Food)", "kcal", 4184),
      linear("wh", "Watt-hour", "Wh", 3600),
      linear("kwh", "Kilowatt-hour", "kWh", 3_600_000),
      linear("btu", "BTU", "BTU", 1055.05585262),
    ],
  },
  {
    id: "power",
    name: "Power",
    units: [
      linear("w", "Watt", "W", 1),
      linear("kw", "Kilowatt", "kW", 1000),
      linear("mw", "Megawatt", "MW", 1_000_000),
      linear("hp", "Mechanical HP", "hp", 745.69987158),
      linear("btuh", "BTU / hour", "BTU/h", 1055.05585262 / 3600),
    ],
  },
  {
    id: "angle",
    name: "Angle",
    units: [
      linear("deg", "Degree", "°", 1),
      linear("rad", "Radian", "rad", 180 / Math.PI),
      linear("grad", "Gradian", "gon", 0.9),
      linear("turn", "Turn", "turn", 360),
      linear("arcmin", "Arcminute", "′", 1 / 60),
      linear("arcsec", "Arcsecond", "″", 1 / 3600),
    ],
  },
  {
    id: "frequency",
    name: "Frequency",
    units: [
      linear("hz", "Hertz", "Hz", 1),
      linear("khz", "Kilohertz", "kHz", 1e3),
      linear("mhz", "Megahertz", "MHz", 1e6),
      linear("ghz", "Gigahertz", "GHz", 1e9),
      linear("rpm", "RPM", "rpm", 1 / 60),
    ],
  },
];

export const UNIT_PRESET_MAP: Record<string, string> = {
  "unit-converter": "length",
  "length-converter": "length",
  "weight-converter": "weight",
  "mass-converter": "weight",
  "temperature-converter": "temperature",
  "area-converter": "area",
  "volume-converter": "volume",
  "speed-converter": "speed",
  "time-converter": "time",
  "data-size-converter": "data",
  "bytes-converter": "data",
  "storage-converter": "data",
  "pressure-converter": "pressure",
  "energy-converter": "energy",
  "power-converter": "power",
  "angle-converter": "angle",
  "frequency-converter": "frequency",
};

export function convertUnitValue(value: number, from: UnitDef, to: UnitDef): number {
  if (!Number.isFinite(value)) return NaN;
  if (from.id === to.id) return value;
  return to.fromBase(from.toBase(value));
}

export function formatConvertedNumber(n: number): string {
  if (!Number.isFinite(n)) return "—";
  if (n === 0) return "0";
  const abs = Math.abs(n);
  if (abs >= 1e12 || (abs < 1e-6 && abs > 0)) return n.toExponential(6);
  const rounded = Number(n.toPrecision(10));
  return Number.isInteger(rounded) ? rounded.toLocaleString("en-US") : String(rounded);
}
