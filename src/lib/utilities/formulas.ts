/* Data-driven calculator formulas ported from the original Everything Kit build. */

export type FormulaInput = {
  key: string;
  label: string;
  default: string;
  suffix?: string;
  prefix?: string;
  hint?: string;
  type?: "text" | "select" | "list";
  options?: { value: string; label: string }[];
};

export type FormulaResult = {
  label: string;
  value: number | string;
  format?: "money" | "percent" | "int" | "multiple" | "number" | "text";
  sub?: string;
};

export type FormulaValues = Record<string, number | number[] | string>;
export type Formula = {
  id: string;
  inputs: FormulaInput[];
  explain?: string;
  compute: (values: FormulaValues) => FormulaResult[] | string;
};

const asNumber = (value: unknown) => (typeof value === "number" ? value : NaN);
const asArray = (value: unknown) => (Array.isArray(value) ? value : []);
const allFinite = (...values: number[]) => values.every(Number.isFinite);
const INVALID = "Enter numbers in every field.";

const num = (key: string, label: string, def: string): FormulaInput => ({ key, label, default: def });
const rate = (key = "rate", label = "Rate", def = "10"): FormulaInput => ({ key, label, default: def, suffix: "%" });

const gcdBig = (a: bigint, b: bigint) => {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y) [x, y] = [y, x % y];
  return x;
};

function primeFactors(value: number) {
  const factors: number[] = [];
  let rest = Math.floor(Math.abs(value));
  for (let divisor = 2; divisor * divisor <= rest; divisor += divisor === 2 ? 1 : 2) {
    while (rest % divisor === 0) {
      factors.push(divisor);
      rest /= divisor;
    }
  }
  if (rest > 1) factors.push(rest);
  return factors;
}

type Fraction = { n: bigint; d: bigint };

function normalizeFraction({ n, d }: Fraction): Fraction {
  if (d < 0n) ({ n, d } = { n: -n, d: -d });
  const divisor = gcdBig(n, d) || 1n;
  return { n: n / divisor, d: d / divisor };
}

function parseFraction(text: string): Fraction | null {
  const trimmed = text.trim();
  let match = trimmed.match(/^(-?\d+)\s+(\d+)\/(\d+)$/);
  if (match) {
    const whole = BigInt(match[1]);
    const denominator = BigInt(match[3]);
    if (denominator === 0n) return null;
    const numerator = BigInt(match[2]);
    return normalizeFraction({ n: whole < 0n ? whole * denominator - numerator : whole * denominator + numerator, d: denominator });
  }
  match = trimmed.match(/^(-?\d+)\/(-?\d+)$/);
  if (match) return BigInt(match[2]) === 0n ? null : normalizeFraction({ n: BigInt(match[1]), d: BigInt(match[2]) });
  match = trimmed.match(/^(-?)(\d*)(?:\.(\d+))?$/);
  if (match && (match[2] || match[3])) {
    const decimals = match[3] ?? "";
    return normalizeFraction({ n: BigInt((match[2] || "0") + decimals) * (match[1] ? -1n : 1n), d: 10n ** BigInt(decimals.length) });
  }
  return null;
}

const fractionText = (fraction: Fraction) => (fraction.d === 1n ? String(fraction.n) : `${fraction.n}/${fraction.d}`);

export const parseList = (text: string) =>
  text
    .split(/[\s,;]+/)
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map(Number)
    .filter(Number.isFinite);

export const FORMULAS: Record<string, Formula> = {
  "simple-interest": {
    id: "simple-interest",
    inputs: [num("principal", "Principal", "10000"), rate("rate", "Annual rate", "6"), { key: "years", label: "Time", default: "5", suffix: "years" }],
    explain: "Interest = principal × rate × time",
    compute: (v) => {
      const [principal, r, years] = [asNumber(v.principal), asNumber(v.rate), asNumber(v.years)];
      if (!allFinite(principal, r, years)) return INVALID;
      const interest = (principal * r * years) / 100;
      return [
        { label: "Total amount", value: principal + interest, format: "money" },
        { label: "Interest", value: interest, format: "money" },
        { label: "Interest per year", value: interest / (years || 1), format: "money" },
      ];
    },
  },
  roi: {
    id: "roi",
    inputs: [num("cost", "Amount invested", "5000"), num("value", "Amount returned", "7250"), { key: "years", label: "Holding period (optional)", default: "", suffix: "years" }],
    explain: "ROI = (returned − invested) ÷ invested",
    compute: (v) => {
      const [cost, value, years] = [asNumber(v.cost), asNumber(v.value), asNumber(v.years)];
      if (!allFinite(cost, value) || cost === 0) return "Enter the amount invested and returned.";
      const out: FormulaResult[] = [
        { label: "Return on investment", value: ((value - cost) / cost) * 100, format: "percent" },
        { label: "Net profit", value: value - cost, format: "money" },
      ];
      if (years > 0) out.push({ label: "Annualized return", value: ((value / cost) ** (1 / years) - 1) * 100, format: "percent" });
      return out;
    },
  },
  sip: {
    id: "sip",
    inputs: [num("monthly", "Monthly investment", "500"), rate("rate", "Expected annual return", "12"), { key: "years", label: "Duration", default: "10", suffix: "years" }],
    explain: "FV = P × ((1 + i)ⁿ − 1) ÷ i × (1 + i), with i = monthly rate, n = months",
    compute: (v) => {
      const [monthly, r, years] = [asNumber(v.monthly), asNumber(v.rate), asNumber(v.years)];
      if (!allFinite(monthly, r, years)) return INVALID;
      const i = r / 100 / 12;
      const months = Math.round(12 * years);
      const future = i === 0 ? monthly * months : ((Math.pow(1 + i, months) - 1) / i) * monthly * (1 + i);
      return [
        { label: "Future value", value: future, format: "money" },
        { label: "Total invested", value: monthly * months, format: "money" },
        { label: "Estimated gains", value: future - monthly * months, format: "money" },
      ];
    },
  },
  inflation: {
    id: "inflation",
    inputs: [num("amount", "Amount today", "1000"), rate("rate", "Annual inflation", "3"), { key: "years", label: "Years", default: "10" }],
    explain: "Future cost = amount × (1 + inflation)ʸᵉᵃʳˢ",
    compute: (v) => {
      const [amount, r, years] = [asNumber(v.amount), asNumber(v.rate), asNumber(v.years)];
      if (!allFinite(amount, r, years)) return INVALID;
      const factor = Math.pow(1 + r / 100, years);
      return [
        { label: "Future cost of the same things", value: amount * factor, format: "money" },
        { label: "What today's amount will buy", value: amount / factor, format: "money", sub: "in today's money" },
        { label: "Total price increase", value: (factor - 1) * 100, format: "percent" },
      ];
    },
  },
  "profit-margin": {
    id: "profit-margin",
    inputs: [num("cost", "Cost", "40"), num("price", "Selling price", "65")],
    explain: "Margin = profit ÷ price · Markup = profit ÷ cost",
    compute: (v) => {
      const [cost, price] = [asNumber(v.cost), asNumber(v.price)];
      return allFinite(cost, price) && price !== 0
        ? [
            { label: "Gross margin", value: ((price - cost) / price) * 100, format: "percent" },
            { label: "Profit", value: price - cost, format: "money" },
            { label: "Markup", value: cost ? ((price - cost) / cost) * 100 : NaN, format: "percent" },
          ]
        : INVALID;
    },
  },
  markup: {
    id: "markup",
    inputs: [num("cost", "Cost", "40"), rate("markup", "Markup", "50")],
    explain: "Price = cost × (1 + markup)",
    compute: (v) => {
      const [cost, markup] = [asNumber(v.cost), asNumber(v.markup)];
      if (!allFinite(cost, markup)) return INVALID;
      const price = cost * (1 + markup / 100);
      return [
        { label: "Selling price", value: price, format: "money" },
        { label: "Profit", value: price - cost, format: "money" },
        { label: "Gross margin", value: price ? ((price - cost) / price) * 100 : NaN, format: "percent" },
      ];
    },
  },
  "break-even": {
    id: "break-even",
    inputs: [num("fixed", "Fixed costs", "12000"), num("price", "Price per unit", "50"), num("variable", "Variable cost per unit", "20")],
    explain: "Break-even units = fixed costs ÷ (price − variable cost)",
    compute: (v) => {
      const [fixed, price, variable] = [asNumber(v.fixed), asNumber(v.price), asNumber(v.variable)];
      if (!allFinite(fixed, price, variable)) return INVALID;
      if (price <= variable) return "The price must be higher than the variable cost per unit to ever break even.";
      const units = fixed / (price - variable);
      return [
        { label: "Break-even units", value: Math.ceil(units), format: "int", sub: `${units.toFixed(2)} exactly` },
        { label: "Break-even revenue", value: Math.ceil(units) * price, format: "money" },
        { label: "Contribution margin per unit", value: price - variable, format: "money" },
      ];
    },
  },
  revenue: {
    id: "revenue",
    inputs: [
      { key: "units", label: "Units sold", default: "1200" },
      num("price", "Price per unit", "29"),
      rate("discount", "Average discount", "0"),
      rate("growth", "Monthly growth (projection)", "5"),
      { key: "months", label: "Project over", default: "12", suffix: "months" },
    ],
    explain: "Revenue = units × price × (1 − discount); projected with compound monthly growth",
    compute: (v) => {
      const [units, price, discount, growth, months] = [asNumber(v.units), asNumber(v.price), asNumber(v.discount) || 0, asNumber(v.growth) || 0, asNumber(v.months) || 0];
      if (!allFinite(units, price)) return INVALID;
      const base = units * price * (1 - discount / 100);
      let total = 0;
      for (let month = 0; month < months; month++) total += base * Math.pow(1 + growth / 100, month);
      return [
        { label: "Revenue this period", value: base, format: "money" },
        { label: `Total over ${months} months`, value: total, format: "money" },
        { label: "Final month revenue", value: base * Math.pow(1 + growth / 100, Math.max(0, months - 1)), format: "money" },
      ];
    },
  },
  commission: {
    id: "commission",
    inputs: [num("sale", "Sale amount", "18000"), rate("rate", "Commission rate", "5"), num("base", "Base pay (optional)", "0")],
    compute: (v) => {
      const [sale, r, base] = [asNumber(v.sale), asNumber(v.rate), asNumber(v.base) || 0];
      return allFinite(sale, r)
        ? [
            { label: "Commission", value: (sale * r) / 100, format: "money" },
            { label: "Total earnings", value: base + (sale * r) / 100, format: "money" },
          ]
        : INVALID;
    },
  },
  salary: {
    id: "salary",
    inputs: [
      {
        key: "mode",
        label: "I know my",
        default: "hourly",
        type: "select",
        options: [
          { value: "hourly", label: "Hourly rate" },
          { value: "annual", label: "Annual salary" },
        ],
      },
      num("amount", "Amount", "35"),
      { key: "hours", label: "Hours per week", default: "40" },
      { key: "weeks", label: "Paid weeks per year", default: "52" },
    ],
    explain: "Annual = hourly × hours per week × weeks per year",
    compute: (v) => {
      const [amount, hours, weeks] = [asNumber(v.amount), asNumber(v.hours), asNumber(v.weeks)];
      if (!allFinite(amount, hours, weeks) || !hours || !weeks) return INVALID;
      const annual = v.mode === "annual" ? amount : amount * hours * weeks;
      return [
        { label: v.mode === "annual" ? "Hourly rate" : "Annual salary", value: v.mode === "annual" ? annual / (hours * weeks) : annual, format: "money" },
        { label: "Monthly", value: annual / 12, format: "money" },
        { label: "Weekly", value: annual / weeks, format: "money" },
        { label: "Daily (5-day week)", value: annual / weeks / 5, format: "money" },
      ];
    },
  },
  roas: {
    id: "roas",
    inputs: [num("spend", "Ad spend", "2000"), num("revenue", "Revenue from ads", "7400")],
    explain: "ROAS = revenue ÷ ad spend",
    compute: (v) => {
      const [spend, revenue] = [asNumber(v.spend), asNumber(v.revenue)];
      return allFinite(spend, revenue) && spend !== 0
        ? [
            { label: "Return on ad spend", value: revenue / spend, format: "multiple" },
            { label: "ROAS %", value: (revenue / spend) * 100, format: "percent" },
            { label: "Revenue minus spend", value: revenue - spend, format: "money" },
          ]
        : INVALID;
    },
  },
  "conversion-rate": {
    id: "conversion-rate",
    inputs: [
      { key: "visitors", label: "Visitors", default: "12500" },
      { key: "conversions", label: "Conversions", default: "310" },
    ],
    compute: (v) => {
      const [visitors, conversions] = [asNumber(v.visitors), asNumber(v.conversions)];
      return allFinite(visitors, conversions) && visitors !== 0
        ? [
            { label: "Conversion rate", value: (conversions / visitors) * 100, format: "percent" },
            { label: "Visitors per conversion", value: visitors / conversions, format: "number" },
          ]
        : INVALID;
    },
  },
  ctr: {
    id: "ctr",
    inputs: [
      { key: "impressions", label: "Impressions", default: "48000" },
      { key: "clicks", label: "Clicks", default: "960" },
    ],
    explain: "CTR = clicks ÷ impressions",
    compute: (v) => {
      const [impressions, clicks] = [asNumber(v.impressions), asNumber(v.clicks)];
      return allFinite(impressions, clicks) && impressions !== 0 ? [{ label: "Click-through rate", value: (clicks / impressions) * 100, format: "percent" }] : INVALID;
    },
  },
  cpm: {
    id: "cpm",
    inputs: [num("cost", "Campaign cost", "750"), { key: "impressions", label: "Impressions", default: "150000" }],
    explain: "CPM = cost ÷ impressions × 1,000",
    compute: (v) => {
      const [cost, impressions] = [asNumber(v.cost), asNumber(v.impressions)];
      return allFinite(cost, impressions) && impressions !== 0 ? [{ label: "Cost per 1,000 impressions", value: (cost / impressions) * 1e3, format: "money" }] : INVALID;
    },
  },
  cpc: {
    id: "cpc",
    inputs: [num("cost", "Campaign cost", "750"), { key: "clicks", label: "Clicks", default: "1200" }],
    explain: "CPC = cost ÷ clicks",
    compute: (v) => {
      const [cost, clicks] = [asNumber(v.cost), asNumber(v.clicks)];
      return allFinite(cost, clicks) && clicks !== 0 ? [{ label: "Cost per click", value: cost / clicks, format: "money" }] : INVALID;
    },
  },
  vat: {
    id: "vat",
    inputs: [
      {
        key: "mode",
        label: "Amount is",
        default: "net",
        type: "select",
        options: [
          { value: "net", label: "Before tax (add tax)" },
          { value: "gross", label: "Including tax (remove tax)" },
        ],
      },
      num("amount", "Amount", "100"),
      rate("rate", "Tax rate (VAT / GST / sales tax)", "20"),
    ],
    compute: (v) => {
      const [amount, r] = [asNumber(v.amount), asNumber(v.rate)];
      if (!allFinite(amount, r)) return INVALID;
      const net = v.mode === "gross" ? amount / (1 + r / 100) : amount;
      return [
        { label: v.mode === "gross" ? "Amount before tax" : "Total with tax", value: v.mode === "gross" ? net : net * (1 + r / 100), format: "money" },
        { label: "Tax", value: (net * r) / 100, format: "money" },
      ];
    },
  },
  "unit-price": {
    id: "unit-price",
    inputs: [
      num("priceA", "Price A", "4.99"),
      { key: "qtyA", label: "Quantity A", default: "500", suffix: "g / ml / pcs" },
      num("priceB", "Price B", "8.49"),
      { key: "qtyB", label: "Quantity B", default: "1000", suffix: "g / ml / pcs" },
    ],
    compute: (v) => {
      const [priceA, qtyA, priceB, qtyB] = [asNumber(v.priceA), asNumber(v.qtyA), asNumber(v.priceB), asNumber(v.qtyB)];
      if (!allFinite(priceA, qtyA, priceB, qtyB) || !qtyA || !qtyB) return INVALID;
      const [unitA, unitB] = [priceA / qtyA, priceB / qtyB];
      return [
        {
          label: "Best value",
          value: unitA === unitB ? "Same price per unit" : unitA < unitB ? "A is cheaper" : "B is cheaper",
          format: "text",
          sub: `${((Math.abs(unitA - unitB) / Math.max(unitA, unitB)) * 100).toFixed(1)}% less per unit`,
        },
        { label: "A per unit", value: unitA, format: "number" },
        { label: "B per unit", value: unitB, format: "number" },
      ];
    },
  },
  "savings-goal": {
    id: "savings-goal",
    inputs: [num("goal", "Goal", "20000"), num("current", "Saved so far", "2500"), num("monthly", "Monthly saving", "600"), rate("rate", "Annual interest", "4")],
    compute: (v) => {
      const [goal, current, monthly, r] = [asNumber(v.goal), asNumber(v.current) || 0, asNumber(v.monthly), asNumber(v.rate) || 0];
      if (!allFinite(goal, monthly)) return INVALID;
      const monthlyRate = r / 100 / 12;
      let balance = current;
      let months = 0;
      while (balance < goal && months < 1200) {
        balance = balance * (1 + monthlyRate) + monthly;
        months++;
      }
      return balance < goal
        ? "At this rate the goal takes more than 100 years."
        : [
            { label: "Time to reach your goal", value: `${Math.floor(months / 12)}y ${months % 12}m`, format: "text", sub: `${months} months` },
            { label: "Balance at the end", value: balance, format: "money" },
            { label: "Interest earned", value: balance - current - monthly * months, format: "money" },
          ];
    },
  },
  "rule-of-72": {
    id: "rule-of-72",
    inputs: [rate("rate", "Annual return", "8")],
    explain: "Years to double ≈ 72 ÷ rate (exact: ln 2 ÷ ln(1 + rate))",
    compute: (v) => {
      const r = asNumber(v.rate);
      return !allFinite(r) || r <= 0
        ? "Enter a positive rate."
        : [
            { label: "Years to double (exact)", value: Math.log(2) / Math.log(1 + r / 100), format: "number" },
            { label: "Rule of 72 estimate", value: 72 / r, format: "number" },
          ];
    },
  },
  average: {
    id: "average",
    inputs: [{ key: "values", label: "Numbers", default: "12, 18, 7, 22, 15", type: "list", hint: "Separate with commas, spaces or new lines" }],
    compute: (v) => {
      const values = asArray(v.values);
      if (!values.length) return "Enter some numbers.";
      const sum = values.reduce((total, value) => total + value, 0);
      return [
        { label: "Average (mean)", value: sum / values.length, format: "number" },
        { label: "Sum", value: sum, format: "number" },
        { label: "Count", value: values.length, format: "int" },
      ];
    },
  },
  "weighted-average": {
    id: "weighted-average",
    inputs: [
      { key: "values", label: "Values", default: "90, 75, 82", type: "list" },
      { key: "weights", label: "Weights", default: "0.5, 0.2, 0.3", type: "list", hint: "One weight per value, in the same order" },
    ],
    explain: "Σ(value × weight) ÷ Σ(weight)",
    compute: (v) => {
      const values = asArray(v.values);
      const weights = asArray(v.weights);
      if (!values.length || values.length !== weights.length) return "Enter the same number of values and weights.";
      const totalWeight = weights.reduce((total, weight) => total + weight, 0);
      return totalWeight === 0
        ? "Weights can't add up to zero."
        : [
            { label: "Weighted average", value: values.reduce((total, value, index) => total + value * weights[index], 0) / totalWeight, format: "number" },
            { label: "Total weight", value: totalWeight, format: "number" },
            { label: "Plain average", value: values.reduce((total, value) => total + value, 0) / values.length, format: "number" },
          ];
    },
  },
  prime: {
    id: "prime",
    inputs: [{ key: "n", label: "Number", default: "97" }],
    compute: (v) => {
      const value = asNumber(v.n);
      if (!Number.isInteger(value) || value < 0 || value > Number.MAX_SAFE_INTEGER) return "Enter a whole number up to 9,007,199,254,740,991.";
      if (value < 2) return [{ label: "Prime?", value: "No", format: "text", sub: "Primes start at 2" }];
      const factors = primeFactors(value);
      let next = value + 1;
      while (primeFactors(next).length !== 1) next++;
      return [
        { label: "Prime?", value: factors.length === 1 ? "Yes: prime" : "No: composite", format: "text" },
        { label: "Prime factorization", value: factors.join(" × "), format: "text" },
        { label: "Next prime", value: next, format: "int" },
      ];
    },
  },
  "gcd-lcm": {
    id: "gcd-lcm",
    inputs: [{ key: "values", label: "Whole numbers", default: "24, 36, 60", type: "list" }],
    compute: (v) => {
      const values = asArray(v.values);
      if (values.length < 2 || !values.every(Number.isInteger)) return "Enter at least two whole numbers.";
      const big = values.map((value) => BigInt(value));
      const divisor = big.reduce((a, b) => gcdBig(a, b));
      const multiple = big.reduce((a, b) => (a === 0n || b === 0n ? 0n : (a < 0n ? -a : a) * ((b < 0n ? -b : b) / gcdBig(a, b))));
      return [
        { label: "Greatest common divisor", value: divisor.toString(), format: "text" },
        { label: "Least common multiple", value: multiple.toString(), format: "text" },
      ];
    },
  },
  factorial: {
    id: "factorial",
    inputs: [{ key: "n", label: "n", default: "20" }],
    compute: (v) => {
      const value = asNumber(v.n);
      if (!Number.isInteger(value) || value < 0 || value > 5e3) return "Enter a whole number from 0 to 5,000.";
      let result = 1n;
      for (let factor = 2n; factor <= BigInt(value); factor++) result *= factor;
      const text = result.toString();
      return [
        { label: `${value}!`, value: text.length > 80 ? `${text.slice(0, 40)}…${text.slice(-20)}` : text, format: "text", sub: text.length > 80 ? "Use copy for the full value" : undefined },
        { label: "Digits", value: text.length, format: "int" },
        { label: "Scientific", value: text.length > 1 ? `${text[0]}.${text.slice(1, 7)} × 10^${text.length - 1}` : text, format: "text" },
      ];
    },
  },
  exponent: {
    id: "exponent",
    inputs: [
      { key: "base", label: "Base", default: "2" },
      { key: "exp", label: "Exponent", default: "10" },
    ],
    compute: (v) => {
      const [base, exponent] = [asNumber(v.base), asNumber(v.exp)];
      return allFinite(base, exponent)
        ? [
            { label: "bᵉ", value: Math.pow(base, exponent), format: "number" },
            { label: `${exponent}th root of ${base}`, value: exponent === 0 ? NaN : Math.pow(base, 1 / exponent), format: "number" },
          ]
        : INVALID;
    },
  },
  logarithm: {
    id: "logarithm",
    inputs: [
      { key: "x", label: "Value", default: "1000" },
      { key: "base", label: "Base", default: "10" },
    ],
    compute: (v) => {
      const [value, base] = [asNumber(v.x), asNumber(v.base)];
      return !allFinite(value, base) || value <= 0 || base <= 0 || base === 1
        ? "The value must be positive and the base positive and not 1."
        : [
            { label: `log${base}(${value})`, value: Math.log(value) / Math.log(base), format: "number" },
            { label: "Natural log ln", value: Math.log(value), format: "number" },
            { label: "log₂", value: Math.log2(value), format: "number" },
          ];
    },
  },
  modulo: {
    id: "modulo",
    inputs: [
      { key: "a", label: "Dividend", default: "-17" },
      { key: "b", label: "Divisor", default: "5" },
    ],
    explain: "Remainder keeps the dividend's sign; modulo is always between 0 and the divisor",
    compute: (v) => {
      const [a, b] = [asNumber(v.a), asNumber(v.b)];
      return allFinite(a, b) && b !== 0
        ? [
            { label: "a mod b", value: ((a % b) + b) % b, format: "number" },
            { label: "Remainder (a % b)", value: a % b, format: "number" },
            { label: "Integer quotient", value: Math.floor(a / b), format: "int" },
          ]
        : "The divisor can't be zero.";
    },
  },
  quadratic: {
    id: "quadratic",
    inputs: [
      { key: "a", label: "a", default: "1" },
      { key: "b", label: "b", default: "-3" },
      { key: "c", label: "c", default: "2" },
    ],
    explain: "x = (−b ± √(b² − 4ac)) ÷ 2a",
    compute: (v) => {
      const [a, b, c] = [asNumber(v.a), asNumber(v.b), asNumber(v.c)];
      if (!allFinite(a, b, c) || a === 0) return "a can't be zero.";
      const discriminant = b * b - 4 * a * c;
      const round = (value: number) => Number(value.toPrecision(10));
      if (discriminant >= 0) {
        return [
          { label: "Roots", value: `x = ${round((-b + Math.sqrt(discriminant)) / (2 * a))}, ${round((-b - Math.sqrt(discriminant)) / (2 * a))}`, format: "text" },
          { label: "Discriminant", value: discriminant, format: "number" },
        ];
      }
      const real = round(-b / (2 * a));
      const imaginary = round(Math.sqrt(-discriminant) / (2 * a));
      return [
        { label: "Complex roots", value: `x = ${real} ± ${Math.abs(imaginary)}i`, format: "text" },
        { label: "Discriminant", value: discriminant, format: "number" },
      ];
    },
  },
  fraction: {
    id: "fraction",
    inputs: [
      { key: "a", label: "First fraction", default: "3/4", type: "text", hint: "e.g. 3/4, 1 1/2, 0.25" },
      { key: "op", label: "Operation", default: "+", type: "select", options: ["+", "−", "×", "÷"].map((op) => ({ value: op, label: op })) },
      { key: "b", label: "Second fraction", default: "2/3", type: "text" },
    ],
    compute: (v) => {
      const first = parseFraction(String(v.a));
      const second = parseFraction(String(v.b));
      if (!first || !second) return "Enter fractions like 3/4, 1 1/2 or 0.25.";
      let raw: Fraction;
      if (v.op === "+") raw = { n: first.n * second.d + second.n * first.d, d: first.d * second.d };
      else if (v.op === "−") raw = { n: first.n * second.d - second.n * first.d, d: first.d * second.d };
      else if (v.op === "×") raw = { n: first.n * second.n, d: first.d * second.d };
      else {
        if (second.n === 0n) return "Can't divide by zero.";
        raw = { n: first.n * second.d, d: first.d * second.n };
      }
      const result = normalizeFraction(raw);
      const whole = result.n / result.d;
      const remainder = result.n % result.d;
      const mixed = remainder === 0n ? String(whole) : whole === 0n ? fractionText(result) : `${whole} ${remainder < 0n ? -remainder : remainder}/${result.d}`;
      return [
        { label: "Result", value: fractionText(result), format: "text" },
        { label: "Mixed number", value: mixed, format: "text" },
        { label: "Decimal", value: Number(result.n) / Number(result.d), format: "number" },
      ];
    },
  },
  "px-rem": {
    id: "px-rem",
    inputs: [
      {
        key: "mode",
        label: "Convert",
        default: "px",
        type: "select",
        options: [
          { value: "px", label: "px → rem / em" },
          { value: "rem", label: "rem / em → px" },
        ],
      },
      { key: "value", label: "Value", default: "24" },
      { key: "root", label: "Root / parent font size", default: "16", suffix: "px" },
    ],
    explain: "rem = px ÷ root font size · em is relative to the parent font size",
    compute: (v) => {
      const [value, root] = [asNumber(v.value), asNumber(v.root)];
      if (!allFinite(value, root) || root <= 0) return INVALID;
      const converted = v.mode === "rem" ? value * root : value / root;
      const unit = v.mode === "rem" ? "px" : "rem";
      return [
        { label: v.mode === "rem" ? "Pixels" : "rem", value: `${+converted.toFixed(4)}${unit}`, format: "text" },
        { label: v.mode === "rem" ? "In px" : "em (same parent size)", value: `${+converted.toFixed(4)}${v.mode === "rem" ? "px" : "em"}`, format: "text" },
        { label: "Percent of root", value: v.mode === "rem" ? 100 * value : (value / root) * 100, format: "percent" },
      ];
    },
  },
  viewport: {
    id: "viewport",
    inputs: [
      { key: "value", label: "Value", default: "5" },
      { key: "unit", label: "Unit", default: "vw", type: "select", options: ["vw", "vh", "vmin", "vmax", "px"].map((unit) => ({ value: unit, label: unit })) },
      { key: "w", label: "Viewport width", default: "1440", suffix: "px" },
      { key: "h", label: "Viewport height", default: "900", suffix: "px" },
    ],
    explain: "1vw = 1% of viewport width · 1vh = 1% of height",
    compute: (v) => {
      const [value, width, height] = [asNumber(v.value), asNumber(v.w), asNumber(v.h)];
      if (!allFinite(value, width, height) || !width || !height) return INVALID;
      const pixels = v.unit === "px" ? value : (value / 100) * (v.unit === "vw" ? width : v.unit === "vh" ? height : v.unit === "vmin" ? Math.min(width, height) : Math.max(width, height));
      return [
        { label: "Pixels", value: `${+pixels.toFixed(3)}px`, format: "text" },
        { label: "vw", value: `${+((pixels / width) * 100).toFixed(4)}vw`, format: "text" },
        { label: "vh", value: `${+((pixels / height) * 100).toFixed(4)}vh`, format: "text" },
        { label: "rem (16px root)", value: `${+(pixels / 16).toFixed(4)}rem`, format: "text" },
      ];
    },
  },
  "grid-8": {
    id: "grid-8",
    inputs: [
      { key: "value", label: "Value", default: "37", suffix: "px" },
      { key: "base", label: "Grid base", default: "8", suffix: "px" },
    ],
    explain: "Snap any size to the nearest multiple of the grid",
    compute: (v) => {
      const [value, base] = [asNumber(v.value), asNumber(v.base)];
      if (!allFinite(value, base) || base <= 0) return INVALID;
      const nearest = Math.round(value / base) * base;
      return [
        { label: "Nearest on grid", value: `${nearest}px`, format: "text", sub: `${nearest / base} × ${base}px` },
        { label: "Round down", value: `${Math.floor(value / base) * base}px`, format: "text" },
        { label: "Round up", value: `${Math.ceil(value / base) * base}px`, format: "text" },
        { label: "Scale", value: Array.from({ length: 10 }, (_, index) => `${(index + 1) * base}`).join(" · "), format: "text" },
      ];
    },
  },
  "golden-ratio": {
    id: "golden-ratio",
    inputs: [{ key: "value", label: "Size", default: "960", suffix: "px" }],
    explain: "φ ≈ 1.618: a : b = (a + b) : a",
    compute: (v) => {
      const size = asNumber(v.value);
      if (!allFinite(size)) return INVALID;
      const phi = (1 + Math.sqrt(5)) / 2;
      const round = (value: number) => +value.toFixed(2);
      return [
        { label: "Larger part (a)", value: round(size / phi), format: "number", sub: `${round(size / phi)} + ${round(size - size / phi)} = ${size}` },
        { label: "Smaller part (b)", value: round(size - size / phi), format: "number" },
        { label: "× φ", value: round(size * phi), format: "number" },
        { label: "Type scale (÷/× φ)", value: [size / phi / phi, size / phi, size, size * phi, size * phi * phi].map(round).join(" · "), format: "text" },
      ];
    },
  },
  bmi: {
    id: "bmi",
    inputs: [
      {
        key: "units",
        label: "Units",
        default: "metric",
        type: "select",
        options: [
          { value: "metric", label: "kg / cm" },
          { value: "imperial", label: "lb / in" },
        ],
      },
      { key: "weight", label: "Weight", default: "70" },
      { key: "height", label: "Height", default: "175" },
    ],
    explain: "BMI = weight (kg) ÷ height (m)². A screening measure only, it doesn't account for muscle, age or build.",
    compute: (v) => {
      const imperial = v.units === "imperial";
      const [weight, height] = [asNumber(v.weight), asNumber(v.height)];
      if (!allFinite(weight, height) || weight <= 0 || height <= 0) return INVALID;
      const kg = imperial ? 0.45359237 * weight : weight;
      const meters = imperial ? 0.0254 * height : height / 100;
      const bmi = kg / (meters * meters);
      const category = bmi < 18.5 ? "Underweight" : bmi < 25 ? "Healthy weight" : bmi < 30 ? "Overweight" : "Obesity";
      const mass = (value: number) => (imperial ? `${(value / 0.45359237).toFixed(1)} lb` : `${value.toFixed(1)} kg`);
      return [
        { label: "BMI", value: +bmi.toFixed(1), format: "number", sub: category },
        { label: "Healthy range for this height", value: `${mass(18.5 * meters * meters)}: ${mass(24.9 * meters * meters)}`, format: "text", sub: "BMI 18.5–24.9" },
      ];
    },
  },
  calories: {
    id: "calories",
    inputs: [
      {
        key: "sex",
        label: "Sex",
        default: "female",
        type: "select",
        options: [
          { value: "female", label: "Female" },
          { value: "male", label: "Male" },
        ],
      },
      { key: "age", label: "Age", default: "30", suffix: "years" },
      { key: "weight", label: "Weight", default: "65", suffix: "kg" },
      { key: "height", label: "Height", default: "168", suffix: "cm" },
      {
        key: "activity",
        label: "Activity",
        default: "1.375",
        type: "select",
        options: [
          { value: "1.2", label: "Sedentary (little exercise)" },
          { value: "1.375", label: "Light (1–3 days/week)" },
          { value: "1.55", label: "Moderate (3–5 days/week)" },
          { value: "1.725", label: "Active (6–7 days/week)" },
          { value: "1.9", label: "Very active (physical job + training)" },
        ],
      },
    ],
    explain: "Mifflin–St Jeor BMR × activity factor = daily energy needs (TDEE). Estimates vary ±10% between people.",
    compute: (v) => {
      const [age, weight, height, activity] = [asNumber(v.age), asNumber(v.weight), asNumber(v.height), Number(v.activity)];
      if (!allFinite(age, weight, height, activity) || age <= 0 || weight <= 0 || height <= 0) return INVALID;
      const bmr = 10 * weight + 6.25 * height - 5 * age + (v.sex === "male" ? 5 : -161);
      const tdee = bmr * activity;
      return [
        { label: "Maintenance (TDEE)", value: Math.round(tdee), format: "int", sub: "kcal per day" },
        { label: "Basal metabolic rate", value: Math.round(bmr), format: "int", sub: "kcal at complete rest" },
        { label: "Mild weight loss (≈0.25 kg/week)", value: Math.round(tdee - 275), format: "int", sub: "kcal per day" },
        { label: "Weight loss (≈0.5 kg/week)", value: Math.round(tdee - 550), format: "int", sub: "kcal per day" },
        { label: "Weight gain (≈0.25 kg/week)", value: Math.round(tdee + 275), format: "int", sub: "kcal per day" },
      ];
    },
  },
  age: {
    id: "age",
    inputs: [
      { key: "birth", label: "Date of birth", default: "1990-05-15", type: "text", hint: "YYYY-MM-DD" },
      { key: "on", label: "Age on (optional)", default: "", type: "text", hint: "YYYY-MM-DD: leave empty for today" },
    ],
    compute: (v) => {
      const parseDate = (text: string) => {
        const match = text.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
        const date = match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null;
        return date && date.getMonth() === Number(match![2]) - 1 ? date : null;
      };
      const birth = parseDate(String(v.birth));
      const today = new Date();
      const reference = String(v.on).trim() ? parseDate(String(v.on)) : new Date(today.getFullYear(), today.getMonth(), today.getDate());
      if (!birth || !reference) return "Enter dates as YYYY-MM-DD.";
      if (reference < birth) return "The date of birth is after the reference date.";
      let years = reference.getFullYear() - birth.getFullYear();
      let months = reference.getMonth() - birth.getMonth();
      let days = reference.getDate() - birth.getDate();
      if (days < 0) {
        months--;
        days += new Date(reference.getFullYear(), reference.getMonth(), 0).getDate();
      }
      if (months < 0) {
        years--;
        months += 12;
      }
      const totalDays = Math.round((reference.getTime() - birth.getTime()) / 864e5);
      let nextBirthday = new Date(reference.getFullYear(), birth.getMonth(), birth.getDate());
      if (nextBirthday < reference) nextBirthday = new Date(reference.getFullYear() + 1, birth.getMonth(), birth.getDate());
      const daysToBirthday = Math.round((nextBirthday.getTime() - reference.getTime()) / 864e5);
      return [
        { label: "Age", value: `${years} years, ${months} months, ${days} days`, format: "text" },
        { label: "Total", value: totalDays, format: "int", sub: `days · ${Math.floor(totalDays / 7).toLocaleString()} weeks · ${(12 * years + months).toLocaleString()} months` },
        {
          label: "Next birthday",
          value: daysToBirthday === 0 ? "Today" : `in ${daysToBirthday} days`,
          format: "text",
          sub: `${nextBirthday.toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" })} (turns ${years + (daysToBirthday !== 0 ? 1 : 0)})`,
        },
        { label: "Born on a", value: birth.toLocaleDateString(undefined, { weekday: "long" }), format: "text" },
      ];
    },
  },
  "fuel-cost": {
    id: "fuel-cost",
    inputs: [
      {
        key: "units",
        label: "Units",
        default: "metric",
        type: "select",
        options: [
          { value: "metric", label: "km · L/100 km" },
          { value: "us", label: "miles · MPG (US)" },
          { value: "uk", label: "miles · MPG (UK)" },
        ],
      },
      { key: "distance", label: "Trip distance", default: "350" },
      { key: "economy", label: "Fuel economy", default: "6.5" },
      num("price", "Fuel price per litre / gallon", "1.80"),
      { key: "people", label: "Split between", default: "1", suffix: "people" },
    ],
    compute: (v) => {
      const [distance, economy, price, people] = [asNumber(v.distance), asNumber(v.economy), asNumber(v.price), asNumber(v.people)];
      if (!allFinite(distance, economy, price) || economy <= 0) return INVALID;
      const fuel = v.units === "metric" ? (distance * economy) / 100 : distance / economy;
      const unit = v.units === "metric" ? "L" : v.units === "us" ? "US gal" : "UK gal";
      const cost = fuel * price;
      return [
        { label: "Trip cost", value: cost, format: "money" },
        { label: "Fuel needed", value: `${fuel.toFixed(2)} ${unit}`, format: "text" },
        { label: "Per person", value: cost / Math.max(1, people || 1), format: "money" },
        { label: "Return trip", value: 2 * cost, format: "money" },
      ];
    },
  },
  "electricity-cost": {
    id: "electricity-cost",
    inputs: [
      { key: "watts", label: "Power", default: "150", suffix: "W" },
      { key: "hours", label: "Use per day", default: "5", suffix: "hours" },
      num("price", "Price per kWh", "0.28"),
    ],
    explain: "kWh = watts × hours ÷ 1000",
    compute: (v) => {
      const [watts, hours, price] = [asNumber(v.watts), asNumber(v.hours), asNumber(v.price)];
      if (!allFinite(watts, hours, price)) return INVALID;
      const kwh = (watts * hours) / 1e3;
      return [
        { label: "Per day", value: kwh * price, format: "money", sub: `${kwh.toFixed(2)} kWh` },
        { label: "Per month (30 days)", value: kwh * price * 30, format: "money", sub: `${(30 * kwh).toFixed(1)} kWh` },
        { label: "Per year", value: kwh * price * 365, format: "money", sub: `${(365 * kwh).toFixed(0)} kWh` },
      ];
    },
  },
  "running-pace": {
    id: "running-pace",
    inputs: [
      { key: "distance", label: "Distance", default: "10", suffix: "km" },
      { key: "time", label: "Time", default: "55:30", type: "text", hint: "h:mm:ss or mm:ss" },
    ],
    compute: (v) => {
      const distance = asNumber(v.distance);
      const parts = String(v.time).trim().split(":").map(Number);
      if (!allFinite(distance) || distance <= 0 || !parts.length || parts.some((part) => !Number.isFinite(part)) || parts.length > 3)
        return "Enter a distance and a time like 55:30 or 1:45:00.";
      const seconds = parts.reduce((total, part) => 60 * total + part, 0);
      if (seconds <= 0) return "Enter a time.";
      const clock = (value: number) => {
        const h = Math.floor(value / 3600);
        const m = Math.floor((value % 3600) / 60);
        const s = Math.round(value % 60);
        return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
      };
      const pace = seconds / distance;
      return [
        { label: "Pace", value: `${clock(pace)} /km`, format: "text", sub: `${clock(1.609344 * pace)} /mile` },
        { label: "Speed", value: `${((distance / seconds) * 3600).toFixed(2)} km/h`, format: "text", sub: `${(((distance / seconds) * 3600) / 1.609344).toFixed(2)} mph` },
        { label: "Projected 5K · 10K", value: `${clock(5 * pace * (5 / distance) ** 0.06)} · ${clock(10 * pace * (10 / distance) ** 0.06)}`, format: "text", sub: "Riegel formula" },
        { label: "Half · full marathon", value: `${clock(21.0975 * pace * (21.0975 / distance) ** 0.06)} · ${clock(42.195 * pace * (42.195 / distance) ** 0.06)}`, format: "text" },
      ];
    },
  },
  "freelance-rate": {
    id: "freelance-rate",
    inputs: [
      num("income", "Desired yearly take-home", "60000"),
      num("expenses", "Yearly business costs", "6000"),
      rate("tax", "Tax rate", "25"),
      { key: "hours", label: "Billable hours per week", default: "25" },
      { key: "weeks", label: "Weeks off per year", default: "6" },
    ],
    explain: "Rate = (income ÷ (1 − tax) + costs) ÷ billable hours per year",
    compute: (v) => {
      const [income, expenses, tax, hours, weeks] = [asNumber(v.income), asNumber(v.expenses), asNumber(v.tax), asNumber(v.hours), asNumber(v.weeks)];
      if (!allFinite(income, expenses, tax, hours, weeks) || tax >= 100 || hours <= 0 || weeks >= 52) return INVALID;
      const needed = income / (1 - tax / 100) + expenses;
      const billable = hours * (52 - weeks);
      const hourly = needed / billable;
      return [
        { label: "Hourly rate", value: hourly, format: "money" },
        { label: "Day rate (8 h)", value: 8 * hourly, format: "money" },
        { label: "Revenue needed per year", value: needed, format: "money", sub: `${billable.toLocaleString()} billable hours` },
        { label: "Per month", value: needed / 12, format: "money" },
      ];
    },
  },
};
