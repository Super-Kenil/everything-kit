/* Pure math and date helpers shared by the utilities tools. */

export const decimals = (value: number) => {
  const text = String(value);
  const dot = text.indexOf(".");
  return dot < 0 ? 0 : Math.min(6, text.length - dot - 1);
};

export const pct = {
  of: (percent: number, value: number) => (percent / 100) * value,
  whatPercent: (part: number, whole: number) => (whole === 0 ? NaN : (part / whole) * 100),
  change: (from: number, to: number) => (from === 0 ? NaN : ((to - from) / Math.abs(from)) * 100),
  increase: (value: number, percent: number) => value * (1 + percent / 100),
  decrease: (value: number, percent: number) => value * (1 - percent / 100),
  difference: (a: number, b: number) => (a + b === 0 ? NaN : (Math.abs(a - b) / ((a + b) / 2)) * 100),
  margin: (cost: number, price: number) => (price === 0 ? NaN : ((price - cost) / price) * 100),
  markup: (cost: number, price: number) => (cost === 0 ? NaN : ((price - cost) / cost) * 100),
};

export const simplifyRatio = (a: number, b: number): [number, number] => {
  const scale = 10 ** Math.max(decimals(a), decimals(b));
  const x = Math.round(a * scale);
  const y = Math.round(b * scale);
  let p = Math.abs(x);
  let q = Math.abs(y);
  while (q > 1e-9) [p, q] = [q, p % q];
  const gcd = p || 1;
  return [x / gcd, y / gcd];
};

export const addDays = (date: Date | string | number, days: number) => {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
};

export const cagr = (start: number, end: number, years: number) =>
  start <= 0 || end < 0 || years <= 0 ? NaN : (end / start) ** (1 / years) - 1;

export type CompoundRow = { year: number; balance: number; contributions: number; interest: number };

export function compoundInterest({
  principal,
  rate,
  years,
  periodsPerYear,
  monthly,
}: {
  principal: number;
  rate: number;
  years: number;
  periodsPerYear: number;
  monthly: number;
}) {
  const growth = (1 + rate / 100 / periodsPerYear) ** (periodsPerYear / 12);
  let balance = principal;
  let contributed = principal;
  const rows: CompoundRow[] = [];
  const months = Math.round(12 * years);
  for (let month = 1; month <= months; month++) {
    balance = balance * growth + monthly;
    contributed += monthly;
    if (month % 12 === 0 || month === months) {
      rows.push({ year: Math.ceil(month / 12), balance, contributions: contributed, interest: balance - contributed });
    }
  }
  return { final: balance, contributed, interest: balance - contributed, rows };
}

export function dateDiff(a: Date, b: Date) {
  const [start, end] = a <= b ? [a, b] : [b, a];
  const from = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const to = new Date(end.getFullYear(), end.getMonth(), end.getDate());
  let years = to.getFullYear() - from.getFullYear();
  let months = to.getMonth() - from.getMonth();
  let days = to.getDate() - from.getDate();
  if (days < 0) {
    months--;
    days += new Date(to.getFullYear(), to.getMonth(), 0).getDate();
  }
  if (months < 0) {
    years--;
    months += 12;
  }
  const totalDays = Math.round((Date.UTC(to.getFullYear(), to.getMonth(), to.getDate()) - Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())) / 864e5);
  let business = 0;
  const fullWeeks = Math.floor(totalDays / 7);
  business = 5 * fullWeeks;
  for (let i = 0; i < totalDays % 7; i++) {
    const day = (from.getDay() + 7 * fullWeeks + i) % 7;
    if (day !== 0 && day !== 6) business++;
  }
  return { sign: a <= b ? 1 : -1, years, months, days, totalDays, weeks: totalDays / 7, business };
}

export const formatHms = (seconds: number) => {
  if (!Number.isFinite(seconds)) return "-";
  const abs = Math.round(Math.abs(seconds));
  const h = Math.floor(abs / 3600);
  const m = Math.floor((abs - 3600 * h) / 60);
  const s = abs - 3600 * h - 60 * m;
  return `${seconds < 0 ? "-" : ""}${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
};

export type LoanRow = { month: number; payment: number; principal: number; interest: number; balance: number };

export function loan(principal: number, annualRate: number, months: number, extra = 0) {
  const rate = annualRate / 100 / 12;
  const count = Math.max(1, Math.round(months));
  const payment = rate === 0 ? principal / count : (principal * rate * (1 + rate) ** count) / ((1 + rate) ** count - 1);
  const schedule: LoanRow[] = [];
  let balance = principal;
  let totalPaid = 0;
  for (let month = 1; month <= count && balance > 1e-8; month++) {
    const interest = balance * rate;
    let principalPart = payment - interest + extra;
    if (principalPart > balance) principalPart = balance;
    const total = principalPart + interest;
    balance -= principalPart;
    totalPaid += total;
    schedule.push({ month, payment: total, principal: principalPart, interest, balance: Math.max(0, balance) });
  }
  return { payment, totalPaid, totalInterest: totalPaid - principal, schedule };
}

export const parseDuration = (input: string) => {
  const text = input.trim().toLowerCase();
  if (!text) return NaN;
  if (/^-?\d+(:\d{1,2}){1,2}(\.\d+)?$/.test(text)) {
    const negative = text.startsWith("-");
    const parts = text.replace("-", "").split(":").map(Number);
    const [h, m, s] = parts.length === 3 ? parts : [0, parts[0], parts[1]];
    return (negative ? -1 : 1) * (3600 * h + 60 * m + s);
  }
  let total = 0;
  let matched = false;
  for (const match of text.matchAll(/(-?\d+(?:\.\d+)?)\s*(d|h|m|s)?/g)) {
    matched = true;
    const value = Number(match[1]);
    const unit = match[2] ?? "m";
    total += value * (unit === "d" ? 86400 : unit === "h" ? 3600 : unit === "m" ? 60 : 1);
  }
  return matched ? total : NaN;
};

export const ppi = (width: number, height: number, diagonal: number) => Math.hypot(width, height) / diagonal;

export const printSize = (pixels: number, dpi: number) => {
  const inches = pixels / dpi;
  return { inches, cm: inches * 2.54 };
};

export function stackedDiscount(price: number, discounts: number[]) {
  const final = discounts.reduce((value, discount) => value * (1 - discount / 100), price);
  return { final, saved: price - final, effective: price ? 1 - final / price : 0 };
}

export function tip(bill: number, percent: number, people: number, roundUp = false) {
  let total = bill + (bill * percent) / 100;
  let perPerson = total / Math.max(1, people);
  if (roundUp) {
    perPerson = Math.ceil(perPerson);
    total = perPerson * Math.max(1, people);
  }
  return { tip: total - bill, total, perPerson };
}
