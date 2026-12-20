import { useMemo, useRef, useState, type ComponentRef } from "react";
import { PDFDocument } from "@cantoo/pdf-lib";
import jsQR from "jsqr";
import { One } from "one";
import { Android } from "one/android";
import {
  formatByteSize,
  pickImages,
  pickSingleDocument,
  pickVideos,
  readPickedFileBytes,
  saveImageToGallery,
  shareFileUri,
  writeTempBase64File,
  writeTempBinaryFile,
  writeTempTextFile,
  type PickedFileInfo,
} from "@/lib/mobile/files";
import { buildStudioHtml, detectStudioMode } from "@/lib/mobile/studio-html";
import type { Tool } from "@/lib/registry";
import { bytesToBase64 } from "@/lib/utilities/base64";
import { ErrorBanner, ResultBox, ToolCard, uiStyles } from "./MobileToolParts";
import { extractPdfRawText } from "./tools/PdfToolsMobile";

export function InAppStudio({ tool }: { tool: Tool }) {
  const webRef = useRef<ComponentRef<typeof Android.WebView> | null>(null);
  const [status, setStatus] = useState("Offline in-app studio ready.");
  const [qrResult, setQrResult] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [pickedPdf, setPickedPdf] = useState<PickedFileInfo | null>(null);

  const html = useMemo(() => buildStudioHtml(tool.slug, tool.name), [tool.slug, tool.name]);
  const mode = detectStudioMode(tool.slug);

  const sendFilesToWebView = async (items: PickedFileInfo[]) => {
    const payload = await Promise.all(
      items.map(async (f) => {
        const bytes = await readPickedFileBytes(f.uri);
        const mime = f.mimeType || (f.name.endsWith(".mp4") ? "video/mp4" : "image/png");
        return { name: f.name, mime, dataUrl: `data:${mime};base64,${bytesToBase64(bytes)}` };
      }),
    );
    webRef.current?.evaluateJavaScript(`window.__EK_LOAD__ && window.__EK_LOAD__(${JSON.stringify(payload)});`);
  };

  const handleMessage = async (rawData: string) => {
    try {
      const msg = JSON.parse(rawData) as Record<string, unknown>;
      if (msg.type === "pick-image") {
        const items = await pickImages(Boolean(msg.multiple));
        if (items.length) {
          setStatus(`Loaded ${items.length} image(s) into studio`);
          await sendFilesToWebView(items);
        }
      } else if (msg.type === "pick-file") {
        const item = await pickSingleDocument(typeof msg.accept === "string" ? msg.accept : "*/*");
        if (item) {
          setStatus(`Loaded ${item.name} (${formatByteSize(item.size)})`);
          await sendFilesToWebView([item]);
        }
      } else if (msg.type === "pick-video") {
        const items = await pickVideos(false);
        if (items.length) {
          setStatus(`Loaded video ${items[0].name}`);
          await sendFilesToWebView(items);
        }
      } else if (msg.type === "pick-pdf") {
        const item = await pickSingleDocument(["application/pdf"]);
        if (!item) return;
        setPickedPdf(item);
        const bytes = await readPickedFileBytes(item.uri);
        const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
        const summary = `${item.name} (${doc.getPageCount()} pages, ${formatByteSize(bytes.byteLength)})\n\n${extractPdfRawText(doc).slice(0, 1500)}`;
        webRef.current?.evaluateJavaScript(`window.__EK_PDF_INFO__ && window.__EK_PDF_INFO__(${JSON.stringify(summary)});`);
        if (tool.slug === "pdf-viewer" || tool.slug === "pdf-screenshot" || tool.slug === "pdf-presentation") {
          await One.Print.printPdf(item.uri, item.name);
        }
      } else if (msg.type === "stamp-pdf") {
        const b64 = String(msg.dataBase64 || "");
        const target = pickedPdf ?? (await pickSingleDocument(["application/pdf"]));
        if (!target) {
          const uri = await writeTempBase64File(`${tool.slug}.png`, b64);
          await shareFileUri(uri);
          return;
        }
        const pdfBytes = await readPickedFileBytes(target.uri);
        const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
        const pngB64 = b64.replace(/^data:[^;]+;base64,/, "");
        const bin = atob(pngB64);
        const pngBytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
        const emb = await doc.embedPng(pngBytes);
        const page = doc.getPage(0);
        const { width } = page.getSize();
        page.drawImage(emb, { x: Math.max(24, width - 220), y: 40, width: 180, height: 80 });
        const outBytes = await doc.save({ useObjectStreams: true });
        const outUri = await writeTempBinaryFile(`signed-${target.name}`, outBytes);
        await shareFileUri(outUri);
        setStatus(`Stamped & shared signed-${target.name}`);
      } else if (msg.type === "export" && typeof msg.dataBase64 === "string") {
        const filename = String(msg.filename || `${tool.slug}.png`);
        const uri = await writeTempBase64File(filename, msg.dataBase64);
        if (msg.gallery) {
          await saveImageToGallery(uri);
          setStatus(`Saved ${filename} to device gallery!`);
        } else {
          await shareFileUri(uri);
          setStatus(`Shared ${filename}`);
        }
      } else if (msg.type === "export-text" && typeof msg.text === "string") {
        const filename = String(msg.filename || `${tool.slug}.html`);
        const uri = await writeTempTextFile(filename, msg.text);
        await shareFileUri(uri);
        setStatus(`Exported & shared ${filename}`);
      } else if (msg.type === "qr-rgba" && Array.isArray(msg.rgba)) {
        const w = Number(msg.width);
        const h = Number(msg.height);
        const rgba = new Uint8ClampedArray(msg.rgba as number[]);
        const decoded = jsQR(rgba, w, h);
        if (decoded) {
          One.Haptics.notification("success");
          setQrResult(decoded.data);
          setStatus("Decoded QR code offline!");
        } else {
          setQrResult("");
          setError("No readable QR code found in this image.");
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Studio action failed");
    }
  };

  return (
    <ToolCard title={`${tool.name} (In-App Studio)`}>
      <span style={uiStyles.label}>{status} · Mode: {mode}</span>
      <Android.WebView
        ref={webRef}
        source={{ html, baseUrl: "https://localhost/" }}
        onMessage={(raw) => void handleMessage(raw)}
        onError={(desc) => setError(desc)}
        style={{ width: "100%", height: 560, borderRadius: 12 }}
      />
      {qrResult ? <ResultBox label="Scanned QR Payload" value={qrResult} mono /> : null}
      <ErrorBanner message={error} />
    </ToolCard>
  );
}
