import {
  BlendMode,
  LineCapStyle,
  PDFArray,
  PDFBool,
  PDFCheckBox,
  PDFContext,
  PDFDict,
  PDFDocument,
  PDFDropdown,
  PDFHexString,
  PDFName,
  PDFNull,
  PDFNumber,
  PDFObject,
  PDFObjectStreamParser,
  PDFOptionList,
  PDFParser,
  PDFRadioGroup,
  PDFRawStream,
  PDFRef,
  PDFStream,
  PDFStreamWriter,
  PDFString,
  PDFTextField,
  PDFWriter,
  PDFXRefStreamParser,
  StandardFonts,
  degrees,
  fill,
  popGraphicsState,
  pushGraphicsState,
  rectangle,
  rgb,
  setFillingColor,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from "@cantoo/pdf-lib";
import { unzlibSync } from "fflate";
import { tailOffsets, type TextBox } from "./compare";
import { PdfError, displaySpace, loadPdf } from "./doc";
import { elementBounds, hexToRgb, intersects, type PdfEditorElement, type PdfEditorState, type PdfFontFamily } from "./editor-helpers";
import { parseRanges } from "./ranges";

function parseHexColor(hex: string) {
  const m = hex.replace("#", "").match(/^([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  return m
    ? rgb(parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255)
    : rgb(0, 0, 0);
}

const rgbFromHex = (hex: string) => {
  const [r, g, b] = hexToRgb(hex);
  return rgb(r, g, b);
};

function makeWinAnsiSanitizer(font: PDFFont, warnings?: Set<string>) {
  const cache = new Map<string, boolean>();
  const canEncode = (ch: string) => {
    let ok = cache.get(ch);
    if (ok === undefined) {
      try {
        font.encodeText(ch);
        ok = true;
      } catch {
        ok = false;
      }
      cache.set(ch, ok);
    }
    return ok;
  };
  let replaced = 0;
  const clean = (text: string) => {
    let out = "";
    for (const ch of text) {
      if (canEncode(ch)) out += ch;
      else if (ch === "\n") out += "\n";
      else {
        out += "?";
        replaced++;
        warnings?.add("Some characters can't be drawn with the built-in PDF fonts and were replaced with “?”.");
      }
    }
    return out;
  };
  return { clean, getReplaced: () => replaced };
}

const FONT_MAP: Record<PdfFontFamily, [StandardFonts, StandardFonts, StandardFonts, StandardFonts]> = {
  helvetica: [StandardFonts.Helvetica, StandardFonts.HelveticaBold, StandardFonts.HelveticaOblique, StandardFonts.HelveticaBoldOblique],
  times: [StandardFonts.TimesRoman, StandardFonts.TimesRomanBold, StandardFonts.TimesRomanItalic, StandardFonts.TimesRomanBoldItalic],
  courier: [StandardFonts.Courier, StandardFonts.CourierBold, StandardFonts.CourierOblique, StandardFonts.CourierBoldOblique],
};

const SIMPLE_FONTS: Record<"Helvetica" | "Times" | "Courier", StandardFonts> = {
  Helvetica: StandardFonts.Helvetica,
  Times: StandardFonts.TimesRoman,
  Courier: StandardFonts.Courier,
};

function measureGlyphWidth(font: PDFFont, text: string, size: number) {
  let w = 0;
  for (const ch of text) w += font.widthOfTextAtSize(ch, size);
  return w;
}

function wrapText(text: string, widthFn: (s: string) => number, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const para of text.split("\n")) {
    const parts = para.split(/(\s+)/);
    let cur = "";
    for (const part of parts) {
      const next = cur + part;
      if (cur && widthFn(next.trimEnd()) > maxWidth && part.trim()) {
        lines.push(cur.trimEnd());
        cur = part.trimStart();
      } else {
        cur = next;
      }
    }
    lines.push(cur.trimEnd());
  }
  return lines;
}

function wrapWordHard(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  let cur = "";
  for (const token of text.split(/(\s+)/)) {
    if (!token) continue;
    const candidate = cur + token;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      cur = candidate;
      continue;
    }
    if (cur.trim()) lines.push(cur.trimEnd());
    cur = token.trimStart();
    while (font.widthOfTextAtSize(cur, size) > maxWidth && cur.length > 1) {
      let len = cur.length;
      while (len > 1 && font.widthOfTextAtSize(cur.slice(0, len), size) > maxWidth) len--;
      lines.push(cur.slice(0, len));
      cur = cur.slice(len);
    }
  }
  if (cur.trim() || !lines.length) lines.push(cur.trimEnd());
  return lines;
}

export async function stampPdf(
  bytes: ArrayBuffer,
  opts: {
    pages: string;
    startAt: number;
    date: Date;
    fileName: string;
    batesPrefix: string;
    batesDigits: number;
    font: "Helvetica" | "Times" | "Courier";
    size: number;
    margin: number;
    color: string;
    slots: Record<string, string>;
  }
) {
  const doc = await loadPdf(bytes);
  const font = await doc.embedFont(SIMPLE_FONTS[opts.font]);
  const sanitizer = makeWinAnsiSanitizer(font);
  const allPages = doc.getPages();
  const indices =
    opts.pages.trim() && opts.pages.trim().toLowerCase() !== "all"
      ? [...new Set(parseRanges(opts.pages, allPages.length).flat())].sort((a, b) => a - b)
      : allPages.map((_, i) => i);

  indices.forEach((pageIdx, step) => {
    const page = allPages[pageIdx];
    const num = opts.startAt + step;
    const date = opts.date instanceof Date ? opts.date : new Date(opts.date);
    const totalNum = opts.startAt + indices.length - 1;
    const bates = `${opts.batesPrefix}${String(num).padStart(opts.batesDigits, "0")}`;
    const { W, H } = displaySpace(page, page.getRotation().angle);

    for (const [slotKey, template] of Object.entries(opts.slots)) {
      if (!template?.trim()) continue;
      const resolved = sanitizer.clean(
        template
          .replace(/\{page\}/g, String(num))
          .replace(/\{pages\}/g, String(totalNum))
          .replace(/\{date\}/g, date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }))
          .replace(/\{isodate\}/g, date.toISOString().slice(0, 10))
          .replace(/\{time\}/g, date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }))
          .replace(/\{file\}/g, opts.fileName)
          .replace(/\{bates\}/g, bates)
      );
      const tw = font.widthOfTextAtSize(resolved, opts.size);
      const [vPos, hPos] = slotKey.split("-");
      const x = hPos === "left" ? opts.margin : hPos === "right" ? W - opts.margin - tw : (W - tw) / 2;
      const y = vPos === "bottom" ? opts.margin : H - opts.margin - opts.size;
      page.drawText(resolved, { x, y, size: opts.size, font, color: parseHexColor(opts.color) });
    }
    page.pushOperators(popGraphicsState());
  });

  return { bytes: await doc.save({ useObjectStreams: true }), replaced: sanitizer.getReplaced() };
}

export async function flattenForms(bytes: ArrayBuffer) {
  const doc = await loadPdf(bytes);
  const form = doc.getForm();
  const fields = form.getFields().length;
  if (fields) form.flatten({ updateFieldAppearances: true });
  return { bytes: await doc.save({ useObjectStreams: true }), fields };
}

const KNOWN_PAPER_SIZES: Array<[string, number, number]> = [
  ["A3", 842, 1191],
  ["A4", 595, 842],
  ["A5", 420, 595],
  ["A6", 298, 420],
  ["B5", 499, 709],
  ["Letter", 612, 792],
  ["Legal", 612, 1008],
  ["Tabloid", 792, 1224],
  ["Executive", 522, 756],
];

const decodePdfName = (v: PDFObject | undefined) => (v instanceof PDFName ? v.decodeText() : v ? String(v) : "");
const decodePdfStr = (v: PDFObject | undefined) => (v instanceof PDFString || v instanceof PDFHexString ? v.decodeText() : null);

export async function inspectStructure(bytes: Uint8Array) {
  const headText = new TextDecoder("latin1").decode(bytes.subarray(0, 1024));
  const version = headText.match(/%PDF-(\d\.\d)/)?.[1] ?? "unknown";
  const linearized = /\/Linearized/.test(headText);
  const encrypted = /\/Encrypt\b/.test(new TextDecoder("latin1").decode(bytes.subarray(Math.max(0, bytes.length - 4096))));
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  const ctx = doc.context;

  const resolve = <T extends PDFObject>(obj: PDFObject | undefined, ctor?: { prototype: T }): T | undefined => {
    const val = obj instanceof PDFRef ? ctx.lookup(obj) : obj;
    if (!ctor) return val as T | undefined;
    return val instanceof (ctor as unknown as abstract new (...a: never[]) => T) ? (val as T) : undefined;
  };

  const pages = doc.getPages().map((page, index) => {
    const { width, height } = page.getSize();
    const rotation = page.getRotation().angle % 360;
    const [dw, dh] = rotation % 180 ? [height, width] : [width, height];
    const media = page.getMediaBox();
    const crop = page.getCropBox();
    const [minS, maxS] = [Math.min(width, height), Math.max(width, height)];
    const paperMatch = KNOWN_PAPER_SIZES.find(([, w, h]) => Math.abs(w - minS) <= 3 && Math.abs(h - maxS) <= 3);
    return {
      index,
      widthPt: +width.toFixed(2),
      heightPt: +height.toFixed(2),
      rotation,
      orientation: Math.abs(dw - dh) < 1 ? "square" : dw > dh ? "landscape" : "portrait",
      paper: paperMatch ? paperMatch[0] : `${((minS / 72) * 25.4).toFixed(0)} × ${((maxS / 72) * 25.4).toFixed(0)} mm`,
      boxes: {
        media: `${media.width.toFixed(0)}×${media.height.toFixed(0)}`,
        crop: `${crop.width.toFixed(0)}×${crop.height.toFixed(0)}`,
      },
    };
  });

  const fontsMap = new Map<string, { name: string; subtype: string; embedded: boolean; subset: boolean; encoding: string; pages: number[] }>();
  const colorSpacesMap = new Map<string, number>();
  const annotationsMap = new Map<string, number>();

  doc.getPages().forEach((page, pageIdx) => {
    const resources = resolve(page.node.get(PDFName.of("Resources")), PDFDict) ?? page.node.Resources();
    const fontDict = resources && resolve(resources.get(PDFName.of("Font")), PDFDict);
    fontDict?.entries().forEach(([, val]) => {
      const fd = resolve(val, PDFDict);
      if (!fd) return;
      const baseFont = decodePdfName(fd.get(PDFName.of("BaseFont"))) || "(unnamed)";
      const subtype = decodePdfName(fd.get(PDFName.of("Subtype")));
      let desc = resolve(fd.get(PDFName.of("FontDescriptor")), PDFDict);
      if (!desc && subtype === "Type0") {
        const descendants = resolve(fd.get(PDFName.of("DescendantFonts")), PDFArray);
        const first = descendants && resolve(descendants.get(0), PDFDict);
        desc = first && resolve(first.get(PDFName.of("FontDescriptor")), PDFDict);
      }
      const embedded = Boolean(desc && ["FontFile", "FontFile2", "FontFile3"].some((k) => desc.get(PDFName.of(k))));
      const key = `${baseFont}|${subtype}`;
      const existing = fontsMap.get(key) ?? {
        name: baseFont.replace(/^[A-Z]{6}\+/, ""),
        subtype,
        embedded,
        subset: /^[A-Z]{6}\+/.test(baseFont),
        encoding: decodePdfName(fd.get(PDFName.of("Encoding"))) || "built-in",
        pages: [],
      };
      if (!existing.pages.includes(pageIdx + 1)) existing.pages.push(pageIdx + 1);
      fontsMap.set(key, existing);
    });

    const xobj = resources && resolve(resources.get(PDFName.of("XObject")), PDFDict);
    xobj?.entries().forEach(([, val]) => {
      const streamDict = resolve(val, PDFRawStream)?.dict;
      if (!streamDict || decodePdfName(streamDict.get(PDFName.of("Subtype"))) !== "Image") return;
      const cs = resolve(streamDict.get(PDFName.of("ColorSpace")));
      const csName =
        cs instanceof PDFArray ? decodePdfName(cs.get(0)) : decodePdfName(cs) || (streamDict.get(PDFName.of("ImageMask")) ? "ImageMask" : "unknown");
      colorSpacesMap.set(csName, (colorSpacesMap.get(csName) ?? 0) + 1);
    });

    const annots = resolve(page.node.get(PDFName.of("Annots")), PDFArray);
    annots?.asArray().forEach((entry) => {
      const dict = resolve(entry, PDFDict);
      const sub = dict ? decodePdfName(dict.get(PDFName.of("Subtype"))) : "";
      if (sub) annotationsMap.set(sub, (annotationsMap.get(sub) ?? 0) + 1);
    });
  });

  const attachments: Array<{ name: string; size: number | null; mime: string | null; description: string | null; data: Uint8Array | null }> = [];
  const namesDict = resolve(doc.catalog.get(PDFName.of("Names")), PDFDict);
  const embeddedFiles = namesDict && resolve(namesDict.get(PDFName.of("EmbeddedFiles")), PDFDict);

  const walkNameTree = (node: PDFDict | undefined, depth = 0) => {
    if (!node || depth > 8) return;
    const names = resolve(node.get(PDFName.of("Names")), PDFArray);
    if (names) {
      for (let i = 0; i + 1 < names.size(); i += 2) {
        const spec = resolve(names.get(i + 1), PDFDict);
        if (!spec) continue;
        const ef = resolve(spec.get(PDFName.of("EF")), PDFDict);
        const stream = ef && resolve(ef.get(PDFName.of("F")) ?? ef.get(PDFName.of("UF")), PDFRawStream);
        const params = stream && resolve(stream.dict.get(PDFName.of("Params")), PDFDict);
        let data: Uint8Array | null = null;
        if (stream) {
          const filter = decodePdfName(stream.dict.get(PDFName.of("Filter")));
          try {
            data = filter === "FlateDecode" ? unzlibSync(stream.contents) : filter ? null : stream.contents;
          } catch {
            data = null;
          }
        }
        const rawSize = params ? Number(resolve(params.get(PDFName.of("Size"))) ?? NaN) : NaN;
        attachments.push({
          name:
            decodePdfStr(spec.get(PDFName.of("UF"))) ??
            decodePdfStr(spec.get(PDFName.of("F"))) ??
            decodePdfStr(names.get(i)) ??
            `attachment-${attachments.length + 1}`,
          size: Number.isFinite(rawSize) ? rawSize : (data?.length ?? null),
          mime: (stream && decodePdfName(stream.dict.get(PDFName.of("Subtype"))).replace(/#2F/gi, "/")) || null,
          description: decodePdfStr(spec.get(PDFName.of("Desc"))),
          data,
        });
      }
    }
    const kids = resolve(node.get(PDFName.of("Kids")), PDFArray);
    kids?.asArray().forEach((kid) => walkNameTree(resolve(kid, PDFDict), depth + 1));
  };
  walkNameTree(embeddedFiles);

  const acroForm = resolve(doc.catalog.get(PDFName.of("AcroForm")), PDFDict);
  const fields = acroForm && resolve(acroForm.get(PDFName.of("Fields")), PDFArray);
  const scanSlice = new TextDecoder("latin1").decode(bytes.length > 4_000_000 ? bytes.subarray(0, 4_000_000) : bytes);

  return {
    version,
    pageCount: pages.length,
    objects: ctx.enumerateIndirectObjects().length,
    encrypted,
    hasForms: fields?.size() ?? 0,
    hasJavaScript: /\/JavaScript\b|\/JS\s*[(<]/.test(scanSlice),
    tagged: Boolean(doc.catalog.get(PDFName.of("StructTreeRoot"))),
    linearized,
    pages,
    fonts: [...fontsMap.values()].sort((a, b) => a.name.localeCompare(b.name)),
    attachments,
    colorSpaces: [...colorSpacesMap].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    annotations: [...annotationsMap].map(([type, count]) => ({ type, count })).sort((a, b) => b.count - a.count),
  };
}

export async function textToPdf(
  text: string,
  opts: {
    font: "Helvetica" | "Times" | "Courier";
    paper: "a4" | "letter";
    margin: number;
    size: number;
    lineHeight: number;
    title: string;
    pageNumbers: boolean;
  }
) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(SIMPLE_FONTS[opts.font]);
  const boldFont = await doc.embedFont(
    opts.font === "Courier"
      ? StandardFonts.CourierBold
      : opts.font === "Times"
        ? StandardFonts.TimesRomanBold
        : StandardFonts.HelveticaBold
  );
  const sanitizer = makeWinAnsiSanitizer(font);
  const cleanLine = (s: string) => sanitizer.clean(s.replace(/\t/g, "    "));
  const [pageW, pageH] = opts.paper === "a4" ? [595.28, 841.89] : [612, 792];
  const contentW = pageW - 2 * opts.margin;
  const lineH = opts.size * opts.lineHeight;

  if (opts.title.trim()) doc.setTitle(opts.title.trim());
  doc.setCreator("Everything Kit");

  let page = doc.addPage([pageW, pageH]);
  let y = pageH - opts.margin;
  const addNewPage = () => {
    page = doc.addPage([pageW, pageH]);
    y = pageH - opts.margin;
  };

  if (opts.title.trim()) {
    const titleSize = 1.6 * opts.size;
    for (const line of wrapWordHard(cleanLine(opts.title.trim()), boldFont, titleSize, contentW)) {
      page.drawText(line, { x: opts.margin, y: y - titleSize, size: titleSize, font: boldFont });
      y -= titleSize * 1.3;
    }
    y -= 0.6 * lineH;
  }

  for (const rawLine of text.replace(/\r\n?/g, "\n").split("\n")) {
    const line = cleanLine(rawLine);
    const wrapped = line ? wrapWordHard(line, font, opts.size, contentW) : [""];
    for (const seg of wrapped) {
      if (y - lineH < opts.margin) addNewPage();
      if (seg) page.drawText(seg, { x: opts.margin, y: y - opts.size, size: opts.size, font });
      y -= lineH;
    }
  }

  const allPages = doc.getPages();
  if (opts.pageNumbers && allPages.length > 1) {
    allPages.forEach((p, idx) => {
      const label = `${idx + 1} / ${allPages.length}`;
      p.drawText(label, {
        x: (pageW - font.widthOfTextAtSize(label, 9)) / 2,
        y: opts.margin / 2,
        size: 9,
        font,
        color: rgb(0.4, 0.4, 0.4),
      });
    });
  }

  return { bytes: await doc.save(), pages: allPages.length, replaced: sanitizer.getReplaced() };
}

export async function addPageNumbers(
  bytes: ArrayBuffer,
  opts: { pages: string; format: string; start: number; size: number; position: string; margin: number; color: string }
) {
  const doc = await loadPdf(bytes);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const allPages = doc.getPages();
  const rangeSet =
    opts.pages.trim().toLowerCase() !== "all" && opts.pages.trim()
      ? new Set(parseRanges(opts.pages, allPages.length).flat())
      : null;
  const targets = allPages.map((_, i) => i).filter((i) => !rangeSet || rangeSet.has(i));
  const total = targets.length;
  const color = parseHexColor(opts.color);

  targets.forEach((pageIdx, step) => {
    const page = allPages[pageIdx];
    const text = opts.format
      .replace(/\{n\}/g, String(opts.start + step))
      .replace(/\{total\}/g, String(opts.start + total - 1));
    const { W, H } = displaySpace(page, page.getRotation().angle);
    const tw = font.widthOfTextAtSize(text, opts.size);
    const [vPos, hPos] = opts.position.split("-");
    const x = hPos === "left" ? opts.margin : hPos === "right" ? W - opts.margin - tw : (W - tw) / 2;
    const y = vPos === "bottom" ? opts.margin : H - opts.margin - opts.size;
    page.drawText(text, { x, y, size: opts.size, font, color, rotate: degrees(0) });
    page.pushOperators(popGraphicsState());
  });

  return doc.save({ useObjectStreams: true });
}

const getInfoDict = (doc: PDFDocument) => {
  const ref = doc.context.trailerInfo.Info;
  const looked = ref ? doc.context.lookup(ref) : undefined;
  return looked instanceof PDFDict ? looked : undefined;
};

const pdfObjToStr = (obj: PDFObject | undefined) =>
  obj instanceof PDFString || obj instanceof PDFHexString || obj instanceof PDFName
    ? obj.decodeText()
    : obj instanceof PDFNumber
      ? String(obj.asNumber())
      : obj
        ? String(obj)
        : "";

const STANDARD_INFO_KEYS = new Set(["Title", "Author", "Subject", "Keywords", "Creator", "Producer", "CreationDate", "ModDate", "Trapped"]);

export async function pdfMeta(bytes: ArrayBuffer) {
  const doc = await loadPdf(bytes);
  const info = getInfoDict(doc);
  const custom: Array<[string, string]> = [];
  if (info) {
    for (const [k, v] of info.entries()) {
      const name = k.decodeText();
      if (!STANDARD_INFO_KEYS.has(name)) custom.push([name, pdfObjToStr(v)]);
    }
  }
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const header = new TextDecoder().decode(arr.subarray(0, 16));
  return {
    title: doc.getTitle() ?? "",
    author: doc.getAuthor() ?? "",
    subject: doc.getSubject() ?? "",
    keywords: doc.getKeywords() ?? "",
    creator: doc.getCreator() ?? "",
    producer: doc.getProducer() ?? "",
    creationDate: doc.getCreationDate()?.toISOString() ?? null,
    modDate: doc.getModificationDate()?.toISOString() ?? null,
    hasXmp: Boolean(doc.catalog.get(PDFName.of("Metadata"))),
    custom,
    pageCount: doc.getPageCount(),
    encrypted: doc.isEncrypted,
    version: header.match(/%PDF-(\d\.\d)/)?.[1] ?? "?",
  };
}

export async function writePdfMeta(
  bytes: ArrayBuffer,
  edit: { title: string; author: string; subject: string; keywords: string; creator: string; producer: string } | null
) {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  if (doc.isEncrypted) throw new PdfError("This PDF is encrypted.", "encrypted");
  if (edit) {
    doc.setTitle(edit.title);
    doc.setAuthor(edit.author);
    doc.setSubject(edit.subject);
    doc.setKeywords(
      edit.keywords
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    );
    doc.setCreator(edit.creator);
    doc.setProducer(edit.producer);
    doc.setModificationDate(new Date());
  } else {
    const info = getInfoDict(doc);
    if (info) {
      for (const key of [...info.keys()]) info.delete(key);
    }
    doc.catalog.delete(PDFName.of("Metadata"));
    for (const page of doc.getPages()) {
      page.node.delete(PDFName.of("Metadata"));
      page.node.delete(PDFName.of("PieceInfo"));
    }
    doc.catalog.delete(PDFName.of("PieceInfo"));
  }
  return doc.save({ useObjectStreams: true });
}

function describeFilter(dict: PDFDict): string {
  const f = dict.get(PDFName.of("Filter"));
  if (f instanceof PDFName) return f.decodeText();
  if (f instanceof PDFArray) {
    return f
      .asArray()
      .map((item) => (item instanceof PDFName ? item.decodeText() : "?"))
      .join(" + ");
  }
  return "None";
}

export async function pdfSizes(bytes: ArrayBuffer) {
  const doc = await loadPdf(bytes);
  const total = bytes.byteLength;
  const fontStreamNames = new Map<string, string>();
  const pageContentRefs = new Set<string>();

  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (obj instanceof PDFDict && obj.get(PDFName.of("Type"))?.toString() === "/FontDescriptor") {
      const name = pdfObjToStr(obj.get(PDFName.of("FontName"))).replace(/^[A-Z]{6}\+/, "");
      for (const k of ["FontFile", "FontFile2", "FontFile3"]) {
        const ref = obj.get(PDFName.of(k));
        if (ref instanceof PDFRef) fontStreamNames.set(ref.toString(), name);
      }
    }
  }

  const pages = doc.getPages().map((page, idx) => {
    const contents = page.node.get(PDFName.of("Contents"));
    if (contents instanceof PDFRef) pageContentRefs.add(contents.toString());
    if (contents instanceof PDFArray) {
      contents.asArray().forEach((item) => {
        if (item instanceof PDFRef) pageContentRefs.add(item.toString());
      });
    }
    const xobj = page.node.Resources()?.lookupMaybe(PDFName.of("XObject"), PDFDict);
    let images = 0;
    xobj?.entries().forEach(([, val]) => {
      const target = val instanceof PDFRef ? doc.context.lookup(val) : val;
      if (target instanceof PDFRawStream && target.dict.get(PDFName.of("Subtype"))?.toString() === "/Image") images++;
    });
    const { width, height } = page.getSize();
    return { index: idx, width, height, images };
  });

  const categories = new Map<string, { bytes: number; count: number }>();
  const addCat = (name: string, size: number) => {
    const cur = categories.get(name) ?? { bytes: 0, count: 0 };
    cur.bytes += size;
    cur.count++;
    categories.set(name, cur);
  };

  const images: Array<{ ref: string; width: number; height: number; bytes: number; filter: string }> = [];
  const fonts = new Map<string, number>();

  for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const len = obj.contents.length;
    const dict = obj.dict;
    const subtype = dict.get(PDFName.of("Subtype"))?.toString();
    const type = dict.get(PDFName.of("Type"))?.toString();
    const refStr = ref.toString();

    if (subtype === "/Image") {
      addCat("Images", len);
      const w = dict.get(PDFName.of("Width"));
      const h = dict.get(PDFName.of("Height"));
      images.push({
        ref: refStr,
        width: w instanceof PDFNumber ? w.asNumber() : 0,
        height: h instanceof PDFNumber ? h.asNumber() : 0,
        bytes: len,
        filter: describeFilter(dict),
      });
    } else if (fontStreamNames.has(refStr)) {
      addCat("Fonts", len);
      const fn = fontStreamNames.get(refStr)!;
      fonts.set(fn, (fonts.get(fn) ?? 0) + len);
    } else if (pageContentRefs.has(refStr)) {
      addCat("Page content", len);
    } else {
      addCat(type === "/Metadata" ? "Metadata (XMP)" : subtype === "/Form" ? "Vector graphics (forms)" : "Other streams", len);
    }
  }

  const accounted = [...categories.values()].reduce((acc, c) => acc + c.bytes, 0);
  categories.set("Structure & overhead", { bytes: Math.max(0, total - accounted), count: 0 });

  return {
    total,
    categories: [...categories].map(([name, info]) => ({ name, ...info })).sort((a, b) => b.bytes - a.bytes),
    images: images.sort((a, b) => b.bytes - a.bytes),
    fonts: [...fonts].map(([name, bytes]) => ({ name, bytes })).sort((a, b) => b.bytes - a.bytes),
    pages,
  };
}

function unfilterPngPredictor(data: Uint8Array, width: number, components: number): Uint8Array {
  const bpp = Math.max(1, components);
  const stride = Math.ceil(width * components);
  const rows = Math.floor(data.length / (stride + 1));
  const out = new Uint8Array(rows * stride);
  let prev = new Uint8Array(stride);

  for (let r = 0; r < rows; r++) {
    const filter = data[r * (stride + 1)];
    const src = data.subarray(r * (stride + 1) + 1, (r + 1) * (stride + 1));
    const dst = out.subarray(r * stride, (r + 1) * stride);
    for (let x = 0; x < stride; x++) {
      const left = x >= bpp ? dst[x - bpp] : 0;
      const up = prev[x];
      const upLeft = x >= bpp ? prev[x - bpp] : 0;
      let val = src[x];
      if (filter === 1) val += left;
      else if (filter === 2) val += up;
      else if (filter === 3) val += (left + up) >> 1;
      else if (filter === 4) {
        const p = left + up - upLeft;
        const pa = Math.abs(p - left);
        const pb = Math.abs(p - up);
        const pc = Math.abs(p - upLeft);
        val += pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
      }
      dst[x] = val & 255;
    }
    prev = dst;
  }
  return out;
}

export async function extractPdfImagesRaw(bytes: ArrayBuffer) {
  const doc = await loadPdf(bytes);
  const images: Array<{ name: string; bytes: Uint8Array; mime: string; width: number; height: number; rgba?: Uint8ClampedArray }> = [];
  let skipped = 0;
  let seq = 0;

  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream) || obj.dict.get(PDFName.of("Subtype"))?.toString() !== "/Image") continue;
    const dict = obj.dict;
    if (dict.get(PDFName.of("ImageMask"))?.toString() === "true") continue;

    const getNum = (key: string) => {
      const v = dict.get(PDFName.of(key));
      return v instanceof PDFNumber ? v.asNumber() : 0;
    };

    const width = getNum("Width");
    const height = getNum("Height");
    const filter = describeFilter(dict);
    seq++;
    const baseName = `image-${String(seq).padStart(3, "0")}`;

    if (filter === "DCTDecode") {
      images.push({ name: `${baseName}.jpg`, bytes: obj.contents, mime: "image/jpeg", width, height });
      continue;
    }
    if (filter === "JPXDecode") {
      images.push({ name: `${baseName}.jp2`, bytes: obj.contents, mime: "image/jp2", width, height });
      continue;
    }
    if (filter !== "FlateDecode" || getNum("BitsPerComponent") !== 8) {
      skipped++;
      continue;
    }

    let cs: PDFObject | undefined = dict.get(PDFName.of("ColorSpace"));
    if (cs instanceof PDFRef) cs = doc.context.lookup(cs);
    let components = 0;
    if (cs instanceof PDFName) {
      const name = cs.decodeText();
      components = name === "DeviceRGB" ? 3 : name === "DeviceGray" ? 1 : 0;
    } else if (cs instanceof PDFArray && cs.get(0)?.toString() === "/ICCBased") {
      const prof = doc.context.lookup(cs.get(1));
      const nObj = prof instanceof PDFRawStream ? prof.dict.get(PDFName.of("N")) : undefined;
      if (nObj instanceof PDFNumber && (nObj.asNumber() === 3 || nObj.asNumber() === 1)) components = nObj.asNumber();
    }

    if (!components || !width || !height) {
      skipped++;
      continue;
    }

    try {
      let decoded: Uint8Array = unzlibSync(obj.contents);
      const decodeParms = dict.get(PDFName.of("DecodeParms"));
      const parmsDict = decodeParms instanceof PDFDict ? decodeParms : undefined;
      const predictor = parmsDict?.get(PDFName.of("Predictor"));
      if (predictor instanceof PDFNumber && predictor.asNumber() >= 10) {
        decoded = unfilterPngPredictor(decoded, width, components);
      }
      if (decoded.length < width * height * components) throw new Error("short");

      const rgba = new Uint8ClampedArray(width * height * 4);
      for (let i = 0, p = 0; i < width * height; i++, p += components) {
        rgba[4 * i] = decoded[p];
        rgba[4 * i + 1] = components === 3 ? decoded[p + 1] : decoded[p];
        rgba[4 * i + 2] = components === 3 ? decoded[p + 2] : decoded[p];
        rgba[4 * i + 3] = 255;
      }
      images.push({ name: `${baseName}.png`, bytes: new Uint8Array(), mime: "image/png", width, height, rgba });
    } catch {
      skipped++;
    }
  }

  return { images, skipped };
}

/* -------------------------------------------------------------------------- */
/* PDF Encryption & Decryption (RC4 40/128, AES-128, AES-256)                 */
/* -------------------------------------------------------------------------- */

function concatBytes(...chunks: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(chunks.reduce((sum, c) => sum + c.length, 0));
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

const randomBytes = (n: number) => globalThis.crypto.getRandomValues(new Uint8Array(n));
const bytesToHex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
const hexToBytes = (hex: string) => {
  const clean = hex.replace(/[^0-9a-f]/gi, "");
  const padded = clean.length % 2 ? `${clean}0` : clean;
  const out = new Uint8Array(padded.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(padded.slice(2 * i, 2 * i + 2), 16);
  return out;
};

function constantTimeEq(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

const MD5_SHIFTS = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
const MD5_K = Array.from({ length: 64 }, (_, i) => Math.floor(0x100000000 * Math.abs(Math.sin(i + 1))) >>> 0);

function md5(input: Uint8Array): Uint8Array {
  const len = input.length;
  const buf = new Uint8Array(64 * ((len + 8 >>> 6) + 1));
  buf.set(input);
  buf[len] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(buf.length - 8, (len * 8) >>> 0, true);
  view.setUint32(buf.length - 4, Math.floor((len * 8) / 0x100000000), true);

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;
  const words = new Uint32Array(16);

  for (let off = 0; off < buf.length; off += 64) {
    for (let i = 0; i < 16; i++) words[i] = view.getUint32(off + 4 * i, true);
    let a = a0;
    let b = b0;
    let c = c0;
    let d = d0;
    for (let i = 0; i < 64; i++) {
      let f: number;
      let g: number;
      if (i < 16) {
        f = (b & c) | (~b & d);
        g = i;
      } else if (i < 32) {
        f = (d & b) | (~d & c);
        g = (5 * i + 1) & 15;
      } else if (i < 48) {
        f = b ^ c ^ d;
        g = (3 * i + 5) & 15;
      } else {
        f = c ^ (b | ~d);
        g = (7 * i) & 15;
      }
      const sum = (f + a + MD5_K[i] + words[g]) >>> 0;
      a = d;
      d = c;
      c = b;
      const rot = MD5_SHIFTS[(i >> 4) * 4 + (i & 3)];
      b = (b + ((sum << rot) | (sum >>> (32 - rot)))) >>> 0;
    }
    a0 = (a0 + a) >>> 0;
    b0 = (b0 + b) >>> 0;
    c0 = (c0 + c) >>> 0;
    d0 = (d0 + d) >>> 0;
  }

  const out = new Uint8Array(16);
  const outView = new DataView(out.buffer);
  [a0, b0, c0, d0].forEach((val, i) => outView.setUint32(4 * i, val, true));
  return out;
}

function rc4(key: Uint8Array, data: Uint8Array): Uint8Array {
  const s = new Uint8Array(256);
  for (let i = 0; i < 256; i++) s[i] = i;
  for (let i = 0, j = 0; i < 256; i++) {
    j = (j + s[i] + key[i % key.length]) & 255;
    [s[i], s[j]] = [s[j], s[i]];
  }
  const out = new Uint8Array(data.length);
  for (let k = 0, i = 0, j = 0; k < data.length; k++) {
    i = (i + 1) & 255;
    j = (j + s[i]) & 255;
    [s[i], s[j]] = [s[j], s[i]];
    out[k] = data[k] ^ s[(s[i] + s[j]) & 255];
  }
  return out;
}

const toBuf = (u: Uint8Array): ArrayBuffer =>
  u.byteOffset === 0 && u.byteLength === u.buffer.byteLength && u.buffer instanceof ArrayBuffer
    ? u.buffer
    : u.slice().buffer;

async function shaBits(bits: 256 | 384 | 512, data: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await globalThis.crypto.subtle.digest(`SHA-${bits}`, toBuf(data)));
}

const importAesCbcKey = (raw: Uint8Array) =>
  globalThis.crypto.subtle.importKey("raw", toBuf(raw), "AES-CBC", false, ["encrypt", "decrypt"]);

async function aesCbcEncrypt(key: CryptoKey, iv: Uint8Array, data: Uint8Array, withPadding = true): Promise<Uint8Array> {
  const encrypted = new Uint8Array(await globalThis.crypto.subtle.encrypt({ name: "AES-CBC", iv: toBuf(iv) }, key, toBuf(data)));
  return withPadding ? encrypted : encrypted.subarray(0, data.length);
}

async function aesCbcDecryptRaw(key: CryptoKey, iv: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const usableLen = data.length - (data.length % 16);
  if (!usableLen) return new Uint8Array(0);
  const sliced = data.subarray(0, usableLen);
  const lastBlock = sliced.subarray(sliced.length - 16);
  const fakePad = (await aesCbcEncrypt(key, lastBlock, new Uint8Array(16).fill(16), false)).slice();
  return new Uint8Array(await globalThis.crypto.subtle.decrypt({ name: "AES-CBC", iv: toBuf(iv) }, key, toBuf(concatBytes(sliced, fakePad))));
}

async function aesCbcDecrypt(key: CryptoKey, iv: Uint8Array, data: Uint8Array, padded = true): Promise<Uint8Array> {
  if (!padded) return aesCbcDecryptRaw(key, iv, data);
  if (data.length && data.length % 16 === 0) {
    try {
      return new Uint8Array(await globalThis.crypto.subtle.decrypt({ name: "AES-CBC", iv: toBuf(iv) }, key, toBuf(data)));
    } catch {
      // fall back to tolerating corrupt/non-standard padding
    }
  }
  const plain = await aesCbcDecryptRaw(key, iv, data);
  const padByte = plain[plain.length - 1];
  return padByte >= 1 && padByte <= 16 && padByte <= plain.length ? plain.subarray(0, plain.length - padByte) : plain;
}

const PDF_PADDING = new Uint8Array([
  40, 191, 78, 94, 78, 117, 138, 65, 100, 0, 78, 86, 255, 250, 1, 8,
  46, 46, 0, 182, 208, 104, 62, 128, 47, 12, 169, 254, 100, 83, 105, 122,
]);
const ZERO_IV = new Uint8Array(16);
const EMPTY_BYTES = new Uint8Array(0);

const PERM_BITS = {
  print: 3,
  modify: 4,
  copy: 5,
  annotate: 6,
  fillForms: 9,
  accessibility: 10,
  assemble: 11,
  printHigh: 12,
} as const;

export type PdfPermissions = Record<keyof typeof PERM_BITS, boolean>;

class PdfCryptoError extends Error {
  code: string;
  constructor(message: string, code: string) {
    super(message);
    this.code = code;
  }
}

interface SecurityParams {
  V: number;
  R: number;
  keyLength: number;
  O: Uint8Array;
  U: Uint8Array;
  OE: Uint8Array;
  UE: Uint8Array;
  P: number;
  encryptMetadata: boolean;
  stmMethod: "None" | "RC4" | "AESV2" | "AESV3";
  strMethod: "None" | "RC4" | "AESV2" | "AESV3";
  id0: Uint8Array;
}

const formatCipherName = (p: SecurityParams) => {
  const m = p.stmMethod !== "None" ? p.stmMethod : p.strMethod;
  return m === "AESV3" ? "AES-256" : m === "AESV2" ? "AES-128" : `RC4 ${8 * p.keyLength}-bit`;
};

const pdfStringBytes = (obj: PDFObject | undefined): Uint8Array =>
  obj instanceof PDFHexString ? hexToBytes(obj.asString()) : obj instanceof PDFString ? obj.asBytes() : EMPTY_BYTES;

const nameStr = (obj: PDFObject | undefined) => (obj instanceof PDFName ? obj.decodeText() : undefined);
const numVal = (obj: PDFObject | undefined) => (obj instanceof PDFNumber ? obj.asNumber() : undefined);
const le32 = (n: number) => new Uint8Array([n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]);

function parseEncryptDict(dict: PDFDict, id0: Uint8Array): SecurityParams {
  const get = (k: string) => dict.lookup(PDFName.of(k));
  const filter = nameStr(get("Filter"));
  if (filter !== "Standard") {
    throw new PdfCryptoError(
      `This PDF uses ${filter ? `the “${filter}”` : "an unknown"} security handler (certificate or DRM based), which can’t be opened with a password.`,
      "unsupported"
    );
  }

  const V = numVal(get("V")) ?? 0;
  const R = numVal(get("R")) ?? 2;
  if (R < 2 || R > 6 || V > 5) throw new PdfCryptoError(`Encryption revision ${R} isn’t supported.`, "unsupported");

  let lengthBits = numVal(get("Length")) ?? 40;
  let stmMethod: SecurityParams["stmMethod"] = "RC4";
  let strMethod: SecurityParams["strMethod"] = "RC4";

  if (V >= 4) {
    const cf = get("CF");
    const resolveCfEntry = (name: string | undefined) => (name && cf instanceof PDFDict ? cf.lookup(PDFName.of(name)) : undefined);
    const readMethod = (cfName: string | undefined): SecurityParams["stmMethod"] => {
      if (!cfName || cfName === "Identity") return "None";
      const entry = resolveCfEntry(cfName);
      const cfm = entry instanceof PDFDict ? nameStr(entry.lookup(PDFName.of("CFM"))) : undefined;
      return cfm === "AESV2" ? "AESV2" : cfm === "AESV3" ? "AESV3" : cfm === "V2" ? "RC4" : "None";
    };
    stmMethod = readMethod(nameStr(get("StmF")));
    strMethod = readMethod(nameStr(get("StrF")));
    if (V === 4) {
      const entry = resolveCfEntry(nameStr(get("StmF")) ?? nameStr(get("StrF")));
      const cfLen = entry instanceof PDFDict ? numVal(entry.lookup(PDFName.of("Length"))) : undefined;
      lengthBits = cfLen === undefined ? 128 : cfLen < 40 ? cfLen * 8 : cfLen;
    }
  }

  const keyLength = V >= 5 ? 32 : R === 2 ? 5 : Math.max(5, Math.min(16, Math.floor(lengthBits / 8)));
  const encMeta = get("EncryptMetadata");
  return {
    V,
    R,
    keyLength,
    O: pdfStringBytes(get("O")),
    U: pdfStringBytes(get("U")),
    OE: pdfStringBytes(get("OE")),
    UE: pdfStringBytes(get("UE")),
    P: numVal(get("P")) ?? -4,
    encryptMetadata: !(encMeta instanceof PDFBool) || encMeta.asBoolean(),
    stmMethod,
    strMethod,
    id0,
  };
}

const encodeLegacyPassword = (pw: string) =>
  [...pw].every((ch) => ch.charCodeAt(0) < 256)
    ? Uint8Array.from([...pw], (ch) => ch.charCodeAt(0))
    : new TextEncoder().encode(pw);

const padPassword32 = (bytes: Uint8Array) => concatBytes(bytes.subarray(0, 32), PDF_PADDING.subarray(0, 32 - Math.min(32, bytes.length)));
const xorBytes = (bytes: Uint8Array, mask: number) => bytes.map((b) => b ^ mask);

function computeLegacyKey(p: SecurityParams, paddedPw: Uint8Array): Uint8Array {
  const parts: Uint8Array[] = [paddedPw, p.O.subarray(0, 32), le32(p.P), p.id0];
  if (p.R >= 4 && !p.encryptMetadata) parts.push(new Uint8Array([255, 255, 255, 255]));
  let digest = md5(concatBytes(...parts));
  if (p.R >= 3) {
    for (let i = 0; i < 50; i++) digest = md5(digest.subarray(0, p.keyLength));
  }
  return digest.subarray(0, p.keyLength);
}

function computeUValue(p: SecurityParams, key: Uint8Array): Uint8Array {
  if (p.R === 2) return rc4(key, PDF_PADDING);
  let val = rc4(key, md5(concatBytes(PDF_PADDING, p.id0)));
  for (let i = 1; i <= 19; i++) val = rc4(xorBytes(key, i), val);
  return val;
}

function ownerEncryptionKey(rev: number, keyLen: number, paddedOwner: Uint8Array): Uint8Array {
  let digest = md5(padPassword32(paddedOwner));
  if (rev >= 3) {
    for (let i = 0; i < 50; i++) digest = md5(digest);
  }
  return digest.subarray(0, keyLen);
}

function checkLegacyUser(p: SecurityParams, paddedUser: Uint8Array): Uint8Array | null {
  const key = computeLegacyKey(p, paddedUser);
  const u = computeUValue(p, key);
  return constantTimeEq(u, p.U.subarray(0, u.length)) ? key : null;
}

async function computeAes256Hash(rev: number, pwBytes: Uint8Array, salt: Uint8Array, extra: Uint8Array): Promise<Uint8Array> {
  let k = await shaBits(256, concatBytes(pwBytes, salt, extra));
  if (rev === 5) return k;

  let eLast: Uint8Array = EMPTY_BYTES;
  for (let i = 0; i < 64 || eLast[eLast.length - 1] > i - 32; i++) {
    const k1 = concatBytes(pwBytes, k, extra);
    const k1Repeated = new Uint8Array(64 * k1.length);
    for (let j = 0; j < 64; j++) k1Repeated.set(k1, j * k1.length);
    eLast = await aesCbcEncrypt(await importAesCbcKey(k.subarray(0, 16)), k.subarray(16, 32), k1Repeated, false);
    let modSum = 0;
    for (let j = 0; j < 16; j++) modSum += eLast[j];
    const nextAlgo = ([256, 384, 512] as const)[modSum % 3];
    k = await shaBits(nextAlgo, eLast);
  }
  return k.subarray(0, 32);
}

const prepSasl = (pw: string) => new TextEncoder().encode(pw.normalize("NFKC")).subarray(0, 127);

async function authenticatePdf(p: SecurityParams, pw: string): Promise<{ key: Uint8Array; as: "user" | "owner" } | null> {
  if (p.R <= 4) {
    const encoded = encodeLegacyPassword(pw);
    const userKey = checkLegacyUser(p, padPassword32(encoded));
    if (userKey) return { key: userKey, as: "user" };

    const ownerKey = ownerEncryptionKey(p.R, p.keyLength, encoded);
    let candidate: Uint8Array = p.O.slice(0, 32);
    if (p.R === 2) candidate = rc4(ownerKey, candidate);
    else {
      for (let i = 19; i >= 0; i--) candidate = rc4(xorBytes(ownerKey, i), candidate);
    }
    const viaOwner = checkLegacyUser(p, candidate);
    return viaOwner ? { key: viaOwner, as: "owner" } : null;
  }

  const sasl = prepSasl(pw);
  const u = p.U.subarray(0, 48);
  const o = p.O.subarray(0, 48);
  if (u.length < 48 || o.length < 48) throw new PdfCryptoError("The encryption dictionary is damaged.", "invalid");

  if (constantTimeEq(await computeAes256Hash(p.R, sasl, u.subarray(32, 40), EMPTY_BYTES), u.subarray(0, 32))) {
    const k = await computeAes256Hash(p.R, sasl, u.subarray(40, 48), EMPTY_BYTES);
    return { key: await aesCbcDecrypt(await importAesCbcKey(k), ZERO_IV, p.UE.subarray(0, 32), false), as: "user" };
  }
  if (constantTimeEq(await computeAes256Hash(p.R, sasl, o.subarray(32, 40), u), o.subarray(0, 32))) {
    const k = await computeAes256Hash(p.R, sasl, o.subarray(40, 48), u);
    return { key: await aesCbcDecrypt(await importAesCbcKey(k), ZERO_IV, p.OE.subarray(0, 32), false), as: "owner" };
  }
  return null;
}

class PdfCipher {
  params: SecurityParams;
  fileKey: Uint8Array;
  keys = new Map<string, Promise<CryptoKey>>();

  constructor(params: SecurityParams, fileKey: Uint8Array) {
    this.params = params;
    this.fileKey = fileKey;
  }

  method(kind: "stream" | "string") {
    return kind === "stream" ? this.params.stmMethod : this.params.strMethod;
  }

  objectKey(objNum: number, genNum: number, method: string): Uint8Array {
    if (method === "AESV3") return this.fileKey;
    const objId = new Uint8Array([objNum & 255, (objNum >> 8) & 255, (objNum >> 16) & 255, genNum & 255, (genNum >> 8) & 255]);
    const salt = method === "AESV2" ? new Uint8Array([115, 65, 108, 84]) : EMPTY_BYTES;
    return md5(concatBytes(this.fileKey, objId, salt)).subarray(0, Math.min(this.fileKey.length + 5, 16));
  }

  cryptoKey(raw: Uint8Array): Promise<CryptoKey> {
    const hex = bytesToHex(raw);
    let cached = this.keys.get(hex);
    if (!cached) {
      if (this.keys.size > 256) this.keys.clear();
      cached = importAesCbcKey(raw);
      this.keys.set(hex, cached);
    }
    return cached;
  }

  async decrypt(data: Uint8Array, objNum: number, genNum: number, kind: "stream" | "string"): Promise<Uint8Array> {
    const m = this.method(kind);
    if (m === "None" || !data.length) return data;
    const key = this.objectKey(objNum, genNum, m);
    if (m === "RC4") return rc4(key, data);
    if (data.length < 16) return EMPTY_BYTES;
    return aesCbcDecrypt(await this.cryptoKey(key), data.subarray(0, 16), data.subarray(16));
  }

  async encrypt(data: Uint8Array, objNum: number, genNum: number, kind: "stream" | "string"): Promise<Uint8Array> {
    const m = this.method(kind);
    if (m === "None") return data;
    const key = this.objectKey(objNum, genNum, m);
    if (m === "RC4") return rc4(key, data);
    const iv = randomBytes(16);
    return concatBytes(iv, await aesCbcEncrypt(await this.cryptoKey(key), iv, data));
  }
}

const toPdfHex = (b: Uint8Array) => PDFHexString.of(bytesToHex(b));

async function buildEncryptSpec(
  ctx: PDFContext,
  opts: { algorithm: "aes256" | "aes128"; userPassword: string; ownerPassword: string; permissions: PdfPermissions; id0: Uint8Array }
) {
  let permFlags = 0xfffff0c0;
  for (const k of Object.keys(PERM_BITS) as Array<keyof typeof PERM_BITS>) {
    if (opts.permissions[k]) permFlags |= 1 << (PERM_BITS[k] - 1);
  }
  const P = permFlags | 0;

  if (opts.algorithm === "aes256") {
    const fileKey = randomBytes(32);
    const uBytes = prepSasl(opts.userPassword);
    const oBytes = prepSasl(opts.ownerPassword);
    const [uValSalt, uKeySalt, oValSalt, oKeySalt] = [randomBytes(8), randomBytes(8), randomBytes(8), randomBytes(8)];
    const U = concatBytes(await computeAes256Hash(6, uBytes, uValSalt, EMPTY_BYTES), uValSalt, uKeySalt);
    const UE = await aesCbcEncrypt(await importAesCbcKey(await computeAes256Hash(6, uBytes, uKeySalt, EMPTY_BYTES)), ZERO_IV, fileKey, false);
    const O = concatBytes(await computeAes256Hash(6, oBytes, oValSalt, U), oValSalt, oKeySalt);
    const OE = await aesCbcEncrypt(await importAesCbcKey(await computeAes256Hash(6, oBytes, oKeySalt, U)), ZERO_IV, fileKey, false);
    const Perms = await aesCbcEncrypt(
      await importAesCbcKey(fileKey),
      ZERO_IV,
      concatBytes(le32(P), new Uint8Array([255, 255, 255, 255]), new Uint8Array([84, 97, 100, 98]), randomBytes(4)),
      false
    );
    const params: SecurityParams = {
      V: 5,
      R: 6,
      keyLength: 32,
      O,
      U,
      OE,
      UE,
      P,
      encryptMetadata: true,
      stmMethod: "AESV3",
      strMethod: "AESV3",
      id0: opts.id0,
    };
    return {
      dict: ctx.obj({
        Filter: "Standard",
        V: 5,
        R: 6,
        Length: 256,
        P,
        O: toPdfHex(O),
        U: toPdfHex(U),
        OE: toPdfHex(OE),
        UE: toPdfHex(UE),
        Perms: toPdfHex(Perms),
        EncryptMetadata: true,
        CF: { StdCF: { Type: "CryptFilter", AuthEvent: "DocOpen", CFM: "AESV3", Length: 32 } },
        StmF: "StdCF",
        StrF: "StdCF",
      }),
      cipher: new PdfCipher(params, fileKey),
    };
  }

  const uRaw = encodeLegacyPassword(opts.userPassword);
  const oKey = ownerEncryptionKey(4, 16, encodeLegacyPassword(opts.ownerPassword));
  let O = rc4(oKey, padPassword32(uRaw));
  for (let i = 1; i <= 19; i++) O = rc4(xorBytes(oKey, i), O);
  const params: SecurityParams = {
    V: 4,
    R: 4,
    keyLength: 16,
    O,
    U: EMPTY_BYTES,
    OE: EMPTY_BYTES,
    UE: EMPTY_BYTES,
    P,
    encryptMetadata: true,
    stmMethod: "AESV2",
    strMethod: "AESV2",
    id0: opts.id0,
  };
  const key = computeLegacyKey(params, padPassword32(uRaw));
  params.U = concatBytes(computeUValue(params, key), randomBytes(16));
  return {
    dict: ctx.obj({
      Filter: "Standard",
      V: 4,
      R: 4,
      Length: 128,
      P,
      O: toPdfHex(O),
      U: toPdfHex(params.U),
      EncryptMetadata: true,
      CF: { StdCF: { Type: "CryptFilter", AuthEvent: "DocOpen", CFM: "AESV2", Length: 16 } },
      StmF: "StdCF",
      StrF: "StdCF",
    }),
    cipher: new PdfCipher(params, key),
  };
}

const ENDOBJ_BYTES = [..."endobj"].map((c) => c.charCodeAt(0));

async function parseRawPdfWithOffsets(bytes: Uint8Array) {
  const objStms: Array<{ ref: PDFRef; at: number; stream: PDFRawStream }> = [];
  const offsets = new Map<string, number>();
  const parser = PDFParser.forBytesWithOptions(bytes, Infinity, false);
  const internal = parser as unknown as {
    bytes: { offset: () => number };
    parseIndirectObjectHeader: () => PDFRef;
    skipWhitespaceAndComments: () => void;
    parseObject: () => PDFObject;
    matchKeyword: (kw: number[]) => void;
    context: PDFContext;
  };
  (parser as unknown as { parseIndirectObject: () => Promise<PDFRef> }).parseIndirectObject = async function () {
    const at = internal.bytes.offset();
    const ref = internal.parseIndirectObjectHeader();
    internal.skipWhitespaceAndComments();
    const obj = internal.parseObject();
    internal.skipWhitespaceAndComments();
    internal.matchKeyword(ENDOBJ_BYTES);
    const typeName = obj instanceof PDFRawStream ? obj.dict.get(PDFName.of("Type")) : undefined;
    if (typeName === PDFName.of("ObjStm")) {
      objStms.push({ ref, at, stream: obj as PDFRawStream });
    } else if (typeName === PDFName.of("XRef")) {
      PDFXRefStreamParser.forStream(obj as PDFRawStream).parseIntoContext();
    } else {
      internal.context.assign(ref, obj);
      offsets.set(ref.tag, at);
    }
    return ref;
  };

  try {
    return { ctx: await parser.parseDocument(), objStms, offsets };
  } catch {
    throw new PdfCryptoError("This file isn’t a readable PDF. It may be damaged.", "invalid");
  }
}

function getId0(ctx: PDFContext): Uint8Array {
  const rawId = ctx.trailerInfo.ID;
  const arr = rawId instanceof PDFRef ? ctx.lookup(rawId) : rawId;
  return arr instanceof PDFArray && arr.size() ? pdfStringBytes(arr.get(0)) : EMPTY_BYTES;
}

function getEncryptRefAndDict(ctx: PDFContext) {
  const enc = ctx.trailerInfo.Encrypt;
  if (!enc) return null;
  const dict = enc instanceof PDFRef ? ctx.lookup(enc) : enc;
  if (!(dict instanceof PDFDict)) throw new PdfCryptoError("The encryption dictionary is missing or damaged.", "invalid");
  return { ref: enc instanceof PDFRef ? enc : undefined, dict };
}

export async function pdfSecurity(bytes: Uint8Array) {
  const { ctx } = await parseRawPdfWithOffsets(bytes);
  const enc = getEncryptRefAndDict(ctx);
  if (!enc) return { encrypted: false as const };

  let params: SecurityParams;
  try {
    params = parseEncryptDict(enc.dict, getId0(ctx));
  } catch (err) {
    if (err instanceof PdfCryptoError && err.code === "unsupported") {
      return { encrypted: true as const, unsupported: err.message };
    }
    throw err;
  }

  const perms = {} as PdfPermissions;
  for (const key of Object.keys(PERM_BITS) as Array<keyof typeof PERM_BITS>) {
    perms[key] = (params.P & (1 << (PERM_BITS[key] - 1))) !== 0;
  }

  return {
    encrypted: true as const,
    algorithm: formatCipherName(params),
    revision: params.R,
    needsPassword: !(await authenticatePdf(params, "")),
    permissions: perms,
  };
}

async function rewriteStrings(
  obj: PDFObject,
  fn: (bytes: Uint8Array, kind: "stream" | "string") => Promise<Uint8Array>,
  seen: WeakSet<object>
): Promise<PDFObject> {
  if (obj instanceof PDFString || obj instanceof PDFHexString) {
    return toPdfHex(await fn(pdfStringBytes(obj), "string"));
  }
  if ((obj instanceof PDFDict || obj instanceof PDFArray) && seen.has(obj)) return obj;
  if (obj instanceof PDFDict) {
    seen.add(obj);
    const type = obj.get(PDFName.of("Type"));
    const isSig = type === PDFName.of("Sig") || type === PDFName.of("DocTimeStamp") || (obj.has(PDFName.of("ByteRange")) && obj.has(PDFName.of("Contents")));
    for (const [k, v] of obj.entries()) {
      if (isSig && k === PDFName.of("Contents")) continue;
      obj.set(k, await rewriteStrings(v, fn, seen));
    }
  } else if (obj instanceof PDFArray) {
    seen.add(obj);
    for (let i = 0; i < obj.size(); i++) obj.set(i, await rewriteStrings(obj.get(i), fn, seen));
  }
  return obj;
}

function isUnencryptedStream(dict: PDFDict, params: SecurityParams | null): boolean {
  const type = dict.get(PDFName.of("Type"));
  if (type === PDFName.of("XRef") || (type === PDFName.of("Metadata") && params && !params.encryptMetadata)) return true;
  const filter = dict.get(PDFName.of("Filter"));
  return filter === PDFName.of("Crypt") || (filter instanceof PDFArray && filter.asArray().includes(PDFName.of("Crypt")));
}

async function transformAllObjects(
  ctx: PDFContext,
  skipRef: PDFRef | undefined,
  params: SecurityParams | null,
  makeCipher: (ref: PDFRef) => (bytes: Uint8Array, kind: "stream" | "string") => Promise<Uint8Array>,
  onProgress?: (done: number, total: number) => void
) {
  const entries = ctx.enumerateIndirectObjects();
  const seen = new WeakSet<object>();
  for (let i = 0; i < entries.length; i++) {
    const [ref, obj] = entries[i];
    if (ref === skipRef) continue;
    const xform = makeCipher(ref);
    if (obj instanceof PDFStream) {
      const nextDict = (await rewriteStrings(obj.dict, xform, seen)) as PDFDict;
      const rawBytes = obj instanceof PDFRawStream ? obj.contents : obj.getContents();
      const nextBytes = isUnencryptedStream(nextDict, params) ? rawBytes : await xform(rawBytes, "stream");
      ctx.assign(ref, PDFRawStream.of(nextDict, nextBytes));
    } else {
      ctx.assign(ref, await rewriteStrings(obj, xform, seen));
    }
    if (i % 200 === 0) onProgress?.(i, entries.length);
  }
}

export async function pdfUnlock(bytes: Uint8Array, password: string, onProgress?: (done: number, total: number) => void) {
  const { ctx, objStms, offsets } = await parseRawPdfWithOffsets(bytes);
  const enc = getEncryptRefAndDict(ctx);
  if (!enc) throw new PdfCryptoError("This PDF isn’t password-protected.", "invalid");

  const params = parseEncryptDict(enc.dict, getId0(ctx));
  const freeAuth = await authenticatePdf(params, "");
  const auth = freeAuth ?? (password ? await authenticatePdf(params, password) : null);
  if (!auth) throw new PdfCryptoError(password ? "That password isn’t correct for this PDF." : "This PDF needs a password to open.", "password");

  const cipher = new PdfCipher(params, auth.key);
  await transformAllObjects(ctx, enc.ref, params, (ref) => (b, k) => cipher.decrypt(b, ref.objectNumber, ref.generationNumber, k), onProgress);

  objStms.sort((a, b) => a.at - b.at);
  const origAssign = ctx.assign;
  try {
    for (const stm of objStms) {
      const decBytes = await cipher.decrypt(stm.stream.contents, stm.ref.objectNumber, stm.ref.generationNumber, "stream");
      ctx.assign = (ref, obj) => {
        const prevOffset = offsets.get(ref.tag);
        if (prevOffset === undefined || prevOffset < stm.at) origAssign.call(ctx, ref, obj);
      };
      try {
        await PDFObjectStreamParser.forStream(PDFRawStream.of(stm.stream.dict, decBytes)).parseIntoContext();
      } catch {
        // ignore damaged object stream entries
      }
    }
  } finally {
    ctx.assign = origAssign;
  }

  if (enc.ref) ctx.delete(enc.ref);
  ctx.trailerInfo.Encrypt = undefined;
  if (!ctx.trailerInfo.Root) throw new PdfCryptoError("This PDF is damaged: its page tree couldn’t be found.", "invalid");

  return {
    bytes: await PDFStreamWriter.forContext(ctx, Infinity, true, 50).serializeToBuffer(),
    as: freeAuth ? ("none" as const) : auth.as,
    algorithm: formatCipherName(params),
  };
}

export async function pdfProtect(
  bytes: Uint8Array,
  opts: { algorithm: "aes256" | "aes128"; userPassword: string; ownerPassword: string; permissions: PdfPermissions },
  currentPassword?: string
) {
  const input = currentPassword !== undefined ? (await pdfUnlock(bytes, currentPassword)).bytes : bytes;
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(input, { ignoreEncryption: true, updateMetadata: false });
  } catch {
    throw new PdfCryptoError("This file isn’t a readable PDF. It may be damaged.", "invalid");
  }
  if (doc.isEncrypted) throw new PdfCryptoError("This PDF is already encrypted. Unlock it first.", "unsupported");
  if (!opts.userPassword && !opts.ownerPassword && Object.values(opts.permissions).every(Boolean)) {
    throw new PdfCryptoError("Set a password or restrict at least one permission.", "invalid");
  }

  const restricted = !Object.values(opts.permissions).every(Boolean);
  const ownerPassword = opts.ownerPassword || (restricted || !opts.userPassword ? bytesToHex(randomBytes(16)) : opts.userPassword);
  await doc.flush();

  const ctx = doc.context;
  let id0 = getId0(ctx);
  if (!id0.length) {
    id0 = randomBytes(16);
    ctx.trailerInfo.ID = ctx.obj([toPdfHex(id0), toPdfHex(id0)]);
  }

  const { dict, cipher } = await buildEncryptSpec(ctx, {
    algorithm: opts.algorithm,
    userPassword: opts.userPassword,
    ownerPassword,
    permissions: opts.permissions,
    id0,
  });

  const encRef = ctx.register(dict);
  await transformAllObjects(ctx, encRef, null, (ref) => (b, k) => cipher.encrypt(b, ref.objectNumber, ref.generationNumber, k));
  ctx.trailerInfo.Encrypt = encRef;
  return {
    bytes: await PDFWriter.forContext(ctx, Infinity).serializeToBuffer(),
    ownerPassword,
  };
}

/* -------------------------------------------------------------------------- */
/* PDF Studio / Editor Full Export                                            */
/* -------------------------------------------------------------------------- */

function rotatePointAround(x: number, y: number, cx: number, cy: number, deg: number) {
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = x - cx;
  const dy = y - cy;
  return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos };
}

const pageToPdfCoord = (ctx: { x0: number; y0: number; height: number }, vx: number, vy: number) => ({
  x: ctx.x0 + vx,
  y: ctx.y0 + ctx.height - vy,
});

export async function editorExport(input: {
  state: PdfEditorState;
  sources: Array<{ id: string; bytes: Uint8Array }>;
  assets: Array<{ id: string; type: "png" | "jpg"; bytes: Uint8Array }>;
  pageIds?: string[];
  rasterized?: Record<string, { type: "png" | "jpg"; bytes: Uint8Array }>;
}) {
  const { state } = input;
  const s = state.settings;
  const warnings = new Set<string>();
  const targetPages = input.pageIds ? state.pages.filter((p) => input.pageIds!.includes(p.id)) : state.pages;
  if (!targetPages.length) throw new Error("There are no pages to export.");

  const sourceMap = new Map(input.sources.map((src) => [src.id, src.bytes]));
  const primaryId = input.sources.find((src) => targetPages.some((p) => p.source?.doc === src.id))?.id;
  const out = await PDFDocument.create();

  const loadedDocs = new Map<string, PDFDocument>();
  const getSourceDoc = async (id: string) => {
    if (!loadedDocs.has(id)) loadedDocs.set(id, await PDFDocument.load(sourceMap.get(id)!, { updateMetadata: false }));
    return loadedDocs.get(id)!;
  };

  if (primaryId) {
    const primaryDoc = await getSourceDoc(primaryId);
    if (!s.sanitizeMetadata) {
      if (primaryDoc.getTitle()) out.setTitle(primaryDoc.getTitle()!);
      if (primaryDoc.getAuthor()) out.setAuthor(primaryDoc.getAuthor()!);
      if (primaryDoc.getSubject()) out.setSubject(primaryDoc.getSubject()!);
      if (primaryDoc.getKeywords()) out.setKeywords([primaryDoc.getKeywords()!]);
    }
    try {
      const form = primaryDoc.getForm();
      for (const [name, val] of Object.entries(state.forms)) {
        const field = form.getFieldMaybe(name);
        if (!field) continue;
        if (field instanceof PDFTextField && typeof val === "string") field.setText(val);
        else if (field instanceof PDFCheckBox && typeof val === "boolean") {
          if (val) field.check();
          else field.uncheck();
        } else if (field instanceof PDFRadioGroup && typeof val === "string") field.select(val);
        else if (field instanceof PDFDropdown) field.select(Array.isArray(val) ? val : String(val));
        else if (field instanceof PDFOptionList) field.select(Array.isArray(val) ? val : String(val));
      }
      if (s.flattenForms && form.getFields().length) form.flatten();
    } catch {
      warnings.add("Some form fields couldn't be updated (unusual or XFA form).");
    }
  }

  const embeddedFonts = new Map<StandardFonts, PDFFont>();
  const getFont = async (family: PdfFontFamily, bold: boolean, italic: boolean) => {
    const key = FONT_MAP[family][(+bold) + 2 * (+italic)];
    if (!embeddedFonts.has(key)) embeddedFonts.set(key, await out.embedFont(key));
    return embeddedFonts.get(key)!;
  };

  const assetMap = new Map(input.assets.map((a) => [a.id, a]));
  const embeddedImages = new Map<string, PDFImage | null>();
  const getImage = async (id: string) => {
    if (!embeddedImages.has(id)) {
      const a = assetMap.get(id);
      try {
        embeddedImages.set(id, a ? (a.type === "png" ? await out.embedPng(a.bytes) : await out.embedJpg(a.bytes)) : null);
      } catch {
        embeddedImages.set(id, null);
      }
    }
    return embeddedImages.get(id) ?? null;
  };

  const cleanText = (font: PDFFont, txt: string) => {
    let res = "";
    for (const ch of txt) {
      try {
        font.encodeText(ch);
        res += ch;
      } catch {
        res += ch === "\n" ? "\n" : "?";
        warnings.add("Some characters can't be drawn with the built-in PDF fonts and were replaced with “?”.");
      }
    }
    return res;
  };

  for (const spec of targetPages) {
    let page: PDFPage;
    const rast = input.rasterized?.[spec.id];
    if (spec.redactions.length && spec.source && !rast) {
      throw new Error("A page with redactions was not flattened; export stopped so nothing is leaked.");
    }
    if (rast) {
      page = out.addPage([spec.width, spec.height]);
      const img = rast.type === "png" ? await out.embedPng(rast.bytes) : await out.embedJpg(rast.bytes);
      page.drawImage(img, { x: 0, y: 0, width: spec.width, height: spec.height });
    } else if (spec.source) {
      const [copied] = await out.copyPages(await getSourceDoc(spec.source.doc), [spec.source.index]);
      page = out.addPage(copied);
    } else {
      page = out.addPage([spec.width, spec.height]);
    }

    page.setRotation(degrees(spec.rotation));
    const crop = page.getCropBox();
    const pCtx = { page, x0: crop.x, y0: crop.y, height: crop.height };

    const opaqueRedactions = spec.redactions.filter((r) => !r.fill);
    const drawableElements = spec.elements.filter((el) => {
      if (el.kind === "text" && el.replaces) return true;
      return !opaqueRedactions.some((r) => intersects(r, elementBounds(el)));
    });
    if (drawableElements.length < spec.elements.length) {
      warnings.add("Items you added that overlap a redaction were removed with it.");
    }

    for (const el of drawableElements) {
      const cx = el.x + el.w / 2;
      const cy = el.y + el.h / 2;
      const cornerPos = () => {
        const pt = rotatePointAround(el.x, el.y + el.h, cx, cy, el.rotation);
        return pageToPdfCoord(pCtx, pt.x, pt.y);
      };

      switch (el.kind) {
        case "text": {
          const font = await getFont(el.font, el.bold, el.italic);
          const safe = cleanText(font, el.text);
          const ls = el.letterSpacing;
          const measureLine = (s: string) => measureGlyphWidth(font, s, el.size) + ls * Math.max(0, [...s].length - 1);
          const lines = el.replaces !== undefined ? safe.split("\n") : wrapText(safe, measureLine, Math.max(el.w, el.size));
          const lineH = el.size * el.lineHeight;
          const asc = font.heightAtSize(el.size, { descender: false });
          const padTop = (lineH - font.heightAtSize(el.size)) / 2;
          const pt = (dx: number, dy: number) => {
            const p = rotatePointAround(el.x + dx, el.y + dy, cx, cy, el.rotation);
            return pageToPdfCoord(pCtx, p.x, p.y);
          };
          const rotDeg = degrees(-el.rotation);
          const col = rgbFromHex(el.color);

          if (el.background && el.cover) {
            page.drawRectangle({
              ...pageToPdfCoord(pCtx, el.cover.x, el.cover.y + el.cover.h),
              width: el.cover.w,
              height: el.cover.h,
              color: rgbFromHex(el.background),
              opacity: 1,
            });
          } else if (el.background) {
            page.drawRectangle({
              ...pt(0, el.h),
              width: el.w,
              height: el.h,
              color: rgbFromHex(el.background),
              rotate: rotDeg,
              opacity: 1,
            });
          }

          lines.forEach((line, idx) => {
            const lw = measureLine(line);
            const lx = el.align === "center" ? (el.w - lw) / 2 : el.align === "right" ? el.w - lw : 0;
            const ly = idx * lineH + padTop + asc;
            if (ls === 0) {
              page.drawText(line, { ...pt(lx, ly), size: el.size, font, color: col, opacity: el.opacity, rotate: rotDeg });
            } else {
              let xCursor = lx;
              for (const ch of line) {
                page.drawText(ch, { ...pt(xCursor, ly), size: el.size, font, color: col, opacity: el.opacity, rotate: rotDeg });
                xCursor += font.widthOfTextAtSize(ch, el.size) + ls;
              }
            }
            const decThick = Math.max(0.5, el.size / 16);
            if (el.underline) {
              page.drawLine({ start: pt(lx, ly + 0.12 * el.size), end: pt(lx + lw, ly + 0.12 * el.size), thickness: decThick, color: col, opacity: el.opacity });
            }
            if (el.strike) {
              page.drawLine({ start: pt(lx, ly - 0.32 * asc), end: pt(lx + lw, ly - 0.32 * asc), thickness: decThick, color: col, opacity: el.opacity });
            }
          });

          if (el.tail?.length) {
            const firstLine = lines[0] ?? "";
            const firstX = el.align === "center" ? (el.w - measureLine(firstLine)) / 2 : el.align === "right" ? el.w - measureLine(firstLine) : 0;
            const tailResolved = await Promise.all(
              el.tail.map(async (t) => ({ entry: t, font: await getFont(t.font, t.bold, t.italic) }))
            );
            const cleanedTail = tailResolved.map(({ entry, font: tf }) => cleanText(tf, entry.text));
            const xs = tailOffsets(firstX + measureLine(firstLine), el.tail.map((t, idx) => ({ gap: (el.tail as unknown as Array<{ gap?: number }>)[idx]?.gap ?? 0 })), (idx) =>
              measureGlyphWidth(tailResolved[idx].font, cleanedTail[idx], tailResolved[idx].entry.size)
            );
            tailResolved.forEach(({ entry, font: tf }, idx) => {
              const th = 1.15 * entry.size;
              const ty = entry.dy + (th - tf.heightAtSize(entry.size)) / 2 + tf.heightAtSize(entry.size, { descender: false });
              page.drawText(cleanedTail[idx], {
                ...pt(xs[idx], ty),
                size: entry.size,
                font: tf,
                color: rgbFromHex(entry.color),
                opacity: el.opacity,
                rotate: rotDeg,
              });
            });
          }
          break;
        }
        case "image": {
          const img = await getImage(el.asset);
          if (!img) {
            warnings.add("An image could not be embedded and was skipped.");
            break;
          }
          page.drawImage(img, { ...cornerPos(), width: el.w, height: el.h, rotate: degrees(-el.rotation), opacity: el.opacity });
          break;
        }
        case "rect":
          page.drawRectangle({
            ...cornerPos(),
            width: el.w,
            height: el.h,
            rotate: degrees(-el.rotation),
            color: el.fill ? rgbFromHex(el.fill) : undefined,
            borderColor: el.stroke ? rgbFromHex(el.stroke) : undefined,
            borderWidth: el.stroke ? el.strokeWidth : 0,
            opacity: el.opacity,
            borderOpacity: el.opacity,
          });
          break;
        case "ellipse":
          page.drawEllipse({
            ...pageToPdfCoord(pCtx, cx, cy),
            xScale: el.w / 2,
            yScale: el.h / 2,
            rotate: degrees(-el.rotation),
            color: el.fill ? rgbFromHex(el.fill) : undefined,
            borderColor: el.stroke ? rgbFromHex(el.stroke) : undefined,
            borderWidth: el.stroke ? el.strokeWidth : 0,
            opacity: el.opacity,
            borderOpacity: el.opacity,
          });
          break;
        case "line":
        case "arrow": {
          const start = pageToPdfCoord(pCtx, el.x, el.y);
          const end = pageToPdfCoord(pCtx, el.x + el.w, el.y + el.h);
          const lineOpts = { thickness: el.strokeWidth, color: rgbFromHex(el.stroke), opacity: el.opacity, lineCap: LineCapStyle.Round };
          page.drawLine({ start, end, ...lineOpts });
          if (el.kind === "arrow") {
            const ang = Math.atan2(end.y - start.y, end.x - start.x);
            const len = Math.max(8, 4 * el.strokeWidth);
            for (const dir of [-1, 1]) {
              page.drawLine({
                start: end,
                end: { x: end.x - len * Math.cos(ang + 0.45 * dir), y: end.y - len * Math.sin(ang + 0.45 * dir) },
                ...lineOpts,
              });
            }
          }
          break;
        }
        case "ink": {
          if (el.points.length < 2) break;
          const path = el.points.map(([px, py], idx) => `${idx ? "L" : "M"}${px.toFixed(2)} ${py.toFixed(2)}`).join(" ");
          page.drawSvgPath(path, {
            x: pCtx.x0,
            y: pCtx.y0 + pCtx.height,
            borderColor: rgbFromHex(el.color),
            borderWidth: el.width,
            borderOpacity: el.highlighter ? Math.min(el.opacity, 0.45) : el.opacity,
            borderLineCap: LineCapStyle.Round,
            blendMode: el.highlighter ? BlendMode.Multiply : undefined,
          });
          break;
        }
        case "highlight":
          page.drawRectangle({
            ...pageToPdfCoord(pCtx, el.x, el.y + el.h),
            width: el.w,
            height: el.h,
            color: rgbFromHex(el.color),
            opacity: Math.min(el.opacity, 0.45),
            blendMode: BlendMode.Multiply,
          });
          break;
        case "underline":
        case "strike": {
          const yPos = el.kind === "underline" ? el.y + el.h : el.y + el.h / 2;
          page.drawLine({
            start: pageToPdfCoord(pCtx, el.x, yPos),
            end: pageToPdfCoord(pCtx, el.x + el.w, yPos),
            thickness: Math.max(1, el.h / 12),
            color: rgbFromHex(el.color),
            opacity: el.opacity,
          });
          break;
        }
        case "note":
        case "link": {
          const bl = pageToPdfCoord(pCtx, el.x, el.y + el.h);
          const tr = pageToPdfCoord(pCtx, el.x + el.w, el.y);
          const rect = [bl.x, bl.y, tr.x, tr.y];
          if (el.kind === "link" && !/^(https?:|mailto:)/i.test(el.url)) {
            warnings.add("A link with an unsupported address was skipped (only http, https and mailto).");
            break;
          }
          const annot =
            el.kind === "note"
              ? out.context.obj({
                  Type: "Annot",
                  Subtype: "Text",
                  Rect: rect,
                  Contents: PDFString.of(el.text),
                  Name: "Comment",
                  C: hexToRgb(el.color),
                  T: PDFString.of("Everything Kit"),
                  F: 4,
                })
              : out.context.obj({
                  Type: "Annot",
                  Subtype: "Link",
                  Rect: rect,
                  Border: [0, 0, 0],
                  F: 4,
                  A: { Type: "Action", S: "URI", URI: PDFString.of(el.url) },
                });
          page.node.addAnnot(out.context.register(annot));
          break;
        }
      }
    }

    if (spec.redactions.length && !rast) {
      for (const r of spec.redactions) {
        page.drawRectangle({
          ...pageToPdfCoord(pCtx, r.x, r.y + r.h),
          width: r.w,
          height: r.h,
          color: rgbFromHex(r.fill ?? "#000000"),
        });
      }
    }

    const { top, right, bottom, left } = spec.crop;
    if (top || right || bottom || left) {
      page.setCropBox(crop.x + left, crop.y + bottom, Math.max(1, crop.width - left - right), Math.max(1, crop.height - top - bottom));
    }

    if (state.settings.margins > 0) {
      const m = state.settings.margins;
      const mb = page.getMediaBox();
      const cb = page.getCropBox();
      page.setMediaBox(mb.x - m, mb.y - m, mb.width + 2 * m, mb.height + 2 * m);
      page.setCropBox(cb.x - m, cb.y - m, cb.width + 2 * m, cb.height + 2 * m);
    }

    if (state.settings.background) {
      const mb = page.getMediaBox();
      const bgStream = out.context.contentStream([
        pushGraphicsState(),
        setFillingColor(rgbFromHex(state.settings.background)),
        rectangle(mb.x, mb.y, mb.width, mb.height),
        fill(),
        popGraphicsState(),
      ]);
      const bgRef = out.context.register(bgStream);
      const existing = page.node.Contents();
      const arr = PDFArray.withContext(out.context);
      arr.push(bgRef);
      if (existing instanceof PDFArray) {
        for (let i = 0; i < existing.size(); i++) arr.push(existing.get(i));
      } else if (existing) {
        const raw = page.node.get(PDFName.of("Contents"));
        if (raw) arr.push(raw);
      }
      page.node.set(PDFName.of("Contents"), arr);
    }
  }

  const finalPages = out.getPages();
  for (let i = 0; i < finalPages.length; i++) {
    const p = finalPages[i];
    const cb = p.getCropBox();
    const rot = p.getRotation().angle % 360;
    const q = ((rot / 90) % 4 + 4) % 4;
    const dw = q % 2 ? cb.height : cb.width;
    const dh = q % 2 ? cb.width : cb.height;
    const mapCoord = (vx: number, vy: number) => {
      const mx = [vx, vy, dw - vx, dh - vy][q];
      const my = [vy, dw - vx, dh - vy, vx][q];
      return { x: cb.x + mx, y: cb.y + cb.height - my };
    };
    const hf = await getFont("helvetica", false, false);
    const drawBand = (cfg: { size: number; color: string; align: "left" | "center" | "right" }, isTop: boolean, txt: string) => {
      const safe = cleanText(hf, txt);
      const tw = measureGlyphWidth(hf, safe, cfg.size);
      const vx = cfg.align === "left" ? 28 : cfg.align === "right" ? dw - 28 - tw : (dw - tw) / 2;
      const vy = isTop ? 28 + cfg.size : dh - 28;
      p.drawText(safe, { ...mapCoord(vx, vy), size: cfg.size, font: hf, color: rgbFromHex(cfg.color), rotate: degrees(rot) });
    };
    const fmtNums = (t: string, n: number, tot: number) => t.replaceAll("{n}", String(n)).replaceAll("{total}", String(tot));
    if (s.header.enabled && s.header.text) drawBand(s.header, true, fmtNums(s.header.text, i + 1, finalPages.length));
    if (s.footer.enabled && s.footer.text) drawBand(s.footer, false, fmtNums(s.footer.text, i + 1, finalPages.length));
    if (s.pageNumbers.enabled) {
      drawBand(
        s.pageNumbers,
        s.pageNumbers.position === "top",
        fmtNums(s.pageNumbers.text, i + 1 + s.pageNumbers.start - 1, finalPages.length + s.pageNumbers.start - 1)
      );
    }
    if (s.watermark.enabled && s.watermark.text) {
      const bf = await getFont("helvetica", true, false);
      const wmText = cleanText(bf, s.watermark.text);
      const wmW = measureGlyphWidth(bf, wmText, s.watermark.size);
      const rad = (s.watermark.angle * Math.PI) / 180;
      const vx = dw / 2 - (Math.cos(rad) * wmW) / 2;
      const vy = dh / 2 + (Math.sin(rad) * wmW) / 2;
      p.drawText(wmText, {
        ...mapCoord(vx, vy),
        size: s.watermark.size,
        font: bf,
        color: rgbFromHex(s.watermark.color),
        opacity: s.watermark.opacity,
        rotate: degrees(rot + s.watermark.angle),
      });
    }
    if (s.border.enabled) {
      const ins = s.border.inset;
      p.drawRectangle({
        x: cb.x + ins,
        y: cb.y + ins,
        width: cb.width - 2 * ins,
        height: cb.height - 2 * ins,
        borderColor: rgbFromHex(s.border.color),
        borderWidth: s.border.width,
      });
    }
  }

  if (s.sanitizeMetadata) {
    out.context.trailerInfo.Info = out.context.register(out.context.obj({}));
    out.catalog.delete(PDFName.of("Metadata"));
    out.catalog.delete(PDFName.of("OpenAction"));
    out.catalog.delete(PDFName.of("Names"));
    out.catalog.delete(PDFName.of("PieceInfo"));
  }
  const md = state.metadata;
  if (md.title) out.setTitle(md.title);
  if (md.author) out.setAuthor(md.author);
  if (md.subject) out.setSubject(md.subject);
  if (md.keywords) {
    out.setKeywords(
      md.keywords
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean)
    );
  }
  out.setProducer("Everything Kit PDF Editor (local, in-browser)");

  const outBytes = await out.save({ useObjectStreams: true });
  if ((await PDFDocument.load(outBytes, { updateMetadata: false })).getPageCount() !== targetPages.length) {
    throw new Error("Export validation failed (page count mismatch).");
  }
  return { bytes: outBytes, pageCount: targetPages.length, warnings: [...warnings] };
}
