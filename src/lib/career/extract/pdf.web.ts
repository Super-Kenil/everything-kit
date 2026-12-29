import { getPdfjs, openPdf } from "@/lib/pdf";
import { plainSignals } from "../ats/types";
import { findColumnGutter, readAcross, readColumns, toTextItems } from "./pdf-layout";
import { ExtractError, type Extraction, type Progress } from "./types";

const MAX_PAGES = 10;

export async function extractPdf(data: ArrayBuffer, onProgress: Progress): Promise<Extraction> {
  const pdfjs = await getPdfjs();
  const document = await openPdf(data);
  try {
    const pageTotal = Math.min(document.numPages, MAX_PAGES);
    const ordered: string[] = [];
    const across: string[] = [];
    let multiColumn = false;
    let imageCount = 0;
    const links = new Set<string>();

    for (let number = 1; number <= pageTotal; number++) {
      onProgress(`Reading page ${number} of ${pageTotal}`);
      const page = await document.getPage(number);
      const content = await page.getTextContent();
      const items = toTextItems(content.items);
      for (const annotation of (await page.getAnnotations()) as { url?: string }[]) {
        if (annotation.url) links.add(annotation.url);
      }
      const straight = readAcross(items);
      const gutter = findColumnGutter(items, page.getViewport({ scale: 1 }).width);
      multiColumn ||= gutter !== null;
      across.push(straight);
      ordered.push(gutter === null ? straight : readColumns(items, gutter));

      const operators = await page.getOperatorList();
      imageCount += operators.fnArray.filter(
        (fn) => fn === pdfjs.OPS.paintImageXObject || fn === pdfjs.OPS.paintInlineImageXObject,
      ).length;
    }

    const text = ordered.join("\n\n").trim();
    if (text.replace(/\s/g, "").length < 20 * Math.max(1, pageTotal)) {
      throw new ExtractError(
        "This PDF looks like a scanned image and has no selectable text. Export it as a text-based PDF or DOCX and try again.",
      );
    }

    return {
      text,
      parserText: multiColumn ? across.join("\n\n").trim() : undefined,
      links: [...links],
      signals: {
        ...plainSignals("pdf"),
        pageCount: document.numPages,
        multiColumn,
        imageCount,
      },
    };
  } finally {
    await document.loadingTask.destroy();
  }
}
