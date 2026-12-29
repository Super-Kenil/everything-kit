import { DATE_RANGE, SINGLE_DATE } from "../resume/dates";

/** A run of text on a PDF page. The origin is the bottom left corner. */
export interface TextItem {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** The file placed a space character after this run. */
  spaceAfter?: boolean;
}

/** The parts of a pdf.js text item this module relies on. */
interface RawItem {
  str?: string;
  transform?: number[];
  width?: number;
  height?: number;
}

/**
 * Headings and names set with wide letter spacing arrive as "S K I L L S".
 * Runs of two or more spaces still mark the gaps between words.
 */
export function collapseTracking(text: string): string {
  const words = text.trim().split(/\s{2,}/);
  const spaced = words.every((word) => /^[\p{L}&](?: [\p{L}&])*$/u.test(word));
  const letters = words.join(" ").split(" ").length;
  return spaced && letters >= 3 ? words.map((word) => word.replaceAll(" ", "")).join(" ") : text;
}

export function toTextItems(raw: readonly object[]): TextItem[] {
  const items: TextItem[] = [];
  for (const { str, transform, width = 0, height = 0 } of raw as RawItem[]) {
    if (str === undefined || !transform) continue;
    if (!str.trim()) {
      const previous = items.at(-1);
      if (previous && width > 0) previous.spaceAfter = true;
      continue;
    }
    items.push({ text: collapseTracking(str), x: transform[4], y: transform[5], width, height: height || Math.abs(transform[3]) });
  }
  return items;
}

interface Row {
  y: number;
  items: TextItem[];
}

function toRows(items: TextItem[]): Row[] {
  const sorted = items.filter((i) => i.text.trim()).sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: Row[] = [];
  for (const item of sorted) {
    const row = rows.at(-1);
    if (row && Math.abs(row.y - item.y) <= Math.max(2, item.height * 0.45)) row.items.push(item);
    else rows.push({ y: item.y, items: [item] });
  }
  for (const row of rows) row.items.sort((a, b) => a.x - b.x);
  return rows;
}

function joinRow(items: TextItem[]): string {
  let line = "";
  let previous: TextItem | null = null;
  for (const item of items) {
    if (previous) {
      const gap = item.x - (previous.x + previous.width);
      const size = item.height || 10;
      if (gap > size * 1.6) line += "   ";
      else if ((previous.spaceAfter || gap > size * 0.18) && !line.endsWith(" ") && !item.text.startsWith(" ")) line += " ";
    }
    line += item.text;
    previous = item;
  }
  return line.trim();
}

/** Reads straight across the page, adding blank lines at larger vertical gaps. */
export function readAcross(items: TextItem[]): string {
  const rows = toRows(items);
  const lines: string[] = [];
  rows.forEach((row, index) => {
    const previous = rows[index - 1];
    const height = row.items[0].height || 10;
    if (previous && previous.y - row.y > height * 2.1) lines.push("");
    lines.push(joinRow(row.items));
  });
  return lines.join("\n");
}

const isDateOnly = (text: string) =>
  text.replace(DATE_RANGE, "").replace(SINGLE_DATE, "").replace(/[^\p{L}]/gu, "").length < 8 && SINGLE_DATE.test(text);

/**
 * Looks for a vertical gutter that text rarely crosses, with real content
 * starting at a consistent position to its right. Right-aligned dates are not
 * a second column. Returns the gutter position, or null for one column.
 */
export function findColumnGutter(items: TextItem[], pageWidth: number): number | null {
  const rows = toRows(items);
  if (rows.length < 12) return null;

  let best: { x: number; score: number } | null = null;
  for (let x = pageWidth * 0.22; x <= pageWidth * 0.75; x += 4) {
    let crossing = 0;
    let left = 0;
    const starts: number[] = [];
    for (const row of rows) {
      if (row.items.some((i) => i.x < x - 1 && i.x + i.width > x + 1)) {
        crossing++;
        continue;
      }
      if (row.items.some((i) => i.x + i.width <= x + 1)) left++;
      const right = row.items.filter((i) => i.x >= x - 1);
      if (right.length && !isDateOnly(joinRow(right))) starts.push(right[0].x);
    }
    if (crossing > rows.length * 0.15 || left < 8 || starts.length < Math.max(8, rows.length * 0.25)) continue;
    // A column has one left edge, plus indented bullets a little to its right.
    const aligned = Math.max(...starts.map((s) => starts.filter((t) => t >= s - 4 && t <= s + 28).length));
    if (aligned < starts.length * 0.6) continue;
    const score = aligned - crossing;
    if (!best || score > best.score) best = { x, score };
  }
  return best?.x ?? null;
}

/** Reads each column in turn, keeping full-width rows at the top as a header. */
export function readColumns(items: TextItem[], gutter: number): string {
  const top = Math.max(...items.map((i) => i.y));
  const headerZone = top - (top - Math.min(...items.map((i) => i.y))) * 0.3;
  // A wide line further down, such as a footer, does not turn the page into a header.
  const spanning = items.filter((i) => i.y >= headerZone && i.x < gutter - 1 && i.x + i.width > gutter + 1);
  const headerFloor = spanning.length ? Math.min(...spanning.map((i) => i.y)) : Infinity;
  const header = items.filter((i) => i.y >= headerFloor - 1);
  const body = items.filter((i) => !header.includes(i));
  return [header, body.filter((i) => i.x < gutter - 1), body.filter((i) => i.x >= gutter - 1)]
    .filter((part) => part.length)
    .map(readAcross)
    .join("\n\n");
}
