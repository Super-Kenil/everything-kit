import type { PDFDocumentProxy } from "pdfjs-dist";
import {
  type CropBox,
  type PdfEditorElement,
  type PdfEditorPage,
  type PdfEditorSettings,
  type PdfEditorState,
  type PdfFontFamily,
  type PdfRedaction,
  normRotation,
  uid,
  viewToPage,
} from "@/lib/pdf/editor-helpers";
import type { TextBox } from "@/lib/pdf/compare";
import { pdfOps } from "@/lib/pdf/ops";
import { PdfOpenError, openPdf } from "@/lib/pdf/render";
import { getStore } from "@/lib/storage/idb";

export type EditorToolId =
  | "select"
  | "edittext"
  | "text"
  | "pen"
  | "highlighter"
  | "eraser"
  | "highlight"
  | "underline"
  | "strike"
  | "rect"
  | "ellipse"
  | "line"
  | "arrow"
  | "note"
  | "link"
  | "redact";

export interface EditorStyleState {
  color: string;
  fill: string | null;
  strokeWidth: number;
  opacity: number;
  font: PdfFontFamily;
  fontSize: number;
  highlight: string;
}

export const DEFAULT_STYLE: EditorStyleState = {
  color: "#1f3fbf",
  fill: null,
  strokeWidth: 2,
  opacity: 1,
  font: "helvetica",
  fontSize: 14,
  highlight: "#ffe14d",
};

export const FONT_CSS: Record<PdfFontFamily, string> = {
  helvetica: 'Helvetica, Arial, "Liberation Sans", "Nimbus Sans", sans-serif',
  times: '"Times New Roman", Times, "Liberation Serif", "Nimbus Roman", serif',
  courier: '"Courier New", Courier, "Liberation Mono", "Nimbus Mono PS", monospace',
};

export const ELEMENT_LABELS: Record<PdfEditorElement["kind"], string> = {
  text: "Text",
  image: "Image",
  rect: "Rectangle",
  ellipse: "Ellipse",
  line: "Line",
  arrow: "Arrow",
  ink: "Drawing",
  highlight: "Highlight",
  underline: "Underline",
  strike: "Strikethrough",
  note: "Comment",
  link: "Link",
};

export interface PdfSourcePageMeta {
  width: number;
  height: number;
  rotation: number;
}

export interface PdfSourceMeta {
  id: string;
  name: string;
  bytes: Uint8Array;
  pages: PdfSourcePageMeta[];
}

export interface PdfOriginalMeta {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  producer: string;
  creator: string;
}

export interface PdfDocumentEntry {
  source: PdfSourceMeta;
  pdf: PDFDocumentProxy;
  info: {
    version: string;
    bytes: number;
    encrypted: boolean;
    hasForms: boolean;
    xfa: boolean;
    scripts: boolean;
    attachments: number;
  };
  notes?: string[];
  original: PdfOriginalMeta;
}

export interface ImageAssetEntry {
  id: string;
  bytes: Uint8Array;
  type: "png" | "jpg";
  width: number;
  height: number;
}

export interface FormWidget {
  x: number;
  y: number;
  w: number;
  h: number;
  name: string;
  readOnly: boolean;
  type: "text" | "checkbox" | "radio" | "choice";
  multiline?: boolean;
  exportValue?: string;
  options?: string[];
  multiSelect?: boolean;
  initial: string | boolean | string[];
}

export type EditorCommand =
  | { type: "addElement"; page: string; element: PdfEditorElement }
  | { type: "updateElement"; page: string; id: string; patch: Partial<PdfEditorElement> }
  | { type: "replaceElement"; page: string; element: PdfEditorElement }
  | { type: "deleteElements"; page: string; ids: string[] }
  | { type: "moveElementToPage"; from: string; to: string; id: string }
  | { type: "zOrder"; page: string; id: string; to: "front" | "back" }
  | { type: "addRedaction"; page: string; rect: PdfRedaction }
  | { type: "removeRedaction"; page: string; index: number }
  | { type: "insertPages"; at: number; pages: PdfEditorPage[] }
  | { type: "deletePages"; ids: string[] }
  | { type: "duplicatePage"; id: string; copy: PdfEditorPage }
  | { type: "rotatePages"; ids: string[]; by: number }
  | { type: "reorderPages"; order: string[] }
  | { type: "movePage"; id: string; to: number }
  | { type: "cropPage"; ids: string[]; crop: CropBox }
  | { type: "setSettings"; patch: Partial<PdfEditorSettings> }
  | { type: "setMetadata"; patch: Partial<PdfEditorState["metadata"]> }
  | { type: "setFormValue"; name: string; value: string | boolean | string[] }
  | { type: "batch"; commands: EditorCommand[] };

export type DispatchCommand = (cmd: EditorCommand, coalesceKey?: string) => void;

export interface EditorHistory {
  past: PdfEditorState[];
  present: PdfEditorState;
  future: PdfEditorState[];
  revision: number;
}

export function createHistory(state: PdfEditorState): EditorHistory {
  return { past: [], present: state, future: [], revision: 0 };
}

const mapPage = (state: PdfEditorState, pageId: string, fn: (p: PdfEditorPage) => PdfEditorPage): PdfEditorState => ({
  ...state,
  pages: state.pages.map((p) => (p.id === pageId ? fn(p) : p)),
});

export function applyCommand(state: PdfEditorState, cmd: EditorCommand): PdfEditorState {
  switch (cmd.type) {
    case "addElement":
      return mapPage(state, cmd.page, (p) => ({ ...p, elements: [...p.elements, cmd.element] }));
    case "updateElement":
      return mapPage(state, cmd.page, (p) => ({
        ...p,
        elements: p.elements.map((el) => (el.id === cmd.id ? ({ ...el, ...cmd.patch } as PdfEditorElement) : el)),
      }));
    case "replaceElement":
      return mapPage(state, cmd.page, (p) => ({
        ...p,
        elements: p.elements.map((el) => (el.id === cmd.element.id ? cmd.element : el)),
      }));
    case "deleteElements":
      return mapPage(state, cmd.page, (p) => ({
        ...p,
        elements: p.elements.filter((el) => !cmd.ids.includes(el.id)),
      }));
    case "moveElementToPage": {
      const target = state.pages.find((p) => p.id === cmd.from)?.elements.find((el) => el.id === cmd.id);
      if (!target) return state;
      return mapPage(
        mapPage(state, cmd.from, (p) => ({ ...p, elements: p.elements.filter((el) => el.id !== cmd.id) })),
        cmd.to,
        (p) => ({ ...p, elements: [...p.elements, target] }),
      );
    }
    case "zOrder":
      return mapPage(state, cmd.page, (p) => {
        const el = p.elements.find((item) => item.id === cmd.id);
        if (!el) return p;
        const rest = p.elements.filter((item) => item.id !== cmd.id);
        return { ...p, elements: cmd.to === "front" ? [...rest, el] : [el, ...rest] };
      });
    case "addRedaction":
      return mapPage(state, cmd.page, (p) => ({ ...p, redactions: [...p.redactions, cmd.rect] }));
    case "removeRedaction":
      return mapPage(state, cmd.page, (p) => ({
        ...p,
        redactions: p.redactions.filter((_, i) => i !== cmd.index),
      }));
    case "insertPages": {
      const pages = [...state.pages];
      pages.splice(Math.max(0, Math.min(cmd.at, pages.length)), 0, ...cmd.pages);
      return { ...state, pages };
    }
    case "deletePages": {
      const pages = state.pages.filter((p) => !cmd.ids.includes(p.id));
      return pages.length ? { ...state, pages } : state;
    }
    case "duplicatePage": {
      const idx = state.pages.findIndex((p) => p.id === cmd.id);
      if (idx < 0) return state;
      const pages = [...state.pages];
      pages.splice(idx + 1, 0, cmd.copy);
      return { ...state, pages };
    }
    case "rotatePages":
      return {
        ...state,
        pages: state.pages.map((p) =>
          cmd.ids.includes(p.id) ? { ...p, rotation: normRotation(p.rotation + cmd.by) } : p,
        ),
      };
    case "reorderPages": {
      const byId = new Map(state.pages.map((p) => [p.id, p]));
      const pages = cmd.order.map((id) => byId.get(id)).filter((p): p is PdfEditorPage => !!p);
      return pages.length === state.pages.length ? { ...state, pages } : state;
    }
    case "movePage": {
      const idx = state.pages.findIndex((p) => p.id === cmd.id);
      if (idx < 0) return state;
      const pages = [...state.pages];
      const [page] = pages.splice(idx, 1);
      pages.splice(Math.max(0, Math.min(cmd.to, pages.length)), 0, page);
      return { ...state, pages };
    }
    case "cropPage":
      return {
        ...state,
        pages: state.pages.map((p) => (cmd.ids.includes(p.id) ? { ...p, crop: cmd.crop } : p)),
      };
    case "setSettings":
      return { ...state, settings: { ...state.settings, ...cmd.patch } };
    case "setMetadata":
      return { ...state, metadata: { ...state.metadata, ...cmd.patch } };
    case "setFormValue":
      return { ...state, forms: { ...state.forms, [cmd.name]: cmd.value } };
    case "batch":
      return cmd.commands.reduce(applyCommand, state);
  }
}

export interface PageApi {
  dispatch: DispatchCommand;
  select: (pageId: string, ids: string[], additive?: boolean) => void;
  setEditing: (id: string | null) => void;
  setTool: (tool: EditorToolId) => void;
  pageText: (page: PdfEditorPage) => Promise<{ boxes: TextBox[]; rotatedItems: number } | null>;
  onVisible: (pageId: string, ratio: number) => void;
  activate: (pageId: string) => void;
  getStyle: () => EditorStyleState;
  assetUrl: (assetId: string) => string | undefined;
}

export class PdfPasswordError extends Error {}

export function placeCenterInPage(
  page: PdfEditorPage,
  viewCenter: { x: number; y: number },
  w: number,
  h: number,
) {
  const pt = viewToPage({ x: viewCenter.x + w / 2, y: viewCenter.y + h / 2 }, page);
  return { x: pt.x - w / 2, y: pt.y - h / 2 };
}

export function createTextElement(
  pos: { x: number; y: number },
  style: EditorStyleState,
  rotation: number,
  extra: Partial<Extract<PdfEditorElement, { kind: "text" }>> = {},
): Extract<PdfEditorElement, { kind: "text" }> {
  return {
    id: uid("el"),
    kind: "text",
    x: pos.x,
    y: pos.y,
    w: 220,
    h: 1.3 * style.fontSize,
    rotation,
    opacity: 1,
    text: "",
    font: style.font,
    size: style.fontSize,
    bold: false,
    italic: false,
    underline: false,
    strike: false,
    color: style.color,
    align: "left",
    lineHeight: 1.3,
    letterSpacing: 0,
    background: null,
    ...extra,
  };
}

let measureCtx: CanvasRenderingContext2D | null = null;
export function measureTextWidth(
  text: string,
  font: PdfFontFamily,
  bold: boolean,
  italic: boolean,
  size: number,
): number {
  measureCtx ??= document.createElement("canvas").getContext("2d");
  if (!measureCtx) return text.length * size * 0.55;
  measureCtx.font = `${italic ? "italic " : ""}${bold ? "bold " : ""}${size}px ${FONT_CSS[font]}`;
  return measureCtx.measureText(text).width;
}

export async function readPdfOriginalMeta(pdf: PDFDocumentProxy): Promise<PdfOriginalMeta> {
  const meta = await pdf.getMetadata().catch(() => null);
  const info = (meta?.info ?? {}) as Record<string, unknown>;
  const str = (key: string) => (typeof info[key] === "string" ? (info[key] as string) : "");
  return {
    title: str("Title"),
    author: str("Author"),
    subject: str("Subject"),
    keywords: str("Keywords"),
    producer: str("Producer"),
    creator: str("Creator"),
  };
}

export async function openPdfSource(blob: Blob, name: string, password?: string) {
  if (blob.size > 0x12c00000) {
    throw new Error(
      `This PDF is ${Math.round(blob.size / 1048576)} MB. The editor handles files up to 300 MB in the browser.`,
    );
  }
  const head = new Uint8Array(await blob.slice(0, 1024).arrayBuffer());
  const headText = new TextDecoder("latin1").decode(head);
  const match = /%PDF-(\d\.\d)/.exec(headText);
  const version = match?.[1] ?? null;
  if (!version) throw new PdfOpenError("This file is not a PDF.", "invalid");

  const notes: string[] = [];
  let encrypted = false;
  let bytes: Uint8Array;
  const sec = await pdfOps
    .call<{ encrypted: boolean; needsPassword: boolean; unsupported?: string }>("security", { file: blob })
    .catch(() => null);
  if (sec?.encrypted) {
    encrypted = true;
    if (sec.unsupported) {
      throw new Error(`This PDF uses ${sec.unsupported}, which can't be opened here.`);
    }
    if (sec.needsPassword && password === undefined) {
      throw new PdfPasswordError("This PDF is protected with a password.");
    }
    try {
      bytes = (await pdfOps.call<{ bytes: Uint8Array }>("unlock", { file: blob, password: password ?? "" })).bytes;
    } catch {
      throw new PdfPasswordError("That password is not correct.");
    }
    notes.push(
      "The PDF was encrypted. It was decrypted on this device, and the edited copy is saved without a password (use Protect PDF to add one).",
    );
  } else {
    bytes = new Uint8Array(await blob.arrayBuffer());
  }

  const pdf = await openPdf(new Blob([bytes as BlobPart]));
  if (pdf.numPages > 2500) {
    await pdf.loadingTask.destroy();
    throw new Error(
      `This PDF has ${pdf.numPages} pages. The editor handles up to 2500 pages at a time; split it first.`,
    );
  }

  const pages: PdfSourcePageMeta[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const [x0, y0, x1, y1] = page.view;
    pages.push({ width: x1 - x0, height: y1 - y0, rotation: normRotation(page.rotate) });
  }

  const xfa = pdf.isPureXfa;
  const scripts = !!(await pdf.getJSActions().catch(() => null));
  const attachments = (await pdf.getAttachments().catch(() => null))?.size ?? 0;
  const hasForms = !!(await pdf.getFieldObjects().catch(() => null));

  if (xfa) notes.push("This is an XFA form. XFA forms can't be filled here; the static page content can still be edited.");
  if (scripts) notes.push("This PDF contains JavaScript. It is never run here.");
  if (attachments) {
    notes.push(
      `This PDF has ${attachments} attached file${attachments > 1 ? "s" : ""}. They are kept unless you sanitise the document on export.`,
    );
  }

  return {
    source: { id: uid("src"), name, bytes, pages },
    pdf,
    notes,
    info: { version, bytes: bytes.byteLength, encrypted, hasForms, xfa, scripts, attachments },
  };
}

export async function rasterizeRedactedPage(
  pdf: PDFDocumentProxy,
  pageModel: PdfEditorPage,
  sourcePageIndex: number,
  signal?: AbortSignal,
): Promise<{ bytes: Uint8Array; type: "jpg" }> {
  const page = await pdf.getPage(sourcePageIndex + 1);
  try {
    let scale = 200 / 72;
    const baseVp = page.getViewport({ scale: 1, rotation: 0 });
    if (baseVp.width * baseVp.height * scale * scale > 24e6) {
      scale = Math.sqrt(24e6 / (baseVp.width * baseVp.height));
    }
    const vp = page.getViewport({ scale, rotation: 0 });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(vp.width);
    canvas.height = Math.ceil(vp.height);
    const task = page.render({ canvas, viewport: vp, background: "#ffffff" });
    signal?.addEventListener("abort", () => task.cancel(), { once: true });
    await task.promise;
    const ctx = canvas.getContext("2d")!;
    const sx = canvas.width / pageModel.width;
    const sy = canvas.height / pageModel.height;
    for (const r of pageModel.redactions) {
      ctx.fillStyle = r.fill ?? "#000000";
      ctx.fillRect(
        Math.floor(r.x * sx) - 1,
        Math.floor(r.y * sy) - 1,
        Math.ceil(r.w * sx) + 2,
        Math.ceil(r.h * sy) + 2,
      );
    }
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
    canvas.width = canvas.height = 0;
    if (!blob) throw new Error("The redacted page could not be encoded.");
    return { bytes: new Uint8Array(await blob.arrayBuffer()), type: "jpg" };
  } finally {
    page.cleanup();
  }
}

export async function rasterizeImageAsset(blob: Blob): Promise<ImageAssetEntry> {
  const bitmap = await createImageBitmap(blob);
  try {
    const scale = Math.min(1, 4096 / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, width, height);
    const isJpeg = blob.type === "image/jpeg";
    const encoded = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, isJpeg ? "image/jpeg" : "image/png", 0.92),
    );
    canvas.width = canvas.height = 0;
    if (!encoded) throw new Error("This image could not be converted.");
    return {
      id: uid("img"),
      bytes: new Uint8Array(await encoded.arrayBuffer()),
      type: isJpeg ? "jpg" : "png",
      width,
      height,
    };
  } finally {
    bitmap.close();
  }
}

export interface SessionBlobRef {
  id: string;
  name?: string;
  kind: "pdf" | "png" | "jpg";
  pages?: PdfSourcePageMeta[];
  width?: number;
  height?: number;
}

export interface PdfSessionRecord {
  id: string;
  name: string;
  updatedAt: number;
  pageCount: number;
  bytes: number;
  state: PdfEditorState;
  blobs: SessionBlobRef[];
}

export type PdfSessionSummary = Pick<PdfSessionRecord, "id" | "name" | "updatedAt" | "pageCount" | "bytes">;

const SESSION_PREFIX = "session:";
const RECOVERY_PREF_KEY = "pdf-editor:recovery";

const isValidSession = (val: unknown): val is PdfSessionRecord =>
  !!val &&
  typeof (val as PdfSessionRecord).id === "string" &&
  Array.isArray((val as PdfSessionRecord).blobs);

export async function saveRecoverySession(rec: PdfSessionRecord) {
  await (await getStore()).put("pdfSessions", SESSION_PREFIX + rec.id, rec);
}

export async function saveRecoveryBlob(sessionId: string, blobId: string, bytes: Uint8Array) {
  await (await getStore()).put("pdfBlobs", `${sessionId}:${blobId}`, bytes);
}

export async function loadRecoverySession(sessionId: string) {
  const store = await getStore();
  const record = await store.get<PdfSessionRecord>("pdfSessions", SESSION_PREFIX + sessionId);
  if (!isValidSession(record)) return undefined;
  const blobs = new Map<string, Uint8Array>();
  for (const ref of record.blobs) {
    const data = await store.get<Uint8Array>("pdfBlobs", `${sessionId}:${ref.id}`);
    if (!data) return undefined;
    blobs.set(ref.id, data);
  }
  return { record, blobs };
}

export async function listRecoverySessions(): Promise<PdfSessionSummary[]> {
  try {
    return (await (await getStore()).getAll<PdfSessionRecord>("pdfSessions"))
      .filter(isValidSession)
      .map(({ id, name, updatedAt, pageCount, bytes }) => ({ id, name, updatedAt, pageCount, bytes }))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export async function deleteRecoverySession(sessionId: string) {
  const store = await getStore();
  const rec = await store.get<PdfSessionRecord>("pdfSessions", SESSION_PREFIX + sessionId);
  if (isValidSession(rec)) {
    for (const ref of rec.blobs) await store.delete("pdfBlobs", `${sessionId}:${ref.id}`);
  }
  await store.delete("pdfSessions", SESSION_PREFIX + sessionId);
}

export async function clearAllRecoverySessions() {
  const store = await getStore();
  await Promise.all([store.clear("pdfSessions"), store.clear("pdfBlobs")]);
}

export async function getRecoveryEnabled(): Promise<boolean> {
  try {
    return (await (await getStore()).get<boolean>("kv", RECOVERY_PREF_KEY)) ?? true;
  } catch {
    return true;
  }
}

export async function setRecoveryEnabledPref(enabled: boolean) {
  await (await getStore()).put("kv", RECOVERY_PREF_KEY, enabled);
}
