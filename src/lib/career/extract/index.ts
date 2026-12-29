import { plainSignals, type FileKind } from "../ats/types";
import { markupToText } from "./office";
import { markdownToText, rtfToText } from "./plain";
import { ExtractError, type Extraction, type Progress, type ResumeFile } from "./types";

export { ExtractError } from "./types";
export type { ResumeFile } from "./types";

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const ACCEPTED = ".pdf,.docx,.odt,.rtf,.txt,.md,.html,.htm";

export type SniffedKind = FileKind | "doc" | "image" | null;

const EXTENSIONS: Record<string, SniffedKind> = {
  pdf: "pdf",
  docx: "docx",
  doc: "doc",
  odt: "odt",
  rtf: "rtf",
  txt: "txt",
  md: "md",
  html: "html",
  htm: "html",
  png: "image",
  jpg: "image",
  jpeg: "image",
  webp: "image",
  gif: "image",
};

/** File contents decide the type. The extension is only a fallback. */
export function sniffKind(name: string, bytes: Uint8Array): SniffedKind {
  const head = String.fromCharCode(...bytes.slice(0, 8));
  const extension = EXTENSIONS[name.split(".").pop()?.toLowerCase() ?? ""] ?? null;
  if (head.startsWith("%PDF")) return "pdf";
  if (head.startsWith("{\\rtf")) return "rtf";
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) return "doc";
  if (head.startsWith("PK")) return extension === "odt" ? "odt" : "docx";
  if (
    head.startsWith("\x89PNG") ||
    (bytes[0] === 0xff && bytes[1] === 0xd8) ||
    head.startsWith("GIF8") ||
    (head.startsWith("RIFF") && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP")
  ) {
    return "image";
  }
  if (extension === "doc" || extension === "image") return extension;
  return extension && ["txt", "md", "html", "rtf"].includes(extension) ? extension : null;
}

async function extractByKind(kind: FileKind, data: ArrayBuffer, onProgress: Progress): Promise<Extraction> {
  const decode = () => new TextDecoder().decode(data).replace(/^\uFEFF/, "");
  switch (kind) {
    case "pdf":
      return (await import("./pdf")).extractPdf(data, onProgress);
    case "docx":
      return (await import("./office")).extractDocx(data);
    case "odt":
      return (await import("./office")).extractOdt(data);
    case "rtf":
      return { text: rtfToText(decode()), signals: plainSignals("rtf") };
    case "md":
      return { text: markdownToText(decode()), signals: plainSignals("md") };
    case "html": {
      const markup = decode();
      return {
        text: markupToText(markup),
        signals: {
          ...plainSignals("html"),
          tableCount: (markup.match(/<table\b/gi) ?? []).length,
        },
      };
    }
    default:
      return { text: decode(), signals: plainSignals("txt") };
  }
}

export async function extractResume(file: File, onProgress: Progress = () => {}): Promise<ResumeFile> {
  if (!file.size) throw new ExtractError("That file is empty.");
  if (file.size > MAX_FILE_BYTES) throw new ExtractError("That file is over 10 MB. A resume is normally under 1 MB.");

  if (/\.doc$/i.test(file.name)) {
    throw new ExtractError("Old .doc files are not supported in the browser. Save the resume as .docx or a text-based PDF and try again.");
  }
  if (/\.(?:png|jpe?g|webp|gif|bmp|tiff?|heic)$/i.test(file.name)) {
    throw new ExtractError("Image files cannot be scanned here. Upload a text-based PDF, DOCX, ODT, RTF, TXT, Markdown or HTML resume.");
  }

  onProgress("Opening the file");
  const data = await file.arrayBuffer();
  const kind = sniffKind(file.name, new Uint8Array(data.slice(0, 12)));
  if (kind === "doc") {
    throw new ExtractError("Old .doc files are not supported in the browser. Save the resume as .docx or a text-based PDF and try again.");
  }
  if (kind === "image") {
    throw new ExtractError("Image files cannot be scanned here. Upload a text-based PDF, DOCX, ODT, RTF, TXT, Markdown or HTML resume.");
  }
  if (!kind) {
    throw new ExtractError("This file type is not supported. Upload a PDF, DOCX, ODT, RTF, TXT, Markdown or HTML resume.");
  }

  let extraction: Extraction;
  try {
    extraction = await extractByKind(kind, data, onProgress);
  } catch (error) {
    if (error instanceof ExtractError) throw error;
    if (error instanceof Error && error.name === "PasswordException") {
      throw new ExtractError("This PDF is password protected. Remove the password and upload it again.");
    }
    throw new ExtractError("The file could not be read. Try saving it again as PDF or DOCX.");
  }
  if (extraction.text.trim().length < 20) {
    throw new ExtractError("No readable text was found in this file.");
  }
  return { ...extraction, fileName: file.name };
}
