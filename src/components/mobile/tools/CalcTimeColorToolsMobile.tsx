import { useEffect, useMemo, useState } from "react";
import { friendlyFormatIBAN, isValidIBAN } from "ibantools";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import { One } from "one";
import * as UI from "one/ui";
import emojiKeywords from "emojilib";
import emojiUnicodeData from "unicode-emoji-json";
import {
  contrastRatio,
  formatHsl,
  formatHsv,
  formatRgb,
  harmony,
  parseColor,
  randomColor,
  rgbToHex,
  scale,
  shades,
  suggestAccessible,
  tints,
  wcag,
  type HarmonyKind,
} from "@/lib/design/color";
import { clampCss, CSS_GENERATORS, type CssGeneratorId } from "@/lib/design/css-generators";
import { GRADIENT_PRESETS, gradientCss, type GradientSpec } from "@/lib/design/gradient";
import { FORMULAS } from "@/lib/utilities/formulas";
import { dayOfYear, formatInZone, isoWeek, parseTimeInput, relativeFrom, rfc2822, zoneOffset } from "@/lib/utilities/time";
import { convertUnitValue, formatConvertedNumber, UNIT_CATEGORIES, UNIT_PRESET_MAP } from "@/lib/utilities/units";
import {
  ActionButton,
  CopyShareBar,
  ErrorBanner,
  FieldBlock,
  ResultBox,
  SegmentedChips,
  SliderRow,
  StatGrid,
  SwitchRow,
  ToolCard,
  uiPalette,
  uiStyles,
} from "../MobileToolParts";

const FORMULA_SLUG_TO_ID: Record<string, string> = {
  "px-to-rem": "px-rem",
  "viewport-calculator": "viewport",
  "grid-calculator": "grid-8",
  "golden-ratio": "golden-ratio",
  "simple-interest": "simple-interest",
  "sip-calculator": "sip",
  "inflation-calculator": "inflation",
  "savings-goal": "savings-goal",
  "rule-of-72": "rule-of-72",
  "unit-price": "unit-price",
  "vat-calculator": "vat",
  "average-calculator": "average",
  "weighted-average": "weighted-average",
  "prime-checker": "prime",
  "gcd-lcm": "gcd-lcm",
  "factorial-calculator": "factorial",
  "exponent-calculator": "exponent",
  "logarithm-calculator": "logarithm",
  "modulo-calculator": "modulo",
  "quadratic-solver": "quadratic",
  "fraction-calculator": "fraction",
  "bmi-calculator": "bmi",
  "calorie-calculator": "calories",
  "age-calculator": "age",
  "fuel-cost-calculator": "fuel-cost",
  "electricity-cost-calculator": "electricity-cost",
  "pace-calculator": "running-pace",
  "salary-calculator": "salary",
  "roi-calculator": "roi",
  "freelance-rate-calculator": "freelance-rate",
  "profit-margin": "profit-margin",
  "markup-calculator": "markup",
  "break-even-calculator": "break-even",
  "revenue-calculator": "revenue",
  "commission-calculator": "commission",
  "roas-calculator": "roas",
  "conversion-rate": "conversion-rate",
  "ctr-calculator": "ctr",
  "cpm-calculator": "cpm",
  "cpc-calculator": "cpc",
};

function formatFormulaOut(val: number | string, fmt?: string): string {
  if (typeof val === "string") return val;
  if (!Number.isFinite(val)) return "—";
  if (fmt === "money") return val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (fmt === "percent") return `${val.toFixed(2)}%`;
  return String(Number(val.toPrecision(10)));
}

function FormulaCalculatorMobile({ formulaId, title }: { formulaId: string; title: string }) {
  const spec = FORMULAS[formulaId];
  const [values, setValues] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    for (const inp of spec?.inputs ?? []) init[inp.key] = inp.default;
    return init;
  });

  if (!spec) return <ErrorBanner message={`Unknown formula: ${formulaId}`} />;
  const out = spec.compute(values);

  return (
    <ToolCard title={title}>
      {spec.explain ? <span style={uiStyles.label}>{spec.explain}</span> : null}
      {spec.inputs.map((inp) => (
        <FieldBlock key={inp.key} label={inp.suffix ? `${inp.label} (${inp.suffix})` : inp.label} hint={inp.hint}>
          {inp.type === "select" && inp.options ? (
            <SegmentedChips
              options={inp.options.map((o) => ({ id: o.value, label: o.label }))}
              value={values[inp.key] ?? inp.default}
              onChange={(next) => setValues((prev) => ({ ...prev, [inp.key]: next }))}
            />
          ) : (
            <UI.Input
              value={values[inp.key] ?? ""}
              onValueChange={(next) => setValues((prev) => ({ ...prev, [inp.key]: next }))}
              placeholder={inp.default}
              inputMode={inp.type === "text" ? "text" : "decimal"}
              style={uiStyles.input}
            />
          )}
        </FieldBlock>
      ))}
      {typeof out === "string" ? (
        <ErrorBanner message={out} />
      ) : (
        <>
          <StatGrid
            items={out.map((row) => ({
              label: row.label,
              value: formatFormulaOut(row.value, row.format),
              sub: row.sub,
            }))}
          />
          <CopyShareBar
            text={out.map((r) => `${r.label}: ${formatFormulaOut(r.value, r.format)}${r.sub ? ` (${r.sub})` : ""}`).join("\n")}
          />
        </>
      )}
    </ToolCard>
  );
}

function UnitConverterMobile({ slug }: { slug: string }) {
  const [catId, setCatId] = useState(UNIT_PRESET_MAP[slug] ?? "length");
  const cat = UNIT_CATEGORIES.find((c) => c.id === catId) ?? UNIT_CATEGORIES[0];
  const [fromId, setFromId] = useState(cat.units[0].id);
  const [toId, setToId] = useState(cat.units[1]?.id ?? cat.units[0].id);
  const [valStr, setValStr] = useState("1");

  const fromUnit = cat.units.find((u) => u.id === fromId) ?? cat.units[0];
  const toUnit = cat.units.find((u) => u.id === toId) ?? cat.units[1] ?? cat.units[0];
  const num = Number(valStr);

  const selectCat = (nextId: string) => {
    const next = UNIT_CATEGORIES.find((c) => c.id === nextId);
    if (!next) return;
    setCatId(next.id);
    setFromId(next.units[0].id);
    setToId(next.units[1]?.id ?? next.units[0].id);
  };

  const converted = Number.isFinite(num) ? convertUnitValue(num, fromUnit, toUnit) : NaN;

  return (
    <ToolCard title={`${cat.name} Converter`}>
      <SegmentedChips
        options={UNIT_CATEGORIES.map((c) => ({ id: c.id, label: c.name }))}
        value={cat.id}
        onChange={selectCat}
      />
      <FieldBlock label={`Value (${fromUnit.symbol})`}>
        <UI.Input value={valStr} onValueChange={setValStr} inputMode="decimal" style={uiStyles.input} />
      </FieldBlock>
      <FieldBlock label="From unit">
        <SegmentedChips
          options={cat.units.map((u) => ({ id: u.id, label: u.symbol }))}
          value={fromUnit.id}
          onChange={setFromId}
        />
      </FieldBlock>
      <FieldBlock label="To unit">
        <SegmentedChips
          options={cat.units.map((u) => ({ id: u.id, label: u.symbol }))}
          value={toUnit.id}
          onChange={setToId}
        />
      </FieldBlock>
      <ResultBox
        label={`${valStr || "0"} ${fromUnit.symbol} → ${toUnit.name}`}
        value={`${formatConvertedNumber(converted)} ${toUnit.symbol}`}
        mono
      />
      <div style={uiStyles.subCard}>
        <span style={uiStyles.label}>All {cat.name.toLowerCase()} equivalents</span>
        {cat.units.map((u) => (
          <div key={u.id} style={uiStyles.between}>
            <span style={uiStyles.body}>{u.name}</span>
            <span style={uiStyles.mono}>
              {Number.isFinite(num) ? formatConvertedNumber(convertUnitValue(num, fromUnit, u)) : "—"} {u.symbol}
            </span>
          </div>
        ))}
        {cat.note ? <span style={uiStyles.label}>{cat.note}</span> : null}
      </div>
    </ToolCard>
  );
}

const SCI_FUNCS: Record<string, (v: number, deg: boolean) => number> = {
  sin: (v, deg) => Math.sin(deg ? (v * Math.PI) / 180 : v),
  cos: (v, deg) => Math.cos(deg ? (v * Math.PI) / 180 : v),
  tan: (v, deg) => Math.tan(deg ? (v * Math.PI) / 180 : v),
  asin: (v, deg) => (deg ? (180 * Math.asin(v)) / Math.PI : Math.asin(v)),
  acos: (v, deg) => (deg ? (180 * Math.acos(v)) / Math.PI : Math.acos(v)),
  atan: (v, deg) => (deg ? (180 * Math.atan(v)) / Math.PI : Math.atan(v)),
  sqrt: Math.sqrt,
  cbrt: Math.cbrt,
  abs: Math.abs,
  ln: Math.log,
  log: Math.log10,
  log2: Math.log2,
  exp: Math.exp,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
};

function evalScientificExpr(source: string, degrees: boolean, ans: number): number {
  const s = source.replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/√/g, "sqrt").trim();
  if (!s) throw new Error("Empty expression");
  type Tok = { t: "n" | "id" | "op"; v: string | number };
  const toks: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) {
      i++;
    } else if (/[0-9.]/.test(c)) {
      const m = s.slice(i).match(/^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i);
      if (!m) throw new Error(`Bad number at ${i}`);
      toks.push({ t: "n", v: Number(m[0]) });
      i += m[0].length;
    } else if (/[a-zπ]/i.test(c)) {
      const m = s.slice(i).match(/^(π|[a-z][a-z0-9]*)/i)!;
      toks.push({ t: "id", v: m[0].toLowerCase() });
      i += m[0].length;
    } else if ("+-*/^%()!,".includes(c)) {
      toks.push({ t: "op", v: c });
      i++;
    } else {
      throw new Error(`Unexpected char "${c}"`);
    }
  }
  let p = 0;
  const peek = () => toks[p];
  const isOp = (o: string) => peek()?.t === "op" && peek().v === o;
  const expect = (o: string) => {
    if (!isOp(o)) throw new Error(`Expected "${o}"`);
    p++;
  };
  const sum = (): number => {
    let v = prod();
    while (isOp("+") || isOp("-")) v = toks[p++].v === "+" ? v + prod() : v - prod();
    return v;
  };
  const prod = (): number => {
    let v = pow();
    for (;;) {
      if (isOp("*")) {
        p++;
        v *= pow();
      } else if (isOp("/")) {
        p++;
        v /= pow();
      } else if (isOp("%")) {
        p++;
        v %= pow();
      } else {
        const nxt = peek();
        if (nxt && (nxt.t === "n" || nxt.t === "id" || isOp("("))) v *= pow();
        else return v;
      }
    }
  };
  const pow = (): number => {
    if (isOp("-")) {
      p++;
      return -pow();
    }
    if (isOp("+")) {
      p++;
      return pow();
    }
    let v = atom();
    while (isOp("!")) {
      p++;
      if (!Number.isInteger(v) || v < 0 || v > 170) throw new Error("Factorial requires integer 0..170");
      let f = 1;
      for (let k = 2; k <= v; k++) f *= k;
      v = f;
    }
    if (isOp("^")) {
      p++;
      v = v ** pow();
    }
    return v;
  };
  const atom = (): number => {
    const tok = toks[p++];
    if (!tok) throw new Error("Unexpected end");
    if (tok.t === "n") return tok.v as number;
    if (tok.t === "op" && tok.v === "(") {
      const val = sum();
      expect(")");
      return val;
    }
    if (tok.t === "id") {
      const name = String(tok.v);
      if (name === "ans") return ans;
      if (name === "pi" || name === "π") return Math.PI;
      if (name === "e") return Math.E;
      if (name === "tau") return 2 * Math.PI;
      if (name === "phi") return (1 + Math.sqrt(5)) / 2;
      const fn = SCI_FUNCS[name];
      if (!fn) throw new Error(`Unknown function "${name}"`);
      expect("(");
      const val = sum();
      expect(")");
      return fn(val, degrees);
    }
    throw new Error(`Unexpected "${tok.v}"`);
  };
  const res = sum();
  if (p < toks.length) throw new Error(`Unexpected "${toks[p].v}"`);
  return res;
}

function ScientificCalcMobile() {
  const [expr, setExpr] = useState("sin(45) * sqrt(2)");
  const [angle, setAngle] = useState<"deg" | "rad">("deg");
  const [ans, setAns] = useState(0);
  const [history, setHistory] = useState<string[]>([]);

  const evalState = useMemo(() => {
    try {
      const value = evalScientificExpr(expr, angle === "deg", ans);
      return { ok: true as const, value, formatted: Number.isFinite(value) ? String(Number(value.toPrecision(12))) : String(value) };
    } catch (e) {
      return { ok: false as const, error: e instanceof Error ? e.message : "Error" };
    }
  }, [expr, angle, ans]);

  const buttons = ["sin(", "cos(", "tan(", "sqrt(", "ln(", "log(", "^", "(", ")", "pi", "7", "8", "9", "/", "4", "5", "6", "*", "1", "2", "3", "-", "0", ".", "+", "!"];

  return (
    <ToolCard title="Scientific Calculator">
      <SegmentedChips
        options={[
          { id: "deg", label: "Degrees" },
          { id: "rad", label: "Radians" },
        ]}
        value={angle}
        onChange={setAngle}
      />
      <UI.Input value={expr} onValueChange={setExpr} placeholder="Enter math expression..." style={uiStyles.input} />
      {evalState.ok ? (
        <ResultBox label="Live result" value={evalState.formatted} mono />
      ) : (
        <ErrorBanner message={evalState.error} />
      )}
      <div style={uiStyles.row}>
        {buttons.map((b) => (
          <ActionButton key={b} label={b} onPress={() => setExpr((prev) => prev + b)} />
        ))}
        <ActionButton label="⌫" onPress={() => setExpr((prev) => prev.slice(0, -1))} />
        <ActionButton label="AC" onPress={() => setExpr("")} />
        <ActionButton
          label="= Save"
          primary
          onPress={() => {
            if (evalState.ok && Number.isFinite(evalState.value)) {
              setAns(evalState.value);
              setHistory((h) => [`${expr} = ${evalState.formatted}`, ...h].slice(0, 8));
            }
          }}
        />
      </div>
      {history.length > 0 && <ResultBox label="History" value={history.join("\n")} mono />}
    </ToolCard>
  );
}

function FinanceMathExtraMobile({ slug }: { slug: string }) {
  const [a, setA] = useState("25");
  const [b, setB] = useState("200");
  const [c, setC] = useState("10");
  const [d, setD] = useState("4");

  if (slug === "percentage-calculator" || slug === "percentage-change") {
    const x = Number(a) || 0;
    const y = Number(b) || 0;
    const res = [
      { label: `${x}% of ${y}`, value: ((x / 100) * y).toFixed(4) },
      { label: `${x} is what % of ${y}`, value: y ? `${((x / y) * 100).toFixed(2)}%` : "—" },
      { label: `% change (${a} → ${b})`, value: x ? `${(((y - x) / Math.abs(x)) * 100).toFixed(2)}%` : "—" },
      { label: `${y} + ${x}% / − ${x}%`, value: `${(y * (1 + x / 100)).toFixed(2)} / ${(y * (1 - x / 100)).toFixed(2)}` },
    ];
    return (
      <ToolCard title="Percentage Calculator">
        <FieldBlock label="Value A / %">
          <UI.Input value={a} onValueChange={setA} inputMode="decimal" style={uiStyles.input} />
        </FieldBlock>
        <FieldBlock label="Value B / Base">
          <UI.Input value={b} onValueChange={setB} inputMode="decimal" style={uiStyles.input} />
        </FieldBlock>
        <StatGrid items={res} />
      </ToolCard>
    );
  }

  if (slug === "ratio-calculator" || slug === "proportion-calculator") {
    const n1 = Number(a) || 0;
    const n2 = Number(b) || 0;
    const n3 = Number(c) || 0;
    const gcd = (x: number, y: number): number => (!y ? x : gcd(y, x % y));
    const g = n1 > 0 && n2 > 0 && Number.isInteger(n1) && Number.isInteger(n2) ? gcd(Math.abs(n1), Math.abs(n2)) : 1;
    const solvedD = n1 ? (n2 * n3) / n1 : NaN;
    return (
      <ToolCard title="Ratio & Proportion">
        <FieldBlock label="A (Width)">
          <UI.Input value={a} onValueChange={setA} inputMode="decimal" style={uiStyles.input} />
        </FieldBlock>
        <FieldBlock label="B (Height)">
          <UI.Input value={b} onValueChange={setB} inputMode="decimal" style={uiStyles.input} />
        </FieldBlock>
        <FieldBlock label="Target C (to find D in A:B = C:D)">
          <UI.Input value={c} onValueChange={setC} inputMode="decimal" style={uiStyles.input} />
        </FieldBlock>
        <StatGrid
          items={[
            { label: "Simplified", value: g > 0 ? `${n1 / g} : ${n2 / g}` : `${n1}:${n2}` },
            { label: "Solved D", value: Number.isFinite(solvedD) ? solvedD.toFixed(4) : "—" },
            { label: "Decimal A/B", value: n2 ? (n1 / n2).toFixed(4) : "—" },
          ]}
        />
      </ToolCard>
    );
  }

  if (slug === "compound-interest" || slug === "cagr-calculator") {
    const p = Number(a) || 10000;
    const r = Number(b) || 8;
    const y = Number(c) || 10;
    const n = Math.max(1, Number(d) || 12);
    const fv = p * (1 + r / 100 / n) ** (n * y);
    const cagr = p > 0 && y > 0 && Number(b) > 0 ? ((Number(b) / p) ** (1 / y) - 1) * 100 : NaN;
    if (slug === "cagr-calculator") {
      return (
        <ToolCard title="CAGR Calculator">
          <FieldBlock label="Starting value">
            <UI.Input value={a} onValueChange={setA} inputMode="decimal" style={uiStyles.input} />
          </FieldBlock>
          <FieldBlock label="Ending value">
            <UI.Input value={b} onValueChange={setB} inputMode="decimal" style={uiStyles.input} />
          </FieldBlock>
          <FieldBlock label="Years">
            <UI.Input value={c} onValueChange={setC} inputMode="decimal" style={uiStyles.input} />
          </FieldBlock>
          <StatGrid items={[{ label: "CAGR", value: Number.isFinite(cagr) ? `${cagr.toFixed(2)}%` : "—" }]} />
        </ToolCard>
      );
    }
    return (
      <ToolCard title="Compound Interest">
        <FieldBlock label="Principal">
          <UI.Input value={a} onValueChange={setA} inputMode="decimal" style={uiStyles.input} />
        </FieldBlock>
        <FieldBlock label="Annual rate (%)">
          <UI.Input value={b} onValueChange={setB} inputMode="decimal" style={uiStyles.input} />
        </FieldBlock>
        <FieldBlock label="Years">
          <UI.Input value={c} onValueChange={setC} inputMode="decimal" style={uiStyles.input} />
        </FieldBlock>
        <FieldBlock label="Compounds per year">
          <UI.Input value={d} onValueChange={setD} inputMode="numeric" style={uiStyles.input} />
        </FieldBlock>
        <StatGrid
          items={[
            { label: "Final balance", value: fv.toFixed(2) },
            { label: "Total interest", value: (fv - p).toFixed(2) },
          ]}
        />
      </ToolCard>
    );
  }

  if (slug === "loan-calculator" || slug === "emi-calculator" || slug === "mortgage-calculator") {
    const p = Number(a) || 250000;
    const annual = Number(b) || 6.5;
    const months = Math.max(1, (Number(c) || 30) * 12);
    const i = annual / 100 / 12;
    const emi = i === 0 ? p / months : (p * i * (1 + i) ** months) / ((1 + i) ** months - 1);
    const total = emi * months;
    return (
      <ToolCard title={slug === "emi-calculator" ? "EMI Calculator" : "Loan / Mortgage Calculator"}>
        <FieldBlock label="Loan amount">
          <UI.Input value={a} onValueChange={setA} inputMode="decimal" style={uiStyles.input} />
        </FieldBlock>
        <FieldBlock label="Annual interest rate (%)">
          <UI.Input value={b} onValueChange={setB} inputMode="decimal" style={uiStyles.input} />
        </FieldBlock>
        <FieldBlock label="Term (years)">
          <UI.Input value={c} onValueChange={setC} inputMode="decimal" style={uiStyles.input} />
        </FieldBlock>
        <StatGrid
          items={[
            { label: "Monthly payment", value: emi.toFixed(2) },
            { label: "Total interest", value: (total - p).toFixed(2) },
            { label: "Total payable", value: total.toFixed(2) },
          ]}
        />
      </ToolCard>
    );
  }

  if (slug === "discount-calculator") {
    const price = Number(a) || 0;
    const disc = Number(b) || 0;
    const tax = Number(c) || 0;
    const saved = price * (disc / 100);
    const sub = price - saved;
    const finalPrice = sub * (1 + tax / 100);
    return (
      <ToolCard title="Discount Calculator">
        <FieldBlock label="Original price">
          <UI.Input value={a} onValueChange={setA} inputMode="decimal" style={uiStyles.input} />
        </FieldBlock>
        <FieldBlock label="Discount (%)">
          <UI.Input value={b} onValueChange={setB} inputMode="decimal" style={uiStyles.input} />
        </FieldBlock>
        <FieldBlock label="Sales tax (%)">
          <UI.Input value={c} onValueChange={setC} inputMode="decimal" style={uiStyles.input} />
        </FieldBlock>
        <StatGrid
          items={[
            { label: "Final price", value: finalPrice.toFixed(2) },
            { label: "You save", value: saved.toFixed(2) },
            { label: "Subtotal", value: sub.toFixed(2) },
          ]}
        />
      </ToolCard>
    );
  }

  const bill = Number(a) || 85;
  const tipPct = Number(b) || 15;
  const people = Math.max(1, Number(d) || 2);
  const tip = bill * (tipPct / 100);
  const total = bill + tip;
  return (
    <ToolCard title="Tip & Split Bill Calculator">
      <FieldBlock label="Bill amount">
        <UI.Input value={a} onValueChange={setA} inputMode="decimal" style={uiStyles.input} />
      </FieldBlock>
      <FieldBlock label="Tip (%)">
        <UI.Input value={b} onValueChange={setB} inputMode="decimal" style={uiStyles.input} />
      </FieldBlock>
      <FieldBlock label="Split between (people)">
        <UI.Input value={d} onValueChange={setD} inputMode="numeric" style={uiStyles.input} />
      </FieldBlock>
      <StatGrid
        items={[
          { label: "Tip total", value: tip.toFixed(2) },
          { label: "Total bill", value: total.toFixed(2) },
          { label: "Per person", value: (total / people).toFixed(2) },
        ]}
      />
    </ToolCard>
  );
}

function toRoman(num: number): string {
  if (!Number.isInteger(num) || num < 1 || num > 3999) return "Enter integer 1 – 3999";
  const pairs: [number, string][] = [
    [1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"],
    [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"],
  ];
  let n = num;
  let out = "";
  for (const [v, sym] of pairs) {
    while (n >= v) {
      out += sym;
      n -= v;
    }
  }
  return out;
}

function intToWords(n: number): string {
  if (!Number.isFinite(n) || Math.abs(n) > 1e12) return "Out of range";
  const int = Math.trunc(Math.abs(n));
  if (int === 0) return "zero";
  const ones = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
  const tens = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
  const scales = ["", "thousand", "million", "billion", "trillion"];
  const chunkWords = (x: number): string => {
    const h = Math.floor(x / 100);
    const rem = x % 100;
    const parts: string[] = [];
    if (h) parts.push(`${ones[h]} hundred`);
    if (rem >= 20) parts.push(`${tens[Math.floor(rem / 10)]}${rem % 10 ? "-" + ones[rem % 10] : ""}`);
    else if (rem > 0) parts.push(ones[rem]);
    return parts.join(" ");
  };
  let cur = int;
  let idx = 0;
  const groups: string[] = [];
  while (cur > 0) {
    const chunk = cur % 1000;
    if (chunk) groups.unshift(`${chunkWords(chunk)}${scales[idx] ? " " + scales[idx] : ""}`);
    cur = Math.floor(cur / 1000);
    idx++;
  }
  return `${n < 0 ? "minus " : ""}${groups.join(" ")}`;
}

function NumberDesignToolsMobile({ slug }: { slug: string }) {
  const [input, setInput] = useState(slug === "roman-numerals" ? "2026" : slug === "clamp-generator" || slug === "responsive-font-calculator" ? "16" : "255");
  const [baseFrom, setBaseFrom] = useState("10");
  const [maxPx, setMaxPx] = useState("24");
  const [minVw, setMinVw] = useState("375");
  const [maxVw, setMaxVw] = useState("1280");
  const [wStr, setWStr] = useState("1920");
  const [hStr, setHStr] = useState("1080");
  const [diag, setDiag] = useState("27");

  if (slug === "number-base-converter") {
    const parsed = parseInt(input.trim(), Number(baseFrom));
    const valid = Number.isFinite(parsed) && !Number.isNaN(parsed);
    return (
      <ToolCard title="Number Base Converter">
        <SegmentedChips
          options={[
            { id: "2", label: "Bin (2)" },
            { id: "8", label: "Oct (8)" },
            { id: "10", label: "Dec (10)" },
            { id: "16", label: "Hex (16)" },
          ]}
          value={baseFrom}
          onChange={setBaseFrom}
        />
        <UI.Input value={input} onValueChange={setInput} placeholder="Value..." style={uiStyles.input} />
        <StatGrid
          items={
            valid
              ? [
                  { label: "Decimal", value: parsed.toString(10) },
                  { label: "Hexadecimal", value: parsed.toString(16).toUpperCase() },
                  { label: "Binary", value: parsed.toString(2) },
                  { label: "Octal", value: parsed.toString(8) },
                ]
              : [{ label: "Status", value: "Invalid number for base" }]
          }
        />
      </ToolCard>
    );
  }

  if (slug === "roman-numerals" || slug === "number-to-words" || slug === "amount-in-words") {
    const n = Number(input);
    const out = slug === "roman-numerals" ? toRoman(Math.round(n)) : intToWords(n);
    return (
      <ToolCard title={slug === "roman-numerals" ? "Roman Numerals" : "Number to Words"}>
        <UI.Input value={input} onValueChange={setInput} inputMode="decimal" style={uiStyles.input} />
        <ResultBox label="Converted" value={out} />
      </ToolCard>
    );
  }

  if (slug === "clamp-generator" || slug === "responsive-font-calculator") {
    const c = clampCss(Number(input) || 16, Number(maxPx) || 24, Number(minVw) || 375, Number(maxVw) || 1280);
    return (
      <ToolCard title="CSS clamp() Fluid Scale">
        <FieldBlock label="Min px">
          <UI.Input value={input} onValueChange={setInput} inputMode="decimal" style={uiStyles.input} />
        </FieldBlock>
        <FieldBlock label="Max px">
          <UI.Input value={maxPx} onValueChange={setMaxPx} inputMode="decimal" style={uiStyles.input} />
        </FieldBlock>
        <FieldBlock label="Min / Max viewport px">
          <div style={uiStyles.row}>
            <UI.Input value={minVw} onValueChange={setMinVw} inputMode="decimal" style={uiStyles.input} />
            <UI.Input value={maxVw} onValueChange={setMaxVw} inputMode="decimal" style={uiStyles.input} />
          </div>
        </FieldBlock>
        <ResultBox label="CSS font-size / spacing" value={`font-size: ${c.value};`} mono />
      </ToolCard>
    );
  }

  if (slug === "aspect-ratio" || slug === "dpi-calculator" || slug === "resolution-calculator") {
    const w = Math.max(1, Number(wStr) || 1920);
    const h = Math.max(1, Number(hStr) || 1080);
    const dInch = Math.max(0.1, Number(diag) || 27);
    const gcd = (x: number, y: number): number => (!y ? x : gcd(y, x % y));
    const g = gcd(Math.round(w), Math.round(h)) || 1;
    const ppi = Math.sqrt(w * w + h * h) / dInch;
    return (
      <ToolCard title={slug === "aspect-ratio" ? "Aspect Ratio Calculator" : "DPI / PPI & Resolution"}>
        <FieldBlock label="Width px">
          <UI.Input value={wStr} onValueChange={setWStr} inputMode="numeric" style={uiStyles.input} />
        </FieldBlock>
        <FieldBlock label="Height px">
          <UI.Input value={hStr} onValueChange={setHStr} inputMode="numeric" style={uiStyles.input} />
        </FieldBlock>
        <FieldBlock label="Screen diagonal (inches)">
          <UI.Input value={diag} onValueChange={setDiag} inputMode="decimal" style={uiStyles.input} />
        </FieldBlock>
        <StatGrid
          items={[
            { label: "Aspect Ratio", value: `${Math.round(w) / g}:${Math.round(h) / g}` },
            { label: "Pixels", value: `${((w * h) / 1e6).toFixed(2)} MP` },
            { label: "PPI / DPI", value: ppi.toFixed(1) },
          ]}
        />
      </ToolCard>
    );
  }

  if (slug === "spacing-calculator" || slug === "type-scale") {
    const base = Math.max(4, Number(input) || 16);
    const ratio = Number(diag) || 1.25;
    const steps = slug === "type-scale"
      ? [-2, -1, 0, 1, 2, 3, 4, 5].map((s) => `${s === 0 ? "base" : s > 0 ? `+${s}` : s}: ${(base * ratio ** s).toFixed(2)}px (${((base * ratio ** s) / 16).toFixed(3)}rem)`)
      : [0.25, 0.5, 1, 1.5, 2, 3, 4, 6, 8, 12, 16].map((m) => `space-${m}: ${m * base}px (${(m * base) / 16}rem)`);
    return (
      <ToolCard title={slug === "type-scale" ? "Modular Type Scale" : "Spacing Scale Calculator"}>
        <FieldBlock label="Base (px)">
          <UI.Input value={input} onValueChange={setInput} inputMode="decimal" style={uiStyles.input} />
        </FieldBlock>
        {slug === "type-scale" && (
          <FieldBlock label="Scale ratio (1.125, 1.25, 1.333, 1.618)">
            <UI.Input value={diag} onValueChange={setDiag} inputMode="decimal" style={uiStyles.input} />
          </FieldBlock>
        )}
        <ResultBox label="Generated scale" value={steps.join("\n")} mono />
      </ToolCard>
    );
  }

  const pairings = [
    { name: "Modern Editorial", heading: "Playfair Display", body: "Inter", importCss: "@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600&family=Playfair+Display:wght@600;700&display=swap');" },
    { name: "Clean Tech SaaS", heading: "Plus Jakarta Sans", body: "Inter", importCss: "@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500&family=Plus+Jakarta+Sans:wght@600;700&display=swap');" },
    { name: "Technical Docs", heading: "Space Grotesk", body: "IBM Plex Sans", importCss: "@import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500&family=Space+Grotesk:wght@600;700&display=swap');" },
    { name: "Friendly Consumer", heading: "Outfit", body: "DM Sans", importCss: "@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500&family=Outfit:wght@600;700&display=swap');" },
  ];
  return (
    <ToolCard title="Curated Font Pairings">
      {pairings.map((p) => (
        <ResultBox key={p.name} label={`${p.name}: ${p.heading} + ${p.body}`} value={p.importCss} mono />
      ))}
    </ToolCard>
  );
}

const SAMPLE_ZONES = ["UTC", "America/New_York", "America/Los_Angeles", "Europe/London", "Europe/Berlin", "Asia/Kolkata", "Asia/Tokyo", "Australia/Sydney"];

function TimeToolsMobile({ slug }: { slug: string }) {
  const [input, setInput] = useState(() => String(Math.floor(Date.now() / 1000)));
  const [dateA, setDateA] = useState("2026-01-01");
  const [dateB, setDateB] = useState("2026-12-31");
  const [daysOffset, setDaysOffset] = useState("30");
  const [running, setRunning] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [countdownSec, setCountdownSec] = useState(slug === "pomodoro-timer" ? 25 * 60 : 5 * 60);
  const [zone, setZone] = useState("Asia/Kolkata");

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      if (slug === "stopwatch") setElapsedMs((m) => m + 100);
      else setCountdownSec((s) => (s > 0 ? s - 1 : 0));
    }, slug === "stopwatch" ? 100 : 1000);
    return () => clearInterval(id);
  }, [running, slug]);

  if (slug === "stopwatch" || slug === "timer" || slug === "pomodoro-timer") {
    const isStopwatch = slug === "stopwatch";
    const totalSec = isStopwatch ? Math.floor(elapsedMs / 1000) : countdownSec;
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    const clock = `${hrs ? String(hrs).padStart(2, "0") + ":" : ""}${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    return (
      <ToolCard title={slug === "pomodoro-timer" ? "Pomodoro Timer" : isStopwatch ? "Stopwatch" : "Countdown Timer"}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", paddingBlock: 16 }}>
          <span style={{ fontSize: 42, fontWeight: "700", fontFamily: "monospace", color: uiPalette.text }}>{clock}</span>
        </div>
        <div style={uiStyles.row}>
          <ActionButton label={running ? "Pause" : "Start"} primary onPress={() => setRunning((r) => !r)} />
          <ActionButton
            label="Reset"
            onPress={() => {
              setRunning(false);
              setElapsedMs(0);
              setCountdownSec(slug === "pomodoro-timer" ? 25 * 60 : 5 * 60);
            }}
          />
          {!isStopwatch && (
            <>
              <ActionButton label="5m" onPress={() => { setRunning(false); setCountdownSec(300); }} />
              <ActionButton label="25m" onPress={() => { setRunning(false); setCountdownSec(1500); }} />
            </>
          )}
        </div>
      </ToolCard>
    );
  }

  if (slug === "timezone-converter" || slug === "world-clock") {
    const raw = parseTimeInput(input);
    const d = raw ? ("date" in raw ? raw.date : raw) : new Date();
    return (
      <ToolCard title={slug === "world-clock" ? "World Clock" : "Timezone Converter"} right={<ActionButton label="Now" onPress={() => setInput(String(Math.floor(Date.now() / 1000)))} />}>
        <FieldBlock label="Timestamp or ISO date">
          <UI.Input value={input} onValueChange={setInput} style={uiStyles.input} />
        </FieldBlock>
        <div style={uiStyles.subCard}>
          {SAMPLE_ZONES.map((tz) => (
            <div key={tz} style={uiStyles.between}>
              <span style={uiStyles.label}>{tz} ({zoneOffset(d, tz)})</span>
              <span style={uiStyles.mono}>{formatInZone(d, tz)}</span>
            </div>
          ))}
        </div>
      </ToolCard>
    );
  }

  if (slug === "date-difference" || slug === "add-days" || slug === "working-days" || slug === "duration-calculator" || slug === "countdown-timer") {
    const a = new Date(dateA);
    const b = new Date(dateB);
    const valid = !Number.isNaN(a.getTime()) && !Number.isNaN(b.getTime());
    const diffMs = valid ? b.getTime() - a.getTime() : 0;
    const days = Math.round(diffMs / 86400000);
    let workdays = 0;
    if (valid && Math.abs(days) <= 20000) {
      const start = days >= 0 ? new Date(a) : new Date(b);
      const steps = Math.abs(days);
      for (let i = 0; i <= steps; i++) {
        const cur = new Date(start.getTime() + i * 86400000);
        const wd = cur.getUTCDay();
        if (wd !== 0 && wd !== 6) workdays++;
      }
    }
    const added = !Number.isNaN(a.getTime()) ? new Date(a.getTime() + (Number(daysOffset) || 0) * 86400000).toISOString().slice(0, 10) : "—";

    return (
      <ToolCard title="Date & Working Days Calculator">
        <FieldBlock label="Start date (YYYY-MM-DD)">
          <UI.Input value={dateA} onValueChange={setDateA} style={uiStyles.input} />
        </FieldBlock>
        <FieldBlock label="End date (YYYY-MM-DD)">
          <UI.Input value={dateB} onValueChange={setDateB} style={uiStyles.input} />
        </FieldBlock>
        <FieldBlock label="Days to add/subtract from start">
          <UI.Input value={daysOffset} onValueChange={setDaysOffset} inputMode="numeric" style={uiStyles.input} />
        </FieldBlock>
        <StatGrid
          items={[
            { label: "Total days", value: valid ? days : "—" },
            { label: "Working days", value: valid ? workdays : "—" },
            { label: "Weeks", value: valid ? (days / 7).toFixed(1) : "—" },
            { label: "Start + offset", value: added },
          ]}
        />
      </ToolCard>
    );
  }

  if (slug === "time-calculator" || slug === "eta-calculator" || slug === "benchmark-builder") {
    const pct = Math.max(0.1, Math.min(100, Number(daysOffset) || 25));
    const spent = Math.max(0, Number(input) || 120);
    const totalEst = spent / (pct / 100);
    const remaining = Math.max(0, totalEst - spent);
    return (
      <ToolCard title={slug === "eta-calculator" ? "ETA & Progress Estimator" : slug === "benchmark-builder" ? "JS Performance Benchmark Note" : "Time Duration Calculator"}>
        <FieldBlock label="Elapsed seconds / units">
          <UI.Input value={input} onValueChange={setInput} inputMode="decimal" style={uiStyles.input} />
        </FieldBlock>
        <FieldBlock label="Completion (%)">
          <UI.Input value={daysOffset} onValueChange={setDaysOffset} inputMode="decimal" style={uiStyles.input} />
        </FieldBlock>
        <StatGrid
          items={[
            { label: "Estimated total", value: `${totalEst.toFixed(1)} s` },
            { label: "Remaining ETA", value: `${remaining.toFixed(1)} s` },
          ]}
        />
      </ToolCard>
    );
  }

  const rawParsed = parseTimeInput(input);
  const parsed = rawParsed ? ("date" in rawParsed ? rawParsed.date : rawParsed) : null;
  const w = parsed ? isoWeek(parsed) : null;
  return (
    <ToolCard
      title="Timestamp & ISO Date Converter"
      right={<ActionButton label="Now" onPress={() => setInput(String(Math.floor(Date.now() / 1000)))} />}
    >
      <FieldBlock label="Unix sec, ms, or ISO date">
        <UI.Input value={input} onValueChange={setInput} style={uiStyles.input} />
      </FieldBlock>
      <SegmentedChips options={SAMPLE_ZONES.slice(0, 5).map((z) => ({ id: z, label: z.split("/")[1] || z }))} value={zone} onChange={setZone} />
      {parsed ? (
        <StatGrid
          items={[
            { label: "Unix seconds", value: Math.floor(parsed.getTime() / 1000) },
            { label: "Unix ms", value: parsed.getTime() },
            { label: "ISO 8601", value: parsed.toISOString() },
            { label: "RFC 2822", value: rfc2822(parsed) },
            { label: `Local (${zone})`, value: formatInZone(parsed, zone) },
            { label: "ISO Week / DOY", value: w ? `W${String(w).padStart(2, "0")} / Day ${dayOfYear(parsed)}` : "—" },
            { label: "Relative", value: relativeFrom(parsed) },
          ]}
        />
      ) : (
        <ErrorBanner message="Could not parse timestamp or date string" />
      )}
    </ToolCard>
  );
}

function RandomPhoneIbanEmojiMobile({ slug }: { slug: string }) {
  const [phone, setPhone] = useState("+1 (415) 555-2671");
  const [iban, setIban] = useState("DE89 3704 0044 0532 0130 00");
  const [query, setQuery] = useState("");
  const [min, setMin] = useState("1");
  const [max, setMax] = useState("100");
  const [diceCount, setDiceCount] = useState(2);
  const [diceSides, setDiceSides] = useState(6);
  const [rolled, setRolled] = useState<string>("Tap Roll to generate");
  const [itemsInput, setItemsInput] = useState("Pizza\nSushi\nTacos\nPasta");

  if (slug === "phone-parser-and-formatter") {
    const p = parsePhoneNumberFromString(phone, "US");
    return (
      <ToolCard title="Phone Number Parser & Formatter">
        <FieldBlock label="Phone number">
          <UI.Input value={phone} onValueChange={setPhone} style={uiStyles.input} />
        </FieldBlock>
        {p ? (
          <StatGrid
            items={[
              { label: "Valid", value: p.isValid() ? "Yes" : "No" },
              { label: "Country", value: p.country ?? "—" },
              { label: "E.164", value: p.number },
              { label: "International", value: p.formatInternational() },
              { label: "National", value: p.formatNational() },
              { label: "URI", value: p.getURI() },
            ]}
          />
        ) : (
          <ErrorBanner message="Enter a valid phone number (include +country code if non-US)" />
        )}
      </ToolCard>
    );
  }

  if (slug === "iban-validator-and-parser") {
    const clean = iban.replace(/\s+/g, "").toUpperCase();
    const valid = isValidIBAN(clean);
    return (
      <ToolCard title="IBAN Validator & Formatter">
        <FieldBlock label="IBAN">
          <UI.Input value={iban} onValueChange={setIban} style={uiStyles.input} />
        </FieldBlock>
        <StatGrid
          items={[
            { label: "Status", value: valid ? "Valid IBAN" : "Invalid IBAN" },
            { label: "Country", value: clean.slice(0, 2) || "—" },
            { label: "Check digits", value: clean.slice(2, 4) || "—" },
            { label: "BBAN", value: clean.slice(4) || "—" },
            { label: "Formatted", value: friendlyFormatIBAN(clean) || clean },
          ]}
        />
      </ToolCard>
    );
  }

  if (slug === "emoji-picker") {
    const list = useMemo(() => {
      const q = query.trim().toLowerCase();
      const entries = Object.entries(emojiUnicodeData as Record<string, { name: string; group: string }>);
      const kw = emojiKeywords as Record<string, string[]>;
      return entries
        .filter(([ch, meta]) => !q || meta.name.toLowerCase().includes(q) || (kw[ch] ?? []).some((w) => w.includes(q)))
        .slice(0, 60);
    }, [query]);

    return (
      <ToolCard title="Emoji Search & Picker (Tap to Copy)">
        <UI.Input value={query} onValueChange={setQuery} placeholder="Search emoji (e.g. rocket, heart, check)..." style={uiStyles.input} />
        <div style={uiStyles.row}>
          {list.map(([ch, meta]) => (
            <UI.Button
              key={ch}
              onClick={() => {
                One.Clipboard.setString(ch);
                One.Haptics.selection();
                setRolled(`Copied ${ch} (${meta.name})`);
              }}
              style={uiStyles.chip}
            >
              <span style={{ fontSize: 22 }}>{ch}</span>
            </UI.Button>
          ))}
        </div>
        <span style={uiStyles.label}>{rolled}</span>
      </ToolCard>
    );
  }

  const runRandom = () => {
    if (slug === "dice-roller") {
      const rolls = Array.from({ length: diceCount }, () => 1 + Math.floor(Math.random() * diceSides));
      setRolled(`Rolls: ${rolls.join(", ")}\nTotal: ${rolls.reduce((s, v) => s + v, 0)}`);
    } else if (slug === "random-color") {
      const c = randomColor();
      setRolled(`${rgbToHex(c)}\n${formatRgb(c)}\n${formatHsl(c)}`);
    } else if (slug === "random-name") {
      const first = ["Aarav", "Maya", "Liam", "Nora", "Zoe", "Kai", "Aria", "Noah", "Elena", "Owen"];
      const last = ["Patel", "Chen", "Kim", "Rivera", "Singh", "Miller", "Sato", "Hayes"];
      setRolled(`${first[Math.floor(Math.random() * first.length)]} ${last[Math.floor(Math.random() * last.length)]}`);
    } else if (slug === "random-picker") {
      const items = itemsInput.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean);
      setRolled(items.length ? items[Math.floor(Math.random() * items.length)] : "Add items first");
    } else {
      const lo = Number(min) || 0;
      const hi = Number(max) || 100;
      setRolled(String(Math.floor(Math.min(lo, hi) + Math.random() * (Math.abs(hi - lo) + 1))));
    }
  };

  return (
    <ToolCard title="Random Generator" right={<ActionButton label="Generate" primary onPress={runRandom} />}>
      {slug === "dice-roller" && (
        <>
          <SliderRow label="Dice count" value={diceCount} min={1} max={10} onChange={setDiceCount} />
          <SliderRow label="Sides" value={diceSides} min={4} max={100} onChange={setDiceSides} />
        </>
      )}
      {slug === "random-picker" && <UI.TextArea value={itemsInput} onValueChange={setItemsInput} rows={4} style={uiStyles.textArea} />}
      {slug === "random-number" && (
        <div style={uiStyles.row}>
          <FieldBlock label="Min"><UI.Input value={min} onValueChange={setMin} inputMode="numeric" style={uiStyles.input} /></FieldBlock>
          <FieldBlock label="Max"><UI.Input value={max} onValueChange={setMax} inputMode="numeric" style={uiStyles.input} /></FieldBlock>
        </div>
      )}
      <ResultBox label="Generated result" value={rolled} mono />
    </ToolCard>
  );
}

function ColorCssToolsMobile({ slug }: { slug: string }) {
  const [colorA, setColorA] = useState("#2563eb");
  const [colorB, setColorB] = useState("#ffffff");
  const [harmonyKind, setHarmonyKind] = useState<HarmonyKind>("complementary");
  const [gradPresetIdx, setGradPresetIdx] = useState(0);
  const [angle, setAngle] = useState(135);
  const [shadowX, setShadowX] = useState(0);
  const [shadowY, setShadowY] = useState(12);
  const [shadowBlur, setShadowBlur] = useState(28);
  const [radius, setRadius] = useState(16);

  if (slug === "color-tools" || slug === "palette-generator") {
    const parsed = parseColor(colorA);
    const hex = parsed ? rgbToHex(parsed) : null;
    return (
      <ToolCard title="Color Converter & Palette Studio" right={<ActionButton label="Random" onPress={() => setColorA(rgbToHex(randomColor()))} />}>
        <FieldBlock label="Color (HEX, rgb(), hsl(), name)">
          <UI.Input value={colorA} onValueChange={setColorA} style={uiStyles.input} />
        </FieldBlock>
        {!parsed || !hex ? (
          <ErrorBanner message="Enter a valid CSS color" />
        ) : (
          <>
            <div style={{ height: 48, borderRadius: 10, backgroundColor: hex, borderWidth: 1, borderColor: uiPalette.border }} />
            <StatGrid
              items={[
                { label: "HEX", value: hex },
                { label: "RGB", value: formatRgb(parsed) },
                { label: "HSL", value: formatHsl(parsed) },
                { label: "HSV", value: formatHsv(parsed) },
              ]}
            />
            <SegmentedChips
              options={[
                { id: "complementary", label: "Complementary" },
                { id: "analogous", label: "Analogous" },
                { id: "triadic", label: "Triadic" },
                { id: "split", label: "Split" },
                { id: "tetradic", label: "Tetradic" },
                { id: "monochromatic", label: "Mono" },
              ]}
              value={harmonyKind}
              onChange={setHarmonyKind}
            />
            <ResultBox label="Harmony Hex Colors" value={harmony(parsed, harmonyKind).map((c) => rgbToHex(c)).join("\n")} mono />
            <ResultBox label="Tints & Shades" value={`Tints:\n${tints(parsed).map((c) => rgbToHex(c)).join(", ")}\n\nShades:\n${shades(parsed).map((c) => rgbToHex(c)).join(", ")}\n\nScale (50-950):\n${scale(parsed).map((s) => `${s.stop}: ${rgbToHex(s.color)}`).join("\n")}`} mono />
          </>
        )}
      </ToolCard>
    );
  }

  if (slug === "contrast-checker") {
    const fg = parseColor(colorA);
    const bg = parseColor(colorB);
    const res = fg && bg ? wcag(fg, bg) : null;
    const suggestion = fg && bg ? suggestAccessible(fg, bg, 4.5) : null;
    return (
      <ToolCard title="WCAG Contrast Checker">
        <FieldBlock label="Foreground color">
          <UI.Input value={colorA} onValueChange={setColorA} style={uiStyles.input} />
        </FieldBlock>
        <FieldBlock label="Background color">
          <UI.Input value={colorB} onValueChange={setColorB} style={uiStyles.input} />
        </FieldBlock>
        {res && fg && bg ? (
          <>
            <div style={{ backgroundColor: rgbToHex(bg), borderRadius: 10, padding: 14, borderWidth: 1, borderColor: uiPalette.border }}>
              <span style={{ color: rgbToHex(fg), fontSize: 18, fontWeight: "700" }}>Preview AA / AAA Text Sample</span>
            </div>
            <StatGrid
              items={[
                { label: "Contrast", value: `${contrastRatio(fg, bg).toFixed(2)}:1` },
                { label: "AA Normal", value: res.aaNormal ? "PASS" : "FAIL" },
                { label: "AA Large", value: res.aaLarge ? "PASS" : "FAIL" },
                { label: "AAA Normal", value: res.aaaNormal ? "PASS" : "FAIL" },
              ]}
            />
            {suggestion && !res.aaNormal && (
              <ResultBox label="Suggested accessible foreground" value={rgbToHex(suggestion)} mono />
            )}
          </>
        ) : (
          <ErrorBanner message="Enter valid CSS colors" />
        )}
      </ToolCard>
    );
  }

  if (slug === "gradient-generator") {
    const preset = GRADIENT_PRESETS[gradPresetIdx] ?? GRADIENT_PRESETS[0];
    const spec: GradientSpec = {
      type: "linear",
      angle,
      cx: 50,
      cy: 50,
      shape: "circle",
      stops: preset.stops.map(([color, position], idx) => ({ id: String(idx), color, position })),
    };
    const css = `background: ${gradientCss(spec)};`;
    return (
      <ToolCard title="CSS Gradient Generator">
        <SegmentedChips
          options={GRADIENT_PRESETS.map((p, idx) => ({ id: String(idx), label: p.name }))}
          value={String(gradPresetIdx)}
          onChange={(v) => setGradPresetIdx(Number(v))}
        />
        <SliderRow label="Angle" value={angle} min={0} max={360} step={5} suffix="deg" onChange={setAngle} />
        <ResultBox label="CSS gradient code" value={css} mono />
      </ToolCard>
    );
  }

  if (slug === "css-shadow" || slug === "border-radius") {
    const css =
      slug === "border-radius"
        ? `border-radius: ${radius}px;`
        : `box-shadow: ${shadowX}px ${shadowY}px ${shadowBlur}px rgba(0, 0, 0, 0.22);\nborder-radius: ${radius}px;`;
    return (
      <ToolCard title={slug === "border-radius" ? "Border Radius Generator" : "CSS Box Shadow Generator"}>
        {slug !== "border-radius" && (
          <>
            <SliderRow label="Offset X" value={shadowX} min={-40} max={40} suffix="px" onChange={setShadowX} />
            <SliderRow label="Offset Y" value={shadowY} min={-40} max={40} suffix="px" onChange={setShadowY} />
            <SliderRow label="Blur" value={shadowBlur} min={0} max={80} suffix="px" onChange={setShadowBlur} />
          </>
        )}
        <SliderRow label="Border radius" value={radius} min={0} max={64} suffix="px" onChange={setRadius} />
        <ResultBox label="CSS" value={css} mono />
      </ToolCard>
    );
  }

  const genMap: Record<string, CssGeneratorId> = {
    "text-shadow-generator": "text-shadow",
    "glassmorphism-generator": "glassmorphism",
    "neumorphism-generator": "neumorphism",
    "neo-brutalism-generator": "neo-brutalism",
    "css-button-generator": "button",
    "css-blob-generator": "blob",
    "css-noise-generator": "noise",
  };
  const genId = genMap[slug] ?? "glassmorphism";
  const spec = CSS_GENERATORS[genId];
  const [vals, setVals] = useState<Record<string, string | number | boolean>>(() => {
    const init: Record<string, string | number | boolean> = {};
    for (const c of spec.controls) init[c.key] = c.default;
    return init;
  });

  return (
    <ToolCard title={`CSS ${spec.id} Generator`}>
      {spec.controls.map((c) => {
        if (c.type === "range") {
          return (
            <SliderRow
              key={c.key}
              label={c.label}
              value={Number(vals[c.key] ?? c.default)}
              min={c.min}
              max={c.max}
              suffix={c.unit ?? ""}
              onChange={(v) => setVals((p) => ({ ...p, [c.key]: v }))}
            />
          );
        }
        if (c.type === "toggle") {
          return (
            <SwitchRow
              key={c.key}
              label={c.label}
              checked={Boolean(vals[c.key])}
              onChange={(v) => setVals((p) => ({ ...p, [c.key]: v ? 1 : 0 }))}
            />
          );
        }
        if (c.type === "select") {
          return (
            <FieldBlock key={c.key} label={c.label}>
              <SegmentedChips
                options={c.options.map((o) => ({ id: o.value, label: o.label }))}
                value={String(vals[c.key] ?? c.default)}
                onChange={(v) => setVals((p) => ({ ...p, [c.key]: v }))}
              />
            </FieldBlock>
          );
        }
        return (
          <FieldBlock key={c.key} label={c.label}>
            <UI.Input
              value={String(vals[c.key] ?? c.default)}
              onValueChange={(v) => setVals((p) => ({ ...p, [c.key]: v }))}
              style={uiStyles.input}
            />
          </FieldBlock>
        );
      })}
      <ResultBox label="Generated CSS" value={spec.css(vals as Record<string, string | number>)} mono />
    </ToolCard>
  );
}

export const CALC_TIME_COLOR_SLUGS = new Set([
  ...Object.keys(FORMULA_SLUG_TO_ID),
  ...Object.keys(UNIT_PRESET_MAP),
  "scientific-calculator",
  "percentage-calculator",
  "percentage-change",
  "ratio-calculator",
  "proportion-calculator",
  "compound-interest",
  "cagr-calculator",
  "loan-calculator",
  "emi-calculator",
  "mortgage-calculator",
  "discount-calculator",
  "tip-calculator",
  "split-bill",
  "number-base-converter",
  "roman-numerals",
  "number-to-words",
  "amount-in-words",
  "clamp-generator",
  "responsive-font-calculator",
  "aspect-ratio",
  "dpi-calculator",
  "resolution-calculator",
  "spacing-calculator",
  "type-scale",
  "font-pairing",
  "timestamp-converter",
  "unix-timestamp",
  "date-difference",
  "add-days",
  "week-number",
  "iso-8601-formatter",
  "relative-time",
  "countdown-timer",
  "duration-calculator",
  "working-days",
  "timezone-converter",
  "world-clock",
  "time-calculator",
  "stopwatch",
  "timer",
  "pomodoro-timer",
  "eta-calculator",
  "benchmark-builder",
  "random-number",
  "random-color",
  "random-name",
  "random-picker",
  "dice-roller",
  "phone-parser-and-formatter",
  "iban-validator-and-parser",
  "emoji-picker",
  "color-tools",
  "palette-generator",
  "contrast-checker",
  "gradient-generator",
  "css-shadow",
  "border-radius",
  "text-shadow-generator",
  "glassmorphism-generator",
  "neumorphism-generator",
  "neo-brutalism-generator",
  "css-button-generator",
  "css-blob-generator",
  "css-noise-generator",
]);

export function CalcTimeColorToolsMobile({ slug, title }: { slug: string; title: string }) {
  if (slug in FORMULA_SLUG_TO_ID) return <FormulaCalculatorMobile formulaId={FORMULA_SLUG_TO_ID[slug]} title={title} />;
  if (slug in UNIT_PRESET_MAP) return <UnitConverterMobile slug={slug} />;
  if (slug === "scientific-calculator") return <ScientificCalcMobile />;
  if (
    slug === "percentage-calculator" ||
    slug === "percentage-change" ||
    slug === "ratio-calculator" ||
    slug === "proportion-calculator" ||
    slug === "compound-interest" ||
    slug === "cagr-calculator" ||
    slug === "loan-calculator" ||
    slug === "emi-calculator" ||
    slug === "mortgage-calculator" ||
    slug === "discount-calculator" ||
    slug === "tip-calculator" ||
    slug === "split-bill"
  ) {
    return <FinanceMathExtraMobile slug={slug} />;
  }
  if (
    slug === "number-base-converter" ||
    slug === "roman-numerals" ||
    slug === "number-to-words" ||
    slug === "amount-in-words" ||
    slug === "clamp-generator" ||
    slug === "responsive-font-calculator" ||
    slug === "aspect-ratio" ||
    slug === "dpi-calculator" ||
    slug === "resolution-calculator" ||
    slug === "spacing-calculator" ||
    slug === "type-scale" ||
    slug === "font-pairing"
  ) {
    return <NumberDesignToolsMobile slug={slug} />;
  }
  if (
    slug === "timestamp-converter" ||
    slug === "unix-timestamp" ||
    slug === "date-difference" ||
    slug === "add-days" ||
    slug === "week-number" ||
    slug === "iso-8601-formatter" ||
    slug === "relative-time" ||
    slug === "countdown-timer" ||
    slug === "duration-calculator" ||
    slug === "working-days" ||
    slug === "timezone-converter" ||
    slug === "world-clock" ||
    slug === "time-calculator" ||
    slug === "stopwatch" ||
    slug === "timer" ||
    slug === "pomodoro-timer" ||
    slug === "eta-calculator" ||
    slug === "benchmark-builder"
  ) {
    return <TimeToolsMobile slug={slug} />;
  }
  if (
    slug === "random-number" ||
    slug === "random-color" ||
    slug === "random-name" ||
    slug === "random-picker" ||
    slug === "dice-roller" ||
    slug === "phone-parser-and-formatter" ||
    slug === "iban-validator-and-parser" ||
    slug === "emoji-picker"
  ) {
    return <RandomPhoneIbanEmojiMobile slug={slug} />;
  }
  return <ColorCssToolsMobile slug={slug} />;
}
