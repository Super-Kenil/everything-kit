export interface CropBox {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export type PdfFontFamily = "helvetica" | "times" | "courier";

export type PdfEditorElement =
  | {
      id: string;
      kind: "text";
      x: number;
      y: number;
      w: number;
      h: number;
      rotation: number;
      opacity: number;
      text: string;
      font: PdfFontFamily;
      size: number;
      color: string;
      bold: boolean;
      italic: boolean;
      underline: boolean;
      strike: boolean;
      align: "left" | "center" | "right";
      lineHeight: number;
      letterSpacing: number;
      background?: string | null;
      cover?: { x: number; y: number; w: number; h: number };
      replaces?: string;
      origW?: number;
      tail?: Array<{
        text: string;
        gap?: number;
        font: PdfFontFamily;
        size: number;
        color: string;
        bold: boolean;
        italic: boolean;
        dy: number;
      }>;
    }
  | {
      id: string;
      kind: "image";
      x: number;
      y: number;
      w: number;
      h: number;
      rotation: number;
      opacity: number;
      asset: string;
      signature?: boolean;
    }
  | {
      id: string;
      kind: "rect" | "ellipse";
      x: number;
      y: number;
      w: number;
      h: number;
      rotation: number;
      opacity: number;
      fill?: string | null;
      stroke?: string | null;
      strokeWidth: number;
    }
  | {
      id: string;
      kind: "line" | "arrow";
      x: number;
      y: number;
      w: number;
      h: number;
      rotation: number;
      opacity: number;
      stroke: string;
      strokeWidth: number;
    }
  | {
      id: string;
      kind: "ink";
      x: number;
      y: number;
      w: number;
      h: number;
      rotation: number;
      opacity: number;
      color: string;
      width: number;
      highlighter?: boolean;
      points: [number, number][];
    }
  | {
      id: string;
      kind: "highlight" | "underline" | "strike";
      x: number;
      y: number;
      w: number;
      h: number;
      rotation: number;
      opacity: number;
      color: string;
    }
  | {
      id: string;
      kind: "note";
      x: number;
      y: number;
      w: number;
      h: number;
      rotation: number;
      opacity: number;
      color: string;
      text: string;
    }
  | {
      id: string;
      kind: "link";
      x: number;
      y: number;
      w: number;
      h: number;
      rotation: number;
      opacity: number;
      url: string;
    };

export interface PdfRedaction {
  id?: string;
  x: number;
  y: number;
  w: number;
  h: number;
  fill?: string;
}

export interface PdfEditorPage {
  id: string;
  source: { doc: string; index: number } | null;
  width: number;
  height: number;
  rotation: number;
  crop: CropBox;
  elements: PdfEditorElement[];
  redactions: PdfRedaction[];
}

export interface PdfEditorSettings {
  pageNumbers: { enabled: boolean; text: string; size: number; color: string; align: "left" | "center" | "right"; position: "top" | "bottom"; start: number };
  header: { enabled: boolean; text: string; size: number; color: string; align: "left" | "center" | "right" };
  footer: { enabled: boolean; text: string; size: number; color: string; align: "left" | "center" | "right" };
  watermark: { enabled: boolean; text: string; size: number; color: string; opacity: number; angle: number };
  background: string | null;
  border: { enabled: boolean; width: number; color: string; inset: number };
  margins: number;
  flattenForms: boolean;
  sanitizeMetadata: boolean;
}

export interface PdfEditorState {
  pages: PdfEditorPage[];
  settings: PdfEditorSettings;
  metadata: { title: string; author: string; subject: string; keywords: string };
  forms: Record<string, string | boolean | string[]>;
}

const DEFAULT_SETTINGS: PdfEditorSettings = {
  pageNumbers: { enabled: false, text: "{n} / {total}", size: 10, color: "#111111", align: "center", position: "bottom", start: 1 },
  header: { enabled: false, text: "", size: 10, color: "#111111", align: "center" },
  footer: { enabled: false, text: "", size: 10, color: "#111111", align: "center" },
  watermark: { enabled: false, text: "CONFIDENTIAL", size: 64, color: "#ff2d2d", opacity: 0.15, angle: 45 },
  background: null,
  border: { enabled: false, width: 2, color: "#111111", inset: 18 },
  margins: 0,
  flattenForms: false,
  sanitizeMetadata: false,
};

let seq = 0;

export function uid(prefix: string): string {
  seq += 1;
  return `${prefix}-${Date.now().toString(36)}-${seq.toString(36)}`;
}

export function pageFromSource(doc: { id: string; pages: Array<{ width: number; height: number; rotation: number }> }, index: number): PdfEditorPage {
  const page = doc.pages[index];
  return {
    id: uid("page"),
    source: { doc: doc.id, index },
    width: page.width,
    height: page.height,
    rotation: page.rotation,
    crop: { top: 0, right: 0, bottom: 0, left: 0 },
    elements: [],
    redactions: [],
  };
}

export function normalizeRect(rect: { x: number; y: number; w: number; h: number }) {
  return {
    x: Math.min(rect.x, rect.x + rect.w),
    y: Math.min(rect.y, rect.y + rect.h),
    w: Math.abs(rect.w),
    h: Math.abs(rect.h),
  };
}

export function blankPage(width = 595.28, height = 841.89): PdfEditorPage {
  return {
    id: uid("page"),
    source: null,
    width,
    height,
    rotation: 0,
    crop: { top: 0, right: 0, bottom: 0, left: 0 },
    elements: [],
    redactions: [],
  };
}

export function displayedSize(page: { width: number; height: number; rotation: number }) {
  return page.rotation % 180 === 0 ? { w: page.width, h: page.height } : { w: page.height, h: page.width };
}

export function elementBounds(el: PdfEditorElement) {
  if (el.kind === "ink") {
    const xs = el.points.map((p) => p[0]);
    const ys = el.points.map((p) => p[1]);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    return { x: minX, y: minY, w: Math.max(...xs) - minX, h: Math.max(...ys) - minY };
  }
  return normalizeRect(el);
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const expanded =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean.padEnd(6, "0").slice(0, 6);
  const val = Number.parseInt(expanded, 16);
  return Number.isNaN(val) ? [0, 0, 0] : [((val >> 16) & 255) / 255, ((val >> 8) & 255) / 255, (val & 255) / 255];
}

export function initialState(docs: Array<{ id: string; pages: Array<{ width: number; height: number; rotation: number }> }>): PdfEditorState {
  return {
    pages: docs.flatMap((doc) => doc.pages.map((_, idx) => pageFromSource(doc, idx))),
    settings: DEFAULT_SETTINGS,
    metadata: { title: "", author: "", subject: "", keywords: "" },
    forms: {},
  };
}

export function intersects(a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }): boolean {
  const r1 = normalizeRect(a);
  const r2 = normalizeRect(b);
  return r1.x < r2.x + r2.w && r2.x < r1.x + r1.w && r1.y < r2.y + r2.h && r2.y < r1.y + r1.h;
}

export const normRotation = (deg: number) => (((90 * Math.round(deg / 90)) % 360) + 360) % 360;

export function pageToView(pt: { x: number; y: number }, page: { width: number; height: number; rotation: number }) {
  const { width, height } = page;
  switch (page.rotation) {
    case 90:
      return { x: height - pt.y, y: pt.x };
    case 180:
      return { x: width - pt.x, y: height - pt.y };
    case 270:
      return { x: pt.y, y: width - pt.x };
    default:
      return { x: pt.x, y: pt.y };
  }
}

export function translateElement<T extends PdfEditorElement>(el: T, dx: number, dy: number): T {
  if (el.kind === "ink") {
    return { ...el, x: el.x + dx, y: el.y + dy, points: el.points.map(([x, y]) => [x + dx, y + dy] as [number, number]) };
  }
  return { ...el, x: el.x + dx, y: el.y + dy };
}

export function viewToPage(pt: { x: number; y: number }, page: { width: number; height: number; rotation: number }) {
  const { width, height } = page;
  switch (page.rotation) {
    case 90:
      return { x: pt.y, y: height - pt.x };
    case 180:
      return { x: width - pt.x, y: height - pt.y };
    case 270:
      return { x: width - pt.y, y: pt.x };
    default:
      return { x: pt.x, y: pt.y };
  }
}
