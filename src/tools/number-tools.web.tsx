"use client";

import { useMemo, useState } from "react";
import { CopyButton } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { Field, Input } from "@/components/tool/kit/inputs";
import { NumberInput } from "@/components/tool/kit/number-input";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Select } from "@/components/tool/kit/select";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { presetString, type ToolPreset } from "@/lib/design/helpers";

const DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz";

function parseInBase(text: string, base: number): bigint {
  let clean = text.trim().toLowerCase().replace(/[\s_,']/g, "");
  const negative = clean.startsWith("-");
  if (negative) clean = clean.slice(1);
  if (base === 16) clean = clean.replace(/^0x/, "");
  if (base === 2) clean = clean.replace(/^0b/, "");
  if (base === 8) clean = clean.replace(/^0o/, "");
  if (!clean) throw Error("Enter a number.");
  let value = 0n;
  for (const char of clean) {
    const digit = DIGITS.indexOf(char);
    if (digit < 0 || digit >= base) throw Error(`“${char}” isn't a valid base-${base} digit.`);
    value = value * BigInt(base) + BigInt(digit);
  }
  return negative ? -value : value;
}

function outInBase(value: bigint, base: number): string {
  if (value === 0n) return "0";
  const negative = value < 0n;
  let rest = negative ? -value : value;
  let out = "";
  while (rest > 0n) {
    out = DIGITS[Number(rest % BigInt(base))] + out;
    rest /= BigInt(base);
  }
  return (negative ? "-" : "") + out;
}

const ROMAN: [number, string][] = [
  [1000, "M"],
  [900, "CM"],
  [500, "D"],
  [400, "CD"],
  [100, "C"],
  [90, "XC"],
  [50, "L"],
  [40, "XL"],
  [10, "X"],
  [9, "IX"],
  [5, "V"],
  [4, "IV"],
  [1, "I"],
];

function toRoman(value: number) {
  if (!Number.isInteger(value) || value < 1 || value > 3999) throw Error("Roman numerals cover 1–3999.");
  let out = "";
  for (const [size, symbol] of ROMAN) {
    while (value >= size) {
      out += symbol;
      value -= size;
    }
  }
  return out;
}

const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const SCALES = ["", "thousand", "million", "billion", "trillion", "quadrillion", "quintillion", "sextillion", "septillion", "octillion", "nonillion", "decillion"];

function words(value: bigint, british = false): string {
  if (value === 0n) return "zero";
  if (value < 0n) return `minus ${words(-value, british)}`;
  const groups: number[] = [];
  for (let rest = value; rest > 0n; rest /= 1000n) groups.push(Number(rest % 1000n));
  if (groups.length > SCALES.length) throw Error("That number is too large to write out.");
  const parts = groups
    .map((group, index) => {
      if (!group) return "";
      const hundreds = Math.floor(group / 100);
      const rest = group % 100;
      const bits: string[] = [];
      if (hundreds) bits.push(`${ONES[hundreds]} hundred`);
      if (rest) {
        const tail = rest < 20 ? ONES[rest] : `${TENS[Math.floor(rest / 10)]}${rest % 10 ? `-${ONES[rest % 10]}` : ""}`;
        bits.push(hundreds && british ? `and ${tail}` : tail);
      }
      return `${bits.join(" ")}${SCALES[index] ? ` ${SCALES[index]}` : ""}`;
    })
    .filter(Boolean)
    .reverse();
  if (british && groups[0] > 0 && groups[0] < 100 && groups.length > 1 && !parts[parts.length - 1].startsWith("and")) {
    parts[parts.length - 1] = `and ${parts[parts.length - 1]}`;
  }
  return parts.join(" ");
}

const BASE_ROWS: [number, string][] = [
  [2, "Binary"],
  [8, "Octal"],
  [10, "Decimal"],
  [16, "Hexadecimal"],
  [32, "Base 32 (digits 0-9a-v)"],
  [36, "Base 36"],
];

const CURRENCIES: Record<string, [string, string, string, string]> = {
  USD: ["dollar", "dollars", "cent", "cents"],
  EUR: ["euro", "euros", "cent", "cents"],
  GBP: ["pound", "pounds", "penny", "pence"],
  INR: ["rupee", "rupees", "paisa", "paise"],
  AUD: ["dollar", "dollars", "cent", "cents"],
  JPY: ["yen", "yen", "sen", "sen"],
};

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 border-b border-border py-2 last:border-b-0">
      <span className="w-36 shrink-0 text-sm text-secondary">{label}</span>
      <span className="min-w-0 flex-1 font-mono text-sm font-semibold break-all">{value}</span>
      <CopyButton text={value} iconOnly size="xs" label={`Copy ${label}`} />
    </div>
  );
}

type Mode = "base" | "roman" | "words";

export default function NumberTools({ preset }: { preset?: ToolPreset }) {
  const [mode, setMode] = useState<Mode>(presetString(preset, "mode", ["base", "roman", "words"] as const) ?? "base");
  const [value, setValue] = useState("255");
  const [fromBase, setFromBase] = useState(10);
  const [customBase, setCustomBase] = useState(5);
  const [romanInput, setRomanInput] = useState("2024");
  const [wordInput, setWordInput] = useState("1234.56");
  const [style, setStyle] = useState(presetString(preset, "style", ["standard", "cheque"] as const) ?? "standard");
  const [british, setBritish] = useState(false);
  const [currency, setCurrency] = useState("USD");

  const parsed = useMemo(() => {
    try {
      return { value: parseInBase(value, fromBase), error: null };
    } catch (error) {
      return { value: null, error: (error as Error).message };
    }
  }, [value, fromBase]);

  const roman = useMemo(() => {
    try {
      const text = romanInput.trim();
      if (/^\d+$/.test(text)) return { text: toRoman(Number(text)), label: "Roman numeral" };
      const upper = text.toUpperCase();
      if (!/^[MDCLXVI]+$/.test(upper)) throw Error("Use the letters I, V, X, L, C, D and M.");
      const map: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
      let total = 0;
      for (let index = 0; index < upper.length; index++) total += map[upper[index]] < (map[upper[index + 1]] ?? 0) ? -map[upper[index]] : map[upper[index]];
      if (total < 1 || total > 3999 || toRoman(total) !== upper) throw Error(`“${upper}” isn't a standard Roman numeral${total >= 1 && total <= 3999 ? ` (did you mean ${toRoman(total)}?)` : ""}.`);
      return { text: String(total), label: "Number" };
    } catch (error) {
      return { error: (error as Error).message };
    }
  }, [romanInput]);

  const worded = useMemo(() => {
    try {
      const raw = wordInput.trim().replace(/[\s,_]/g, "");
      const match = raw.match(/^(-?)(\d+)(?:\.(\d+))?$/);
      if (!match) throw Error("Enter a number like 1234.56.");
      const whole = BigInt(match[2]) * (match[1] ? -1n : 1n);
      const fraction = match[3] ?? "";
      let text: string;
      if (style === "cheque") {
        const cents = Math.round(100 * Number(`0.${fraction || "0"}`));
        const rounded = whole + (cents === 100 ? 1n : 0n);
        const rest = cents % 100;
        const [one, many, centOne, centMany] = CURRENCIES[currency];
        const amount = words(rounded < 0n ? -rounded : rounded, british);
        const sentence = `${amount} ${rounded === 1n ? one : many} and ${String(rest).padStart(2, "0")}/100`;
        text = `${rounded < 0n ? "Minus " : ""}${sentence[0].toUpperCase()}${sentence.slice(1)}${rest ? ` (${words(BigInt(rest))} ${rest === 1 ? centOne : centMany})` : ""}`;
      } else {
        const amount = words(whole, british);
        text = fraction ? `${amount} point ${[...fraction].map((digit) => ONES[Number(digit)]).join(" ")}` : amount;
      }
      const integer = raw.match(/^-?\d+$/);
      let ordinalText: string | null = null;
      if (integer) {
        const spelled = words(BigInt(integer[0]));
        const last = spelled.match(/(\w+)$/)![1];
        const irregular: Record<string, string> = { one: "first", two: "second", three: "third", five: "fifth", eight: "eighth", nine: "ninth", twelve: "twelfth" };
        const ordinal = irregular[last] ?? (last.endsWith("y") ? `${last.slice(0, -1)}ieth` : `${last}th`);
        ordinalText = spelled.slice(0, -last.length) + ordinal;
      }
      return { text, ordinal: ordinalText };
    } catch (error) {
      return { error: (error as Error).message };
    }
  }, [wordInput, style, british, currency]);

  const error = mode === "base" ? parsed.error : mode === "roman" ? ("error" in roman ? roman.error : null) : "error" in worded ? worded.error : null;

  useToolStatus(error ? { text: error, tone: "error" } : mode === "base" && parsed.value !== null ? `${parsed.value.toString().length}-digit decimal` : "");

  const safeCustomBase = Math.max(2, Math.min(36, customBase));

  return (
    <ToolPage>
      <SegmentedControl
        label="Converter"
        value={mode}
        onChange={setMode}
        options={[
          { value: "base", label: "Number bases" },
          { value: "roman", label: "Roman numerals" },
          { value: "words", label: "Number to words" },
        ]}
      />
      {mode === "base" && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_200px]">
            <Field label="Number">{(id) => <Input id={id} value={value} onChange={(e) => setValue(e.target.value)} className="font-mono text-base" />}</Field>
            <Field label="From base">
              {(id) => (
                <Select id={id} value={String(fromBase)} onChange={(e) => setFromBase(Number(e.target.value))}>
                  {Array.from({ length: 35 }, (_, index) => index + 2).map((base) => (
                    <option value={base} key={base}>
                      {BASE_ROWS.find(([size]) => size === base)?.[1] ?? `Base ${base}`}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </div>
          {parsed.error && <p className="text-sm font-semibold text-danger">{parsed.error}</p>}
          {parsed.value !== null && (
            <section className="card p-4">
              {BASE_ROWS.map(([base, label]) => (
                <Row label={label} value={outInBase(parsed.value!, base)} key={base} />
              ))}
              <div className="flex items-center gap-3 py-2">
                <NumberInput aria-label="Custom base" value={customBase} min={2} max={36} onChange={setCustomBase} className="w-20" />
                <span className="min-w-0 flex-1 font-mono text-sm font-semibold break-all">{outInBase(parseInBase(value, fromBase), safeCustomBase)}</span>
              </div>
              {parsed.value >= -(2n ** 63n) && parsed.value < 2n ** 64n && (
                <p className="mt-2 font-mono text-xs text-secondary">
                  {[8, 16, 32]
                    .filter((bits) => parsed.value! < 2n ** BigInt(bits - 1) && parsed.value! >= -(2n ** BigInt(bits - 1)))
                    .map((bits) => {
                      const size = 1n << BigInt(bits);
                      return `int${bits}: ${outInBase(((parsed.value! % size) + size) % size, 2).padStart(bits, "0")}`;
                    })
                    .join("  ·  ") || "Too large for 32-bit two's complement"}
                </p>
              )}
            </section>
          )}
        </>
      )}
      {mode === "roman" && (
        <>
          <Field label="Number (1–3999) or Roman numeral">{(id) => <Input id={id} value={romanInput} onChange={(e) => setRomanInput(e.target.value)} className="font-mono text-2xl uppercase" />}</Field>
          <section className="card p-4">{"error" in roman ? <p className="text-sm font-semibold text-danger">{roman.error}</p> : <Row label={roman.label!} value={roman.text!} />}</section>
        </>
      )}
      {mode === "words" && (
        <>
          <Field label="Number">{(id) => <Input id={id} value={wordInput} onChange={(e) => setWordInput(e.target.value)} className="font-mono text-base" />}</Field>
          <div className="flex flex-wrap items-center gap-4">
            <SegmentedControl
              label="Style"
              size="xs"
              value={style}
              onChange={setStyle}
              options={[
                { value: "standard", label: "Words" },
                { value: "cheque", label: "Cheque / invoice" },
              ]}
            />
            {style === "cheque" && (
              <Select aria-label="Currency" value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-28">
                {Object.keys(CURRENCIES).map((code) => (
                  <option key={code}>{code}</option>
                ))}
              </Select>
            )}
            <Checkbox label="British “and”" checked={british} onChange={setBritish} />
          </div>
          <section className="card p-4">
            {"error" in worded ? (
              <p className="text-sm font-semibold text-danger">{worded.error}</p>
            ) : (
              <>
                <Row label={style === "cheque" ? "Amount in words" : "In words"} value={worded.text!} />
                {worded.ordinal && style === "standard" && <Row label="Ordinal" value={worded.ordinal} />}
              </>
            )}
          </section>
        </>
      )}
    </ToolPage>
  );
}
