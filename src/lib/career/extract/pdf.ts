import { ExtractError, type Extraction, type Progress } from "./types";

/** PDF reading relies on the browser PDF engine; other targets cannot run it. */
export async function extractPdf(_data: ArrayBuffer, _onProgress: Progress): Promise<Extraction> {
  throw new ExtractError("PDF reading is only available in the browser.");
}
