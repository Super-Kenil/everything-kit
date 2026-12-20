import { createTwoFilesPatch, diffArrays, diffChars, diffWordsWithSpace } from "diff";

export type DiffSegment = { text: string; changed: boolean };
export type DiffCell = { n: number; text: string; type: "same" | "add" | "del"; segments?: DiffSegment[] };
export type DiffRow =
  | { kind: "line"; left: DiffCell | null; right: DiffCell | null }
  | { kind: "fold"; count: number; id: number; rows: Extract<DiffRow, { kind: "line" }>[] };

export type DiffResult = {
  rows: DiffRow[];
  additions: number;
  deletions: number;
  unchanged: number;
  identical: boolean;
};

export type DiffResponse =
  | { ok: true; result: DiffResult; patch: string }
  | { ok: false; side: "original" | "modified" };

function splitLines(text: string): string[] {
  const lines = text.split("\n");
  if (lines[lines.length - 1] === "") lines.pop();
  return lines;
}

function canonicalJson(src: string): string {
  const sort = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(sort)
      : v && typeof v === "object"
        ? Object.fromEntries(
            Object.keys(v as Record<string, unknown>)
              .sort()
              .map((k) => [k, sort((v as Record<string, unknown>)[k])]),
          )
        : v;
  return JSON.stringify(sort(JSON.parse(src)), null, 2) + "\n";
}

function inlineSegments(a: string, b: string): [DiffSegment[], DiffSegment[]] {
  const parts = a.length + b.length > 4000 ? diffChars(a, b) : diffWordsWithSpace(a, b);
  const left: DiffSegment[] = [];
  const right: DiffSegment[] = [];
  for (const p of parts) {
    if (p.added) right.push({ text: p.value, changed: true });
    else if (p.removed) left.push({ text: p.value, changed: true });
    else {
      left.push({ text: p.value, changed: false });
      right.push({ text: p.value, changed: false });
    }
  }
  return [left, right];
}

function foldRows(rows: Extract<DiffRow, { kind: "line" }>[], threshold: number, context: number): DiffRow[] {
  const out: DiffRow[] = [];
  let sameBuf: Extract<DiffRow, { kind: "line" }>[] = [];
  let foldId = 0;

  const flush = (atStart: boolean, atEnd: boolean) => {
    if (sameBuf.length > threshold) {
      const head = atStart ? 0 : context;
      const tail = atEnd ? 0 : context;
      out.push(...sameBuf.slice(0, head));
      const hidden = sameBuf.slice(head, sameBuf.length - tail);
      if (hidden.length) out.push({ kind: "fold", count: hidden.length, id: foldId++, rows: hidden });
      out.push(...sameBuf.slice(sameBuf.length - tail));
    } else {
      out.push(...sameBuf);
    }
    sameBuf = [];
  };

  for (const row of rows) {
    if (row.left?.type === "same") {
      sameBuf.push(row);
    } else {
      flush(out.length === 0, false);
      out.push(row);
    }
  }
  flush(out.length === 0, true);
  return out;
}

export function computeDiff(
  a: string,
  b: string,
  jsonMode: boolean,
  opts: { ignoreWhitespace?: boolean; ignoreCase?: boolean; foldThreshold?: number; context?: number } = {},
): DiffResponse {
  let leftText = a;
  let rightText = b;
  if (jsonMode) {
    try {
      leftText = canonicalJson(a);
    } catch {
      return { ok: false, side: "original" };
    }
    try {
      rightText = canonicalJson(b);
    } catch {
      return { ok: false, side: "modified" };
    }
  }

  const linesA = splitLines(leftText.replace(/\r\n/g, "\n"));
  const linesB = splitLines(rightText.replace(/\r\n/g, "\n"));
  const norm = (line: string) => {
    let s = opts.ignoreWhitespace ? line.trim().replace(/\s+/g, " ") : line;
    if (opts.ignoreCase) s = s.toLowerCase();
    return s;
  };

  const changes = diffArrays(linesA, linesB, {
    comparator: opts.ignoreWhitespace || opts.ignoreCase ? (x, y) => norm(x) === norm(y) : undefined,
  });

  const rows: Extract<DiffRow, { kind: "line" }>[] = [];
  let ln = 1;
  let rn = 1;
  let additions = 0;
  let deletions = 0;
  let unchanged = 0;

  for (let i = 0; i < changes.length; i++) {
    const ch = changes[i];
    if (!ch.added && !ch.removed) {
      for (let k = 0; k < ch.value.length; k++) {
        rows.push({
          kind: "line",
          left: { n: ln, text: linesA[ln - 1], type: "same" },
          right: { n: rn, text: linesB[rn - 1], type: "same" },
        });
        ln++;
        rn++;
        unchanged++;
      }
      continue;
    }
    if (ch.removed) {
      const delLines = ch.value;
      const next = changes[i + 1];
      const addLines = next?.added ? next.value : [];
      if (next?.added) i++;
      const maxLen = Math.max(delLines.length, addLines.length);
      for (let j = 0; j < maxLen; j++) {
        const l = delLines[j];
        const r = addLines[j];
        let segL: DiffSegment[] | undefined;
        let segR: DiffSegment[] | undefined;
        if (l !== undefined && r !== undefined) {
          [segL, segR] = inlineSegments(l, r);
        }
        rows.push({
          kind: "line",
          left: l !== undefined ? { n: ln++, text: l, type: "del", segments: segL } : null,
          right: r !== undefined ? { n: rn++, text: r, type: "add", segments: segR } : null,
        });
      }
      deletions += delLines.length;
      additions += addLines.length;
      continue;
    }
    for (const r of ch.value) {
      rows.push({ kind: "line", left: null, right: { n: rn++, text: r, type: "add" } });
      additions++;
    }
  }

  const threshold = opts.foldThreshold ?? 10;
  const context = opts.context ?? 3;
  const patch = createTwoFilesPatch("original", "modified", leftText, rightText, "", "", {
    context,
    ignoreWhitespace: opts.ignoreWhitespace,
  });

  return {
    ok: true,
    result: {
      rows: threshold > 0 ? foldRows(rows, threshold, context) : rows,
      additions,
      deletions,
      unchanged,
      identical: additions === 0 && deletions === 0,
    },
    patch,
  };
}
