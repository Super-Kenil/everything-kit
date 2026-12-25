class PageRangeError extends Error {}

export function formatRanges(indices: number[]): string {
  const sorted = [...new Set(indices)].sort((a, b) => a - b);
  const parts: string[] = [];
  for (let i = 0; i < sorted.length; ) {
    let end = i;
    while (end + 1 < sorted.length && sorted[end + 1] === sorted[end] + 1) end++;
    parts.push(i === end ? `${sorted[i] + 1}` : `${sorted[i] + 1}-${sorted[end] + 1}`);
    i = end + 1;
  }
  return parts.join(", ");
}

export function parseRanges(input: string, maxPages: number): number[][] {
  const tokens = input
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!tokens.length) throw new PageRangeError("Enter at least one page or range, e.g. 1-3, 5");

  return tokens.map((token) => {
    if (/^(odd|even)$/i.test(token)) {
      const start = token.toLowerCase() === "odd" ? 0 : 1;
      const out: number[] = [];
      for (let i = start; i < maxPages; i += 2) out.push(i);
      if (!out.length) throw new PageRangeError("This document has no even pages.");
      return out;
    }

    let from: number;
    let to: number;
    const rangeMatch = token.match(/^(\d*)\s*(?:-|–|to)\s*(\d*)$/i);
    if (rangeMatch) {
      from = rangeMatch[1] ? parseInt(rangeMatch[1], 10) : 1;
      to = rangeMatch[2] ? parseInt(rangeMatch[2], 10) : maxPages;
    } else if (/^\d+$/.test(token)) {
      from = to = parseInt(token, 10);
    } else {
      throw new PageRangeError(`“${token}” isn't a page number or range.`);
    }

    if (from < 1 || to < 1) throw new PageRangeError("Page numbers start at 1.");
    if (from > maxPages || to > maxPages) {
      throw new PageRangeError(`This document has ${maxPages} page${maxPages === 1 ? "" : "s"}; “${token}” is out of range.`);
    }

    const out: number[] = [];
    if (from <= to) {
      for (let p = from; p <= to; p++) out.push(p - 1);
    } else {
      for (let p = from; p >= to; p--) out.push(p - 1);
    }
    return out;
  });
}
