export interface Segment {
  text: string;
  /** The keyword this stretch of text satisfies, if any. */
  term?: string;
}

/** Splits text into plain and matched stretches without overlaps. */
export function highlight(text: string, keywords: { term: string; patterns: RegExp[] }[]): Segment[] {
  const ranges: { start: number; end: number; term: string }[] = [];
  for (const { term, patterns } of keywords) {
    for (const pattern of patterns) {
      const global = new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`);
      for (const match of text.matchAll(global)) {
        if (match[0]) ranges.push({ start: match.index, end: match.index + match[0].length, term });
      }
    }
  }
  // Earliest first, and the longest wins when two start together.
  ranges.sort((a, b) => a.start - b.start || b.end - a.end);

  const segments: Segment[] = [];
  let cursor = 0;
  for (const range of ranges) {
    if (range.start < cursor) continue;
    if (range.start > cursor) segments.push({ text: text.slice(cursor, range.start) });
    segments.push({ text: text.slice(range.start, range.end), term: range.term });
    cursor = range.end;
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor) });
  return segments;
}
