import type { PDFDocumentProxy } from "pdfjs-dist";
import type { PdfFontFamily } from "./editor-helpers";

export interface TextBox {
  str: string;
  x: number;
  y: number;
  w: number;
  h: number;
  size: number;
  font: PdfFontFamily;
  bold: boolean;
  italic: boolean;
}

export async function pageText(doc: PDFDocumentProxy, pageIndex: number): Promise<{ boxes: TextBox[]; rotatedItems: number }> {
  const page = await doc.getPage(pageIndex + 1);
  const [vx0, vy0, , vy1] = page.view;
  const pageHeight = vy1 - vy0;
  const content = await page.getTextContent();
  const boxes: TextBox[] = [];
  let rotatedItems = 0;

  for (const item of content.items) {
    if (!("str" in item) || !item.str.trim()) continue;
    const [a, b, c, d, tx, ty] = item.transform;
    if (Math.abs(b) > 0.001 || Math.abs(c) > 0.001 || a <= 0 || d <= 0) {
      rotatedItems++;
      continue;
    }
    const fontSize = Math.hypot(c, d) || d;
    let fontObjName = "";
    try {
      if (page.commonObjs.has(item.fontName)) {
        fontObjName = (page.commonObjs.get(item.fontName) as { name?: string } | undefined)?.name ?? "";
      }
    } catch {
      // ignore missing font descriptor
    }
    const style = content.styles[item.fontName];
    const yBaseline = pageHeight - (ty - vy0);
    const desc = `${fontObjName} ${style?.fontFamily ?? ""}`.toLowerCase();
    const font: PdfFontFamily = /courier|mono|consol|menlo/.test(desc)
      ? "courier"
      : /times|serif|georgia|garamond|roman|minion|cambria/.test(desc) && !/sans/.test(desc)
        ? "times"
        : "helvetica";

    boxes.push({
      str: item.str,
      x: tx - vx0,
      y: yBaseline - 0.9 * fontSize,
      w: item.width,
      h: 1.15 * fontSize,
      size: Math.round(10 * fontSize) / 10,
      font,
      bold: /bold|black|heavy|semibold|demi/.test(desc),
      italic: /italic|oblique/.test(desc),
    });
  }

  return { boxes, rotatedItems };
}

const defaultMeasure = (s: string) => s.length;

export function findInBoxes(
  boxes: TextBox[],
  query: string,
  measure: (substr: string, box: TextBox) => number = defaultMeasure
) {
  const needle = query.toLowerCase();
  if (!needle) return [];
  const hits: Array<{ x: number; y: number; w: number; h: number }> = [];
  for (const box of boxes) {
    const hay = box.str.toLowerCase();
    const fullW = measure(box.str, box) || 1;
    for (let idx = hay.indexOf(needle); idx >= 0; idx = hay.indexOf(needle, idx + needle.length)) {
      const startFrac = measure(box.str.slice(0, idx), box) / fullW;
      const endFrac = measure(box.str.slice(0, idx + needle.length), box) / fullW;
      const pad = Math.max(1, 0.12 * box.size);
      hits.push({
        x: box.x + startFrac * box.w - pad,
        y: box.y - pad / 2,
        w: (endFrac - startFrac) * box.w + 2 * pad,
        h: box.h + pad,
      });
    }
  }
  return hits;
}

export function lineTail(boxes: TextBox[], head: TextBox): Array<{ box: TextBox; gap: number }> {
  const baseline = (b: TextBox) => b.y + 0.9 * b.size;
  const candidates = boxes
    .filter((b) => b !== head && Math.abs(baseline(b) - baseline(head)) <= 0.25 * Math.max(head.size, b.size) && b.x >= head.x + head.w - 0.5)
    .sort((a, b) => a.x - b.x);

  const tail: Array<{ box: TextBox; gap: number }> = [];
  let cursor = head.x + head.w;
  for (const box of candidates) {
    const gap = box.x - cursor;
    if (gap > 1.2 * Math.max(head.size, box.size)) break;
    tail.push({ box, gap: Math.max(0, gap) });
    cursor = box.x + box.w;
  }
  return tail;
}

export function tailOffsets(startX: number, tail: Array<{ gap: number }>, widthOf: (idx: number) => number): number[] {
  const out: number[] = [];
  let x = startX;
  tail.forEach((entry, idx) => {
    const pos = x + entry.gap;
    out.push(pos);
    x = pos + widthOf(idx);
  });
  return out;
}
