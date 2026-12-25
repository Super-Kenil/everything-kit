import { useState } from "react";
import { degrees, PageSizes, PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, rgb, StandardFonts } from "@cantoo/pdf-lib";
import { unzipSync, unzlibSync } from "fflate";
import { One } from "one";
import * as UI from "one/ui";
import {
  formatByteSize,
  pickImages,
  pickMultipleDocuments,
  pickSingleDocument,
  readPickedFileBytes,
  shareFileUri,
  writeTempBinaryFile,
  type PickedFileInfo,
} from "@/lib/mobile/files";
import { parseRanges } from "@/lib/pdf/ranges";
import {
  ActionButton,
  ErrorBanner,
  FieldBlock,
  ResultBox,
  SegmentedChips,
  SliderRow,
  StatGrid,
  ToolCard,
  uiStyles,
} from "../MobileToolParts";

const toWinAnsi = (text: string) =>
  text
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[—–]/g, "-")
    .replace(/[^\x20-\x7e\xa0-\xff\n]/g, " ");

function wrapLines(text: string, maxChars = 84): string[] {
  const out: string[] = [];
  for (const para of toWinAnsi(text).replace(/\r\n?/g, "\n").split("\n")) {
    if (!para.trim()) {
      out.push("");
      continue;
    }
    const words = para.split(/\s+/);
    let cur = "";
    for (const w of words) {
      if ((cur ? cur.length + 1 + w.length : w.length) <= maxChars) {
        cur = cur ? `${cur} ${w}` : w;
      } else {
        if (cur) out.push(cur);
        cur = w.length > maxChars ? w.slice(0, maxChars) : w;
      }
    }
    if (cur) out.push(cur);
  }
  return out.length ? out : [""];
}

async function saveSharePrintPdf(filename: string, bytes: Uint8Array, printDirect = false): Promise<{ uri: string; size: number }> {
  const uri = await writeTempBinaryFile(filename, bytes);
  if (printDirect) await One.Print.printPdf(uri, filename);
  else await shareFileUri(uri);
  return { uri, size: bytes.byteLength };
}

function extractXmlTextRuns(xml: string): string {
  return xml
    .replace(/<\/(?:w:p|a:p|p|tr)>/gi, "\n")
    .replace(/<(?:w:tab|a:br|w:br)[^>]*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function extractPdfRawText(doc: PDFDocument): string {
  const chunks: string[] = [];
  const pages = doc.getPages();
  pages.forEach((p, idx) => {
    const contents = p.node.Contents();
    if (!contents) return;
    const refs = contents instanceof PDFArray ? contents.asArray() : [contents];
    const pageTexts: string[] = [];
    for (const ref of refs) {
      const obj = doc.context.lookup(ref);
      if (!(obj instanceof PDFRawStream)) continue;
      let bytes = obj.contents;
      const filter = obj.dict.get(PDFName.of("Filter"));
      if (filter && String(filter).includes("FlateDecode")) {
        try {
          bytes = unzlibSync(bytes);
        } catch {
          /* leave uncompressed */
        }
      }
      const raw = new TextDecoder("latin1").decode(bytes);
      for (const m of raw.matchAll(/\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*T[jJ]/g)) {
        pageTexts.push(m[1].replace(/\\([()\\])/g, "$1").replace(/\\n/g, "\n"));
      }
      for (const arr of raw.matchAll(/\[([^\]]+)\]\s*TJ/g)) {
        const inner = [...arr[1].matchAll(/\(([^()\\]*(?:\\.[^()\\]*)*)\)/g)].map((x) => x[1].replace(/\\([()\\])/g, "$1")).join("");
        if (inner) pageTexts.push(inner);
      }
    }
    if (pageTexts.length) chunks.push(`--- Page ${idx + 1} ---\n${pageTexts.join(" ").replace(/\s+/g, " ").trim()}`);
  });
  return chunks.join("\n\n");
}

function PdfMergeMobile() {
  const [files, setFiles] = useState<(PickedFileInfo & { pages?: number })[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [outUri, setOutUri] = useState<string | null>(null);

  const addPdfs = async () => {
    setError(null);
    const picked = await pickMultipleDocuments(["application/pdf"]);
    if (!picked.length) return;
    setBusy(true);
    try {
      const enriched = await Promise.all(
        picked.map(async (f) => {
          try {
            const bytes = await readPickedFileBytes(f.uri);
            const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
            return { ...f, pages: doc.getPageCount() };
          } catch {
            return f;
          }
        }),
      );
      setFiles((prev) => [...prev, ...enriched]);
    } finally {
      setBusy(false);
    }
  };

  const mergeAll = async () => {
    if (files.length < 2) {
      setError("Pick at least 2 PDF files to merge.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const out = await PDFDocument.create();
      for (const f of files) {
        const bytes = await readPickedFileBytes(f.uri);
        const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
        const copied = await out.copyPages(src, src.getPageIndices());
        for (const p of copied) out.addPage(p);
      }
      const saved = await out.save({ useObjectStreams: true });
      const res = await saveSharePrintPdf("merged.pdf", saved);
      setOutUri(res.uri);
      setStatus(`Merged ${files.length} files (${out.getPageCount()} pages, ${formatByteSize(res.size)})`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to merge PDFs");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolCard
      title="Merge PDFs"
      right={<ActionButton label="Add PDFs" primary onPress={() => void addPdfs()} disabled={busy} />}
    >
      {files.length === 0 ? (
        <span style={uiStyles.label}>Pick 2 or more PDF files from your phone to combine in order.</span>
      ) : (
        <div style={uiStyles.subCard}>
          {files.map((f, idx) => (
            <div key={`${f.uri}-${idx}`} style={uiStyles.between}>
              <span style={uiStyles.body}>
                {idx + 1}. {f.name} ({f.pages ?? "?"}p · {formatByteSize(f.size)})
              </span>
              <ActionButton label="Remove" onPress={() => setFiles((prev) => prev.filter((_, i) => i !== idx))} />
            </div>
          ))}
        </div>
      )}
      <div style={uiStyles.row}>
        <ActionButton label={busy ? "Merging..." : "Merge & Share"} primary disabled={busy || files.length < 2} onPress={() => void mergeAll()} />
        {outUri ? <ActionButton label="Print PDF" onPress={() => void One.Print.printPdf(outUri, "merged.pdf")} /> : null}
        {files.length > 0 && <ActionButton label="Clear" onPress={() => { setFiles([]); setOutUri(null); setStatus(""); }} />}
      </div>
      {status ? <span style={uiStyles.label}>{status}</span> : null}
      <ErrorBanner message={error} />
    </ToolCard>
  );
}

function ImagesToPdfMobile() {
  const [images, setImages] = useState<PickedFileInfo[]>([]);
  const [pageSize, setPageSize] = useState<"fit" | "a4" | "letter">("a4");
  const [margin, setMargin] = useState(24);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [outUri, setOutUri] = useState<string | null>(null);

  const pick = async () => {
    setError(null);
    const picked = await pickImages(true);
    if (picked.length) setImages((prev) => [...prev, ...picked]);
  };

  const buildPdf = async () => {
    if (!images.length) return;
    setBusy(true);
    setError(null);
    try {
      const pdf = await PDFDocument.create();
      for (const img of images) {
        const transformed = await One.ImageManipulator.transform(img.uri, { format: "jpeg", quality: 0.92 });
        const bytes = await readPickedFileBytes(transformed.uri);
        const embedded = await pdf.embedJpg(bytes);
        const iw = embedded.width;
        const ih = embedded.height;
        const dims: [number, number] =
          pageSize === "fit"
            ? [iw + margin * 2, ih + margin * 2]
            : pageSize === "letter"
              ? PageSizes.Letter
              : PageSizes.A4;
        const page = pdf.addPage(dims);
        const availW = Math.max(10, dims[0] - margin * 2);
        const availH = Math.max(10, dims[1] - margin * 2);
        const scale = Math.min(availW / iw, availH / ih);
        const dw = iw * scale;
        const dh = ih * scale;
        page.drawImage(embedded, {
          x: (dims[0] - dw) / 2,
          y: (dims[1] - dh) / 2,
          width: dw,
          height: dh,
        });
      }
      const bytes = await pdf.save({ useObjectStreams: true });
      const res = await saveSharePrintPdf("images.pdf", bytes);
      setOutUri(res.uri);
      setStatus(`Created ${pdf.getPageCount()}-page PDF (${formatByteSize(res.size)})`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to build PDF");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolCard title="Images to PDF" right={<ActionButton label="Pick Images" primary onPress={() => void pick()} />}>
      <SegmentedChips
        options={[
          { id: "a4", label: "A4" },
          { id: "letter", label: "US Letter" },
          { id: "fit", label: "Fit Image" },
        ]}
        value={pageSize}
        onChange={setPageSize}
      />
      <SliderRow label="Page margin (pt)" value={margin} min={0} max={72} step={4} onChange={setMargin} />
      {images.length > 0 && (
        <span style={uiStyles.body}>{images.length} image(s) queued: {images.map((i) => i.name).join(", ")}</span>
      )}
      <div style={uiStyles.row}>
        <ActionButton label={busy ? "Creating..." : "Create & Share PDF"} primary disabled={busy || !images.length} onPress={() => void buildPdf()} />
        {outUri ? <ActionButton label="Print PDF" onPress={() => void One.Print.printPdf(outUri, "images.pdf")} /> : null}
        {images.length > 0 && <ActionButton label="Clear" onPress={() => { setImages([]); setOutUri(null); }} />}
      </div>
      {status ? <span style={uiStyles.label}>{status}</span> : null}
      <ErrorBanner message={error} />
    </ToolCard>
  );
}

function TextToPdfMobile({ slug }: { slug: string }) {
  const [content, setContent] = useState(
    slug === "html-to-pdf"
      ? "<h1>Invoice Summary</h1><p>Generated on-device on Android without uploading data.</p>"
      : slug === "markdown-to-pdf"
        ? "# Project Notes\n\nEverything runs **100% on-device** inside Everything Kit.\n\n- Zero server roundtrips\n- Native PDF export"
        : "Everything Kit\n\nWrite or paste plain text here to export a multi-page printable PDF directly on your device.",
  );
  const [fontSize, setFontSize] = useState(12);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outUri, setOutUri] = useState<string | null>(null);

  const exportPdf = async () => {
    setBusy(true);
    setError(null);
    try {
      const cleanText =
        slug === "html-to-pdf"
          ? content.replace(/<\/(p|div|li|br|h\d)\b[^>]*>/gi, "\n").replace(/<[^>]+>/g, "").replace(/\n{3,}/g, "\n\n")
          : slug === "markdown-to-pdf"
            ? content.replace(/^#{1,6}\s+/gm, "").replace(/\*\*(.*?)\*\*/g, "$1").replace(/`(.*?)`/g, "$1")
            : content;
      const lines = wrapLines(cleanText, Math.max(40, Math.round(520 / (fontSize * 0.55))));
      const pdf = await PDFDocument.create();
      const font = await pdf.embedFont(StandardFonts.Helvetica);
      const lineHeight = fontSize * 1.45;
      const [pw, ph] = PageSizes.A4;
      const margin = 48;
      let page = pdf.addPage([pw, ph]);
      let y = ph - margin - fontSize;
      for (const line of lines) {
        if (y < margin) {
          page = pdf.addPage([pw, ph]);
          y = ph - margin - fontSize;
        }
        if (line) page.drawText(line, { x: margin, y, size: fontSize, font, color: rgb(0.1, 0.1, 0.12) });
        y -= lineHeight;
      }
      const bytes = await pdf.save({ useObjectStreams: true });
      const res = await saveSharePrintPdf("document.pdf", bytes);
      setOutUri(res.uri);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to generate PDF");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolCard title={slug.replace(/-/g, " ").toUpperCase()}>
      <UI.TextArea value={content} onValueChange={setContent} rows={7} style={uiStyles.textArea} />
      <SliderRow label="Font size (pt)" value={fontSize} min={9} max={20} onChange={setFontSize} />
      <div style={uiStyles.row}>
        <ActionButton label={busy ? "Building..." : "Export & Share PDF"} primary disabled={busy} onPress={() => void exportPdf()} />
        {outUri ? <ActionButton label="Print" onPress={() => void One.Print.printPdf(outUri, "document.pdf")} /> : null}
      </div>
      <ErrorBanner message={error} />
    </ToolCard>
  );
}

function PdfSingleDocOpsMobile({ slug }: { slug: string }) {
  const [file, setFile] = useState<PickedFileInfo | null>(null);
  const [secondFile, setSecondFile] = useState<PickedFileInfo | null>(null);
  const [infoText, setInfoText] = useState("");
  const [rangeStr, setRangeStr] = useState(slug === "pdf-extract-odd-even" ? "odd" : "1-3");
  const [rotateDeg, setRotateDeg] = useState("90");
  const [stampText, setStampText] = useState(slug === "pdf-watermark" ? "CONFIDENTIAL" : slug === "pdf-add-date" ? new Date().toISOString().slice(0, 10) : "Page {n} of {total}");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultMsg, setResultMsg] = useState("");
  const [outUri, setOutUri] = useState<string | null>(null);

  const inspectFile = async (picked: PickedFileInfo) => {
    const bytes = await readPickedFileBytes(picked.uri);
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    const count = doc.getPageCount();
    const pages = doc.getPages();
    const dimsSummary = pages
      .slice(0, 10)
      .map((p, i) => {
        const { width, height } = p.getSize();
        return `P${i + 1}: ${Math.round(width)}×${Math.round(height)} pt (${(width / 72).toFixed(1)}×${(height / 72).toFixed(1)} in) rot=${p.getRotation().angle}°`;
      })
      .join("\n");
    const report =
      `File: ${picked.name}\nSize: ${formatByteSize(bytes.byteLength)}\nPages: ${count}\n` +
      `Title: ${doc.getTitle() || "(none)"}\nAuthor: ${doc.getAuthor() || "(none)"}\nSubject: ${doc.getSubject() || "(none)"}\n` +
      `Creator: ${doc.getCreator() || "(none)"}\nProducer: ${doc.getProducer() || "(none)"}\n` +
      `\nPage dimensions:\n${dimsSummary}${count > 10 ? `\n... +${count - 10} more pages` : ""}`;
    setInfoText(report);
    if (count > 0 && rangeStr === "1-3") setRangeStr(`1-${Math.min(3, count)}`);
  };

  const pickPdf = async (secondary = false) => {
    setError(null);
    const picked = await pickSingleDocument(["application/pdf"]);
    if (!picked) return;
    if (secondary) {
      setSecondFile(picked);
      return;
    }
    setFile(picked);
    setOutUri(null);
    setResultMsg("");
    try {
      await inspectFile(picked);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to inspect PDF");
    }
  };

  const isInspectOnly =
    slug === "pdf-inspector" ||
    slug === "pdf-size-analyzer" ||
    slug === "pdf-structure" ||
    slug === "pdf-page-counter" ||
    slug === "pdf-page-dimensions" ||
    slug === "pdf-version" ||
    slug === "pdf-fonts" ||
    slug === "pdf-attachments" ||
    slug === "pdf-color-space";

  const runTransform = async () => {
    if (!file) {
      setError("Pick a PDF file first.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const bytes = await readPickedFileBytes(file.uri);
      const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
      const total = src.getPageCount();
      let outBytes: Uint8Array;

      if (slug === "pdf-split" || slug === "pdf-extract" || slug === "pdf-extract-odd-even" || slug === "pdf-delete-pages" || slug === "pdf-delete-blank" || slug === "pdf-reorder" || slug === "pdf-reverse" || slug === "pdf-duplicate" || slug === "pdf-organizer") {
        const out = await PDFDocument.create();
        let indices: number[];
        if (slug === "pdf-reverse") {
          indices = Array.from({ length: total }, (_, i) => total - 1 - i);
        } else if (slug === "pdf-delete-pages" || slug === "pdf-delete-blank") {
          const drop = new Set(parseRanges(rangeStr, total).flat());
          indices = Array.from({ length: total }, (_, i) => i).filter((i) => !drop.has(i));
        } else if (slug === "pdf-duplicate") {
          indices = parseRanges(rangeStr || `1-${total}`, total).flat().flatMap((i) => [i, i]);
        } else {
          indices = parseRanges(rangeStr, total).flat();
        }
        if (!indices.length) throw new Error("Resulting PDF has 0 pages.");
        const copied = await out.copyPages(src, indices);
        for (const p of copied) out.addPage(p);
        outBytes = await out.save({ useObjectStreams: true });
      } else if (slug === "pdf-interleave") {
        if (!secondFile) throw new Error("Pick a second PDF file to interleave pages.");
        const srcB = await PDFDocument.load(await readPickedFileBytes(secondFile.uri), { ignoreEncryption: true });
        const out = await PDFDocument.create();
        const maxLen = Math.max(src.getPageCount(), srcB.getPageCount());
        for (let i = 0; i < maxLen; i++) {
          if (i < src.getPageCount()) {
            const [p] = await out.copyPages(src, [i]);
            out.addPage(p);
          }
          if (i < srcB.getPageCount()) {
            const [p] = await out.copyPages(srcB, [i]);
            out.addPage(p);
          }
        }
        outBytes = await out.save({ useObjectStreams: true });
      } else if (slug === "pdf-rotate") {
        const deg = Number(rotateDeg) || 90;
        const targetIdx = rangeStr.trim() ? new Set(parseRanges(rangeStr, total).flat()) : null;
        src.getPages().forEach((p, idx) => {
          if (!targetIdx || targetIdx.has(idx)) p.setRotation(degrees((p.getRotation().angle + deg) % 360));
        });
        outBytes = await src.save({ useObjectStreams: true });
      } else if (slug === "pdf-remove-metadata") {
        src.setTitle("");
        src.setAuthor("");
        src.setSubject("");
        src.setKeywords([]);
        src.setProducer("");
        src.setCreator("");
        outBytes = await src.save({ useObjectStreams: true });
      } else if (slug === "pdf-flatten") {
        try {
          src.getForm().flatten();
        } catch {
          /* document may not contain AcroForm fields */
        }
        outBytes = await src.save({ useObjectStreams: true });
      } else if (slug === "pdf-crop" || slug === "pdf-margins" || slug === "pdf-resize") {
        const marginPt = Number(rotateDeg) || 36;
        for (const p of src.getPages()) {
          const { width, height } = p.getSize();
          if (slug === "pdf-crop") {
            p.setCropBox(marginPt, marginPt, Math.max(50, width - marginPt * 2), Math.max(50, height - marginPt * 2));
          } else if (slug === "pdf-resize") {
            const [aw, ah] = PageSizes.A4;
            const scale = Math.min(aw / width, ah / height);
            p.setSize(aw, ah);
            p.scaleContent(scale, scale);
          } else {
            p.setSize(width + marginPt * 2, height + marginPt * 2);
            p.translateContent(marginPt, marginPt);
          }
        }
        outBytes = await src.save({ useObjectStreams: true });
      } else if (slug === "pdf-n-up" || slug === "pdf-booklet") {
        const out = await PDFDocument.create();
        const [aw, ah] = PageSizes.A4;
        const order =
          slug === "pdf-booklet"
            ? (() => {
                const padded = Math.ceil(total / 4) * 4;
                const seq: number[] = [];
                for (let i = 0; i < padded / 2; i += 2) {
                  seq.push(padded - 1 - i, i, i + 1, padded - 2 - i);
                }
                return seq;
              })()
            : Array.from({ length: total }, (_, i) => i);
        for (let i = 0; i < order.length; i += 2) {
          const sheet = out.addPage([ah, aw]); // landscape 2-up
          for (let slot = 0; slot < 2; slot++) {
            const pIdx = order[i + slot];
            if (pIdx === undefined || pIdx < 0 || pIdx >= total) continue;
            const emb = await out.embedPage(src.getPage(pIdx));
            const halfW = ah / 2 - 24;
            const maxH = aw - 24;
            const sc = Math.min(halfW / emb.width, maxH / emb.height);
            sheet.drawPage(emb, {
              x: slot * (ah / 2) + (ah / 2 - emb.width * sc) / 2,
              y: (aw - emb.height * sc) / 2,
              xScale: sc,
              yScale: sc,
            });
          }
        }
        outBytes = await out.save({ useObjectStreams: true });
      } else if (slug === "pdf-watermark" || slug === "pdf-page-numbers" || slug === "pdf-header-footer" || slug === "pdf-add-date" || slug === "pdf-bates") {
        const font = await src.embedFont(StandardFonts.HelveticaBold);
        src.getPages().forEach((p, idx) => {
          const { width, height } = p.getSize();
          if (slug === "pdf-watermark") {
            const txt = toWinAnsi(stampText || "CONFIDENTIAL");
            p.drawText(txt, {
              x: width * 0.18,
              y: height * 0.45,
              size: 42,
              font,
              color: rgb(0.55, 0.55, 0.6),
              opacity: 0.25,
              rotate: degrees(35),
            });
          } else {
            const label =
              slug === "pdf-bates"
                ? `${stampText.replace(/\{n\}/g, "") || "DOC-"}${String(idx + 1).padStart(6, "0")}`
                : toWinAnsi(stampText.replace(/\{n\}/g, String(idx + 1)).replace(/\{total\}/g, String(total)));
            p.drawText(label, { x: width / 2 - label.length * 3, y: 20, size: 10, font, color: rgb(0.25, 0.25, 0.3) });
          }
        });
        outBytes = await src.save({ useObjectStreams: true });
      } else {
        // pdf-compress (object stream re-pack)
        outBytes = await src.save({ useObjectStreams: true });
      }

      const res = await saveSharePrintPdf(`output-${file.name}`, outBytes);
      setOutUri(res.uri);
      setResultMsg(`Saved & ready: ${formatByteSize(res.size)} (was ${formatByteSize(bytes.byteLength)})`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "PDF operation failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolCard
      title={`PDF: ${slug.replace(/^pdf-/, "").replace(/-/g, " ").toUpperCase()}`}
      right={<ActionButton label={file ? "Change PDF" : "Pick PDF"} primary onPress={() => void pickPdf(false)} />}
    >
      {slug === "pdf-interleave" && (
        <ActionButton label={secondFile ? `2nd PDF: ${secondFile.name}` : "Pick 2nd PDF"} onPress={() => void pickPdf(true)} />
      )}
      {file && !isInspectOnly && (
        <div style={uiStyles.subCard}>
          {(slug === "pdf-split" || slug === "pdf-extract" || slug === "pdf-extract-odd-even" || slug === "pdf-delete-pages" || slug === "pdf-reorder" || slug === "pdf-duplicate" || slug === "pdf-organizer" || slug === "pdf-rotate") && (
            <FieldBlock label="Page range (e.g. 1-3, 5, odd, even)">
              <UI.Input value={rangeStr} onValueChange={setRangeStr} style={uiStyles.input} />
            </FieldBlock>
          )}
          {slug === "pdf-rotate" && (
            <SegmentedChips options={[{ id: "90", label: "90° CW" }, { id: "180", label: "180°" }, { id: "270", label: "90° CCW" }]} value={rotateDeg} onChange={setRotateDeg} />
          )}
          {(slug === "pdf-crop" || slug === "pdf-margins") && (
            <FieldBlock label="Points (72 pt = 1 inch)">
              <UI.Input value={rotateDeg} onValueChange={setRotateDeg} inputMode="numeric" style={uiStyles.input} />
            </FieldBlock>
          )}
          {(slug === "pdf-watermark" || slug === "pdf-page-numbers" || slug === "pdf-header-footer" || slug === "pdf-add-date" || slug === "pdf-bates") && (
            <FieldBlock label="Stamp text (supports {n} / {total})">
              <UI.Input value={stampText} onValueChange={setStampText} style={uiStyles.input} />
            </FieldBlock>
          )}
          <div style={uiStyles.row}>
            <ActionButton label={busy ? "Processing..." : "Process & Share"} primary disabled={busy} onPress={() => void runTransform()} />
            {outUri ? <ActionButton label="Print PDF" onPress={() => void One.Print.printPdf(outUri, file.name)} /> : null}
          </div>
        </div>
      )}
      {infoText ? <ResultBox label="PDF Inspection" value={infoText} mono /> : null}
      {resultMsg ? <span style={uiStyles.label}>{resultMsg}</span> : null}
      <ErrorBanner message={error} />
    </ToolCard>
  );
}

function PdfSecurityOfficeMobile({ slug }: { slug: string }) {
  const [file, setFile] = useState<PickedFileInfo | null>(null);
  const [secondFile, setSecondFile] = useState<PickedFileInfo | null>(null);
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [report, setReport] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pickMain = async (secondary = false) => {
    setError(null);
    const mime =
      slug === "docx-to-pdf"
        ? ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", "*/*"]
        : ["application/pdf"];
    const picked = await pickSingleDocument(mime);
    if (!picked) return;
    if (secondary) {
      setSecondFile(picked);
      return;
    }
    setFile(picked);
    setReport("");
  };

  const runAction = async () => {
    if (!file) {
      setError("Pick a file first.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const bytes = await readPickedFileBytes(file.uri);
      if (slug === "docx-to-pdf") {
        const entries = unzipSync(bytes);
        const xmlParts = Object.entries(entries)
          .filter(([k]) => k === "word/document.xml")
          .map(([, buf]) => extractXmlTextRuns(new TextDecoder().decode(buf)));
        if (!xmlParts.length) throw new Error("No Word XML content found.");
        const lines = wrapLines(xmlParts.join("\n\n"), 82);
        const pdf = await PDFDocument.create();
        const font = await pdf.embedFont(StandardFonts.Helvetica);
        const [pw, ph] = PageSizes.A4;
        let page = pdf.addPage([pw, ph]);
        let y = ph - 48;
        for (const l of lines) {
          if (y < 48) {
            page = pdf.addPage([pw, ph]);
            y = ph - 48;
          }
          if (l) page.drawText(l, { x: 44, y, size: 11, font, color: rgb(0.1, 0.1, 0.12) });
          y -= 16;
        }
        const res = await saveSharePrintPdf(`${file.name.replace(/\.[^.]+$/, "")}.pdf`, await pdf.save({ useObjectStreams: true }));
        setReport(`Converted to PDF (${pdf.getPageCount()} pages, ${formatByteSize(res.size)})`);
        return;
      }

      if (slug === "pdf-signature-checker") {
        const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
        const sigs: string[] = [];
        for (const [, obj] of doc.context.enumerateIndirectObjects()) {
          if (obj instanceof PDFDict && String(obj.get(PDFName.of("Type"))) === "/Sig") {
            sigs.push(`Signer: ${obj.get(PDFName.of("Name")) ?? "Unknown"} | SubFilter: ${obj.get(PDFName.of("SubFilter")) ?? "—"} | Reason: ${obj.get(PDFName.of("Reason")) ?? "—"}`);
          }
        }
        setReport(sigs.length ? `Found ${sigs.length} signature dict(s):\n${sigs.join("\n")}` : "No digital /Sig dictionaries found in this PDF.");
        return;
      }

      if (slug === "pdf-compare") {
        if (!secondFile) throw new Error("Pick a 2nd PDF to compare.");
        const [docA, docB] = await Promise.all([
          PDFDocument.load(bytes, { ignoreEncryption: true }),
          PDFDocument.load(await readPickedFileBytes(secondFile.uri), { ignoreEncryption: true }),
        ]);
        const txtA = extractPdfRawText(docA);
        const txtB = extractPdfRawText(docB);
        setReport(
          `A: ${file.name} (${docA.getPageCount()} pages, ${formatByteSize(bytes.byteLength)})\n` +
            `B: ${secondFile.name} (${docB.getPageCount()} pages)\n` +
            `Text streams match: ${txtA === txtB ? "YES" : "NO"}\n\n` +
            `--- Extracted Text A preview ---\n${txtA.slice(0, 1200) || "(Scanned/Vector PDF without plain Tj text operators)"}\n\n--- Extracted Text B preview ---\n${txtB.slice(0, 1200) || "(Scanned/Vector PDF)"}`,
        );
        return;
      }

      if (slug === "pdf-to-text" || slug === "pdf-word-counter" || slug === "pdf-to-html") {
        const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
        const extracted = extractPdfRawText(doc);
        const words = extracted.match(/\S+/g)?.length ?? 0;
        if (slug === "pdf-to-html") {
          const html = `<!doctype html><html><body>${extracted
            .split("\n\n")
            .map((p) => `<p>${p.replace(/</g, "&lt;")}</p>`)
            .join("\n")}</body></html>`;
          setReport(html);
        } else {
          setReport(`Pages: ${doc.getPageCount()} | Extracted words: ${words} | Characters: ${extracted.length}\n\n${extracted || "(No uncompressed ASCII text operators found; document may use custom CMap/vector glyphs)"}`);
        }
        return;
      }

      if (slug === "pdf-images") {
        const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
        let count = 0;
        for (const [, obj] of doc.context.enumerateIndirectObjects()) {
          if (obj instanceof PDFRawStream && String(obj.dict.get(PDFName.of("Subtype"))) === "/Image") {
            count++;
            if (String(obj.dict.get(PDFName.of("Filter"))).includes("DCTDecode")) {
              const imgUri = await writeTempBinaryFile(`pdf-img-${count}.jpg`, obj.contents);
              await shareFileUri(imgUri);
              setReport(`Extracted JPEG image #${count} (${formatByteSize(obj.contents.byteLength)})`);
              return;
            }
          }
        }
        setReport(`Found ${count} XObject image stream(s) in PDF structure.`);
        return;
      }

      if (slug === "pdf-unlock") {
        const doc = await PDFDocument.load(bytes, password ? { password } : { ignoreEncryption: true });
        const clean = await PDFDocument.create();
        const copied = await clean.copyPages(doc, doc.getPageIndices());
        copied.forEach((p) => clean.addPage(p));
        const res = await saveSharePrintPdf(`unlocked-${file.name}`, await clean.save({ useObjectStreams: true }));
        setReport(`Unlocked & saved copy (${formatByteSize(res.size)})`);
        return;
      }

      const doc = await PDFDocument.load(bytes, password ? { password } : { ignoreEncryption: true });
      const pass = slug === "pdf-change-password" ? newPassword || password : password;
      if (!pass && slug !== "pdf-restrict") throw new Error("Enter a password.");
      doc.encrypt({
        userPassword: slug === "pdf-restrict" ? "" : pass,
        ownerPassword: newPassword || pass || "owner-secret",
        permissions:
          slug === "pdf-restrict"
            ? { printing: "lowResolution", copying: false, modifying: false, annotating: false, documentAssembly: false }
            : { printing: "highResolution", copying: true, modifying: true },
        algorithm: "AES-256",
      });
      const res = await saveSharePrintPdf(`protected-${file.name}`, await doc.save({ useObjectStreams: false }));
      setReport(`Encrypted (AES-256) & shared (${formatByteSize(res.size)})`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Operation failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolCard
      title={slug.replace(/-/g, " ").toUpperCase()}
      right={<ActionButton label={file ? "Change File" : "Pick File"} primary onPress={() => void pickMain(false)} />}
    >
      {slug === "pdf-compare" && (
        <ActionButton label={secondFile ? `2nd PDF: ${secondFile.name}` : "Pick 2nd PDF"} onPress={() => void pickMain(true)} />
      )}
      {(slug === "pdf-unlock" || slug === "pdf-protect" || slug === "pdf-change-password" || slug === "pdf-restrict") && (
        <>
          <FieldBlock label={slug === "pdf-unlock" || slug === "pdf-change-password" ? "Current password" : "Password"}>
            <UI.Input value={password} onValueChange={setPassword} type="password" style={uiStyles.input} />
          </FieldBlock>
          {(slug === "pdf-change-password" || slug === "pdf-restrict") && (
            <FieldBlock label={slug === "pdf-change-password" ? "New password" : "Owner password"}>
              <UI.Input value={newPassword} onValueChange={setNewPassword} type="password" style={uiStyles.input} />
            </FieldBlock>
          )}
        </>
      )}
      <ActionButton label={busy ? "Running..." : "Run & Share / Inspect"} primary disabled={busy || !file} onPress={() => void runAction()} />
      {report ? <ResultBox label="Result" value={report} mono /> : null}
      <ErrorBanner message={error} />
    </ToolCard>
  );
}

export const NATIVE_PDF_SLUGS = new Set([
  "pdf-merge",
  "images-to-pdf",
  "text-to-pdf",
  "markdown-to-pdf",
  "html-to-pdf",
  "pdf-split",
  "pdf-extract",
  "pdf-extract-odd-even",
  "pdf-delete-pages",
  "pdf-reorder",
  "pdf-rotate",
  "pdf-duplicate",
  "pdf-reverse",
  "pdf-organizer",
  "pdf-delete-blank",
  "pdf-watermark",
  "pdf-page-numbers",
  "pdf-header-footer",
  "pdf-add-date",
  "pdf-bates",
  "pdf-crop",
  "pdf-resize",
  "pdf-margins",
  "pdf-n-up",
  "pdf-booklet",
  "pdf-interleave",
  "pdf-remove-metadata",
  "pdf-inspector",
  "pdf-size-analyzer",
  "pdf-structure",
  "pdf-page-counter",
  "pdf-page-dimensions",
  "pdf-version",
  "pdf-fonts",
  "pdf-attachments",
  "pdf-color-space",
  "pdf-compress",
  "pdf-flatten",
  "pdf-unlock",
  "pdf-protect",
  "pdf-change-password",
  "pdf-restrict",
  "pdf-signature-checker",
  "pdf-compare",
  "pdf-to-text",
  "pdf-word-counter",
  "pdf-to-html",
  "pdf-images",
  "docx-to-pdf",
]);

export function PdfToolsMobile({ slug }: { slug: string }) {
  if (slug === "pdf-merge") return <PdfMergeMobile />;
  if (slug === "images-to-pdf") return <ImagesToPdfMobile />;
  if (slug === "text-to-pdf" || slug === "markdown-to-pdf" || slug === "html-to-pdf") return <TextToPdfMobile slug={slug} />;
  if (
    slug === "pdf-unlock" ||
    slug === "pdf-protect" ||
    slug === "pdf-change-password" ||
    slug === "pdf-restrict" ||
    slug === "pdf-signature-checker" ||
    slug === "pdf-compare" ||
    slug === "pdf-to-text" ||
    slug === "pdf-word-counter" ||
    slug === "pdf-to-html" ||
    slug === "pdf-images" ||
    slug === "docx-to-pdf"
  ) {
    return <PdfSecurityOfficeMobile slug={slug} />;
  }
  return <PdfSingleDocOpsMobile slug={slug} />;
}
