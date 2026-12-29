const MONTH = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?";
const POINT = `(?:${MONTH}\\s*['’]?\\d{2,4}|\\d{1,2}[/.]\\d{4}|(?:19|20)\\d{2})`;
const OPEN_END = "(?:present|current|currently|now|ongoing|till date|to date|today)";
const SEPARATOR = "\\s*(?:-|–|—|to|until)\\s*";

/** Matches "Mar 2021 - Present", "2018–2022", "06/2020 to 08/2021". */
export const DATE_RANGE = new RegExp(
  `(${POINT})${SEPARATOR}(${POINT}|${OPEN_END})(?![a-z0-9])`,
  "i",
);

/** A lone date, used for graduation years and certification dates. */
export const SINGLE_DATE = new RegExp(`(?<![a-z0-9])(${POINT})(?![a-z0-9])`, "i");

const MONTH_INDEX = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Converts a written date into months since year 0, or null if unreadable. */
export function toMonthNumber(value: string, now: Date = new Date()): number | null {
  const text = value.trim().toLowerCase();
  if (!text) return null;
  if (new RegExp(`^${OPEN_END}$`).test(text)) return now.getFullYear() * 12 + now.getMonth();

  const numeric = text.match(/^(\d{1,2})[/.](\d{4})$/);
  if (numeric) {
    const month = Number(numeric[1]);
    return month >= 1 && month <= 12 ? Number(numeric[2]) * 12 + month - 1 : null;
  }

  const year = text.match(/(?:19|20)\d{2}|['’]\d{2}|\b\d{2}$/);
  if (!year) return null;
  const digits = year[0].replace(/\D/g, "");
  const fullYear = digits.length === 2 ? 2000 + Number(digits) : Number(digits);
  const month = MONTH_INDEX.findIndex((m) => text.startsWith(m));
  return fullYear * 12 + (month === -1 ? 0 : month);
}

/**
 * Total years covered by a set of ranges. Overlapping jobs are merged so two
 * parallel roles do not count twice.
 */
export function yearsCovered(
  ranges: { start: string; end: string }[],
  now: Date = new Date(),
): number {
  const spans = ranges
    .map(({ start, end }) => [toMonthNumber(start, now), toMonthNumber(end, now)] as const)
    .filter((s): s is readonly [number, number] => s[0] !== null && s[1] !== null && s[1] >= s[0])
    .sort((a, b) => a[0] - b[0]);

  let months = 0;
  let coveredUntil = -Infinity;
  for (const [start, end] of spans) {
    const from = Math.max(start, coveredUntil);
    if (end > from) months += end - from;
    coveredUntil = Math.max(coveredUntil, end);
  }
  return Math.round((months / 12) * 10) / 10;
}
