import { useEffect, useMemo, useRef, useState } from "react";
import { unzipSync, zipSync } from "fflate";
import forge from "node-forge";
import { One } from "one";
import * as UI from "one/ui";
import QRCode from "qrcode";
import { readFontMeta } from "@/lib/design/font";
import { readExif } from "@/lib/files/exif";
import { stripMetadata } from "@/lib/files/metadata";
import {
  captureCameraPhoto,
  formatByteSize,
  pickImages,
  pickMultipleDocuments,
  pickSingleDocument,
  readPickedFileBytes,
  saveImageToGallery,
  shareFileUri,
  writeTempBinaryFile,
  writeTempTextFile,
  type PickedFileInfo,
} from "@/lib/mobile/files";
import { dtmf, encodeWavBits, noise, sweep, tone, type Waveform } from "@/lib/utilities/audio";
import { barcodeSvg, encodeBarcode } from "@/lib/utilities/barcode";
import { bytesToBase64 } from "@/lib/utilities/base64";
import { toHex } from "@/lib/utilities/generators";
import {
  ActionButton,
  CopyShareBar,
  ErrorBanner,
  FieldBlock,
  ResultBox,
  SegmentedChips,
  SliderRow,
  StatGrid,
  SwitchRow,
  ToolCard,
  uiPalette,
  uiStyles,
} from "../MobileToolParts";

function detectMagicType(bytes: Uint8Array): string {
  const hex = (n: number) => [...bytes.subarray(0, n)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const h4 = hex(4);
  if (h4 === "25504446") return "PDF document (%PDF)";
  if (h4 === "89504e47") return "PNG image";
  if (h4.startsWith("ffd8ff")) return "JPEG image";
  if (h4 === "47494638") return "GIF image";
  if (h4 === "52494646" && hex(12).endsWith("57454250")) return "WebP image (RIFF/WEBP)";
  if (h4 === "52494646" && hex(12).endsWith("57415645")) return "WAV audio (RIFF/WAVE)";
  if (h4 === "504b0304") return "ZIP archive / Office / APK";
  if (h4 === "7f454c46") return "ELF binary";
  if (h4 === "774f4632") return "WOFF2 font";
  if (h4 === "774f4646") return "WOFF font";
  if (h4 === "00010000" || h4 === "4f54544f") return "TrueType / OpenType font";
  if (h4.startsWith("494433") || h4.startsWith("fffb")) return "MP3 audio";
  if (hex(12).includes("66747970")) return "MP4 / HEIC / QuickTime container (ftyp)";
  return "Text or generic binary";
}

function ImageToolsMobile({ slug }: { slug: string }) {
  const defaultFmt =
    slug.endsWith("-png") || slug === "image-convert"
      ? "png"
      : slug.endsWith("-webp") || slug === "image-optimizer"
        ? "webp"
        : "jpeg";
  const [images, setImages] = useState<PickedFileInfo[]>([]);
  const [format, setFormat] = useState<"jpeg" | "png" | "webp">(defaultFmt);
  const [quality, setQuality] = useState(slug === "image-compress" || slug === "image-optimizer" || slug === "batch-compress" ? 75 : 90);
  const [maxWidth, setMaxWidth] = useState("1600");
  const [rotateDeg, setRotateDeg] = useState("0");
  const [flipAxis, setFlipAxis] = useState<"none" | "horizontal" | "vertical">("none");
  const [outInfo, setOutInfo] = useState("");
  const [outUris, setOutUris] = useState<string[]>([]);
  const [base64Out, setBase64Out] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isMulti = slug.startsWith("batch-");
  const isMetaOrInspect =
    slug === "image-viewer" ||
    slug === "image-metadata" ||
    slug === "image-dimensions" ||
    slug === "exif-viewer" ||
    slug === "remove-metadata" ||
    slug === "exif-remover" ||
    slug === "image-to-base64";

  const pick = async () => {
    setError(null);
    try {
      const picked = slug === "webcam-photo" ? await (() => captureCameraPhoto().then((c) => (c ? [c] : [])))() : await pickImages(isMulti);
      if (!picked.length) return;
      setImages(picked);
      setOutUris([]);
      setOutInfo("");
      setBase64Out("");
      if (isMetaOrInspect) {
        const first = picked[0];
        const bytes = await readPickedFileBytes(first.uri);
        if (slug === "image-to-base64") {
          const b64 = bytesToBase64(bytes);
          setBase64Out(`data:${first.mimeType || "image/jpeg"};base64,${b64}`);
        } else {
          const exif = readExif(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
          setOutInfo(
            `File: ${first.name}\nDimensions: ${first.width ?? "?"} × ${first.height ?? "?"}\nSize: ${formatByteSize(bytes.byteLength)}\nType: ${first.mimeType ?? "unknown"}\n\nEXIF metadata:\n` +
              (Object.keys(exif).length ? JSON.stringify(exif, null, 2) : "No EXIF tags found"),
          );
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to pick image");
    }
  };

  const processImages = async () => {
    if (!images.length) return;
    setBusy(true);
    setError(null);
    try {
      if (slug === "remove-metadata" || slug === "exif-remover") {
        const first = images[0];
        const bytes = await readPickedFileBytes(first.uri);
        const cleaned = stripMetadata(bytes);
        const uri = await writeTempBinaryFile(`clean-${first.name}`, cleaned.bytes);
        setOutUris([uri]);
        setOutInfo(`Stripped ${cleaned.removed.join(", ") || "metadata"} losslessly (${formatByteSize(bytes.byteLength)} → ${formatByteSize(cleaned.bytes.byteLength)})`);
        await shareFileUri(uri);
        return;
      }

      const generated: string[] = [];
      let totalIn = 0;
      let totalOut = 0;
      for (const img of images) {
        totalIn += img.size ?? 0;
        const w = Number(maxWidth);
        const rot = Number(rotateDeg) || 0;
        const opts: Parameters<typeof One.ImageManipulator.transform>[1] = {
          format,
          ...(format !== "png" ? { quality: quality / 100 } : {}),
          ...((slug === "image-resize" || slug === "batch-resize") && Number.isFinite(w) && w > 0 ? { resize: { width: w } } : {}),
          ...(rot ? { rotate: rot } : {}),
          ...(flipAxis !== "none" ? { flip: flipAxis } : {}),
        };
        const res = await One.ImageManipulator.transform(img.uri, opts);
        generated.push(res.uri);
        totalOut += res.size ?? 0;
      }
      setOutUris(generated);
      setOutInfo(`Processed ${generated.length} image(s) as ${format.toUpperCase()}${totalIn && totalOut ? ` (${formatByteSize(totalIn)} → ${formatByteSize(totalOut)})` : ""}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Image transform failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolCard
      title={`Image: ${slug.replace(/-/g, " ").toUpperCase()}`}
      right={<ActionButton label={slug === "webcam-photo" ? "Open Camera" : "Pick Image"} primary onPress={() => void pick()} />}
    >
      {images[0] && (
        <img
          src={outUris[0] ?? images[0].uri}
          alt={images[0].name}
          style={{ width: "100%", maxHeight: 260, objectFit: "contain", borderRadius: 10 }}
        />
      )}
      {!isMetaOrInspect && images.length > 0 && (
        <div style={uiStyles.subCard}>
          <SegmentedChips options={[{ id: "jpeg", label: "JPEG" }, { id: "png", label: "PNG" }, { id: "webp", label: "WebP" }]} value={format} onChange={setFormat} />
          {format !== "png" && <SliderRow label="Quality (%)" value={quality} min={10} max={100} onChange={setQuality} />}
          {(slug === "image-resize" || slug === "batch-resize") && (
            <FieldBlock label="Target width (px, maintains aspect ratio)"><UI.Input value={maxWidth} onValueChange={setMaxWidth} inputMode="numeric" style={uiStyles.input} /></FieldBlock>
          )}
          {(slug === "image-rotate" || slug === "batch-rotate" || slug === "image-flip") && (
            <>
              <SegmentedChips options={[{ id: "0", label: "0°" }, { id: "90", label: "90°" }, { id: "180", label: "180°" }, { id: "270", label: "270°" }]} value={rotateDeg} onChange={setRotateDeg} />
              <SegmentedChips options={[{ id: "none", label: "No flip" }, { id: "horizontal", label: "Flip H" }, { id: "vertical", label: "Flip V" }]} value={flipAxis} onChange={setFlipAxis} />
            </>
          )}
          <div style={uiStyles.row}>
            <ActionButton label={busy ? "Working..." : "Transform"} primary disabled={busy} onPress={() => void processImages()} />
            {outUris[0] && <ActionButton label="Share" onPress={() => void shareFileUri(outUris[0])} />}
            {outUris[0] && <ActionButton label="Save to Gallery" onPress={() => void saveImageToGallery(outUris[0]).then(() => setOutInfo("Saved to device Photos gallery!"), (e) => setError(String(e)))} />}
          </div>
        </div>
      )}
      {slug === "remove-metadata" || slug === "exif-remover" ? (
        images.length > 0 && <ActionButton label="Strip Metadata & Share" primary onPress={() => void processImages()} />
      ) : null}
      {outInfo ? <ResultBox label="Details" value={outInfo} mono /> : null}
      {base64Out ? <ResultBox label="Data URI Base64" value={base64Out} mono /> : null}
      <ErrorBanner message={error} />
    </ToolCard>
  );
}

function FileZipToolsMobile({ slug }: { slug: string }) {
  const [files, setFiles] = useState<PickedFileInfo[]>([]);
  const [report, setReport] = useState("");
  const [zipEntries, setZipEntries] = useState<{ name: string; bytes: Uint8Array }[]>([]);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pick = async () => {
    setError(null);
    const multi = slug === "zip-create" || slug === "file-compare" || slug === "duplicate-files" || slug === "file-size-analyzer" || slug === "folder-inspector" || slug === "batch-rename";
    const picked = multi ? await pickMultipleDocuments() : await (() => pickSingleDocument().then((x) => (x ? [x] : [])))();
    if (!picked.length) return;
    setFiles(picked);
    setZipEntries([]);
    setReport("");
    setBusy(true);
    try {
      if (slug === "zip-tool" || slug === "zip-browser") {
        const bytes = await readPickedFileBytes(picked[0].uri);
        const unzipped = unzipSync(bytes);
        const entries = Object.entries(unzipped).filter(([, data]) => data.byteLength >= 0);
        setZipEntries(entries.map(([name, data]) => ({ name, bytes: data })));
        setReport(`${entries.length} entries inside ${picked[0].name}`);
      } else if (slug === "file-hash" || slug === "duplicate-files" || slug === "file-compare") {
        const rows = await Promise.all(
          picked.map(async (f) => {
            const bytes = await readPickedFileBytes(f.uri);
            const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
            const [s256Buf, md5Buf] = await Promise.all([
              One.Crypto.digest("SHA-256", buf),
              One.Crypto.digest("MD5", buf),
            ]);
            return {
              f,
              sha256: toHex(new Uint8Array(s256Buf)),
              md5: toHex(new Uint8Array(md5Buf)),
              size: bytes.byteLength,
            };
          }),
        );
        if (slug === "file-compare" && rows.length >= 2) {
          setReport(`Same SHA-256: ${rows[0].sha256 === rows[1].sha256 ? "IDENTICAL" : "DIFFERENT"}\n\n` + rows.map((r) => `${r.f.name} (${formatByteSize(r.size)}): ${r.sha256}`).join("\n"));
        } else {
          const dupMap = new Map<string, string[]>();
          rows.forEach((r) => dupMap.set(r.sha256, [...(dupMap.get(r.sha256) ?? []), r.f.name]));
          setReport(rows.map((r) => `${r.f.name} (${formatByteSize(r.size)})\nSHA-256: ${r.sha256}\nMD5: ${r.md5}`).join("\n\n"));
        }
      } else if (slug === "font-inspector") {
        const bytes = await readPickedFileBytes(picked[0].uri);
        const meta = readFontMeta(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
        setReport(JSON.stringify(meta, null, 2));
      } else if (slug === "hex-viewer") {
        const bytes = (await readPickedFileBytes(picked[0].uri)).subarray(0, 1024);
        const lines: string[] = [];
        for (let i = 0; i < bytes.length; i += 16) {
          const slice = bytes.subarray(i, i + 16);
          const hexCols = [...slice].map((b) => b.toString(16).padStart(2, "0")).join(" ").padEnd(47, " ");
          const ascii = [...slice].map((b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : ".")).join("");
          lines.push(`${i.toString(16).padStart(6, "0")}  ${hexCols}  ${ascii}`);
        }
        setReport(lines.join("\n"));
      } else {
        const total = picked.reduce((s, f) => s + (f.size ?? 0), 0);
        const firstBytes = await readPickedFileBytes(picked[0].uri);
        setReport(
          `Picked ${picked.length} file(s), total ${formatByteSize(total)}\nDetected first file type: ${detectMagicType(firstBytes)}\n\n` +
            picked.map((f, i) => `${i + 1}. ${f.name} · ${formatByteSize(f.size)} · ${f.mimeType ?? "unknown"}`).join("\n"),
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "File read failed");
    } finally {
      setBusy(false);
    }
  };

  const createZipAndShare = async () => {
    if (!files.length) return;
    setBusy(true);
    setError(null);
    try {
      const bundle: Record<string, Uint8Array> = {};
      for (const f of files) bundle[f.name] = await readPickedFileBytes(f.uri);
      const zipped = zipSync(bundle);
      const uri = await writeTempBinaryFile("archive.zip", zipped);
      await shareFileUri(uri);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to zip");
    } finally {
      setBusy(false);
    }
  };

  const runFileCipher = async () => {
    if (!files[0] || !password) {
      setError("Pick a file and enter a passphrase.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const bytes = await readPickedFileBytes(files[0].uri);
      if (slug === "encrypt-file") {
        const salt = forge.random.getBytesSync(16);
        const iv = forge.random.getBytesSync(12);
        const dk = forge.pkcs5.pbkdf2(password, salt, 10000, 32);
        const c = forge.cipher.createCipher("AES-GCM", dk);
        c.start({ iv });
        c.update(forge.util.createBuffer(String.fromCharCode(...bytes)));
        c.finish();
        const raw = salt + iv + c.mode.tag.getBytes() + c.output.getBytes();
        const out = Uint8Array.from(raw, (ch) => ch.charCodeAt(0));
        await shareFileUri(await writeTempBinaryFile(`${files[0].name}.enc`, out));
      } else {
        const s = String.fromCharCode(...bytes);
        const dk = forge.pkcs5.pbkdf2(password, s.slice(0, 16), 10000, 32);
        const d = forge.cipher.createDecipher("AES-GCM", dk);
        d.start({ iv: s.slice(16, 28), tag: forge.util.createBuffer(s.slice(28, 44)) });
        d.update(forge.util.createBuffer(s.slice(44)));
        if (!d.finish()) throw new Error("Wrong passphrase or corrupt file.");
        const out = Uint8Array.from(d.output.getBytes(), (ch) => ch.charCodeAt(0));
        await shareFileUri(await writeTempBinaryFile(files[0].name.replace(/\.enc$/, ""), out));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "File encryption error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolCard
      title={`Files: ${slug.replace(/-/g, " ").toUpperCase()}`}
      right={<ActionButton label={busy ? "Loading..." : "Pick File(s)"} primary onPress={() => void pick()} />}
    >
      {slug === "zip-create" && files.length > 0 && (
        <ActionButton label="Create archive.zip & Share" primary onPress={() => void createZipAndShare()} />
      )}
      {(slug === "encrypt-file" || slug === "decrypt-file") && (
        <>
          <FieldBlock label="Passphrase"><UI.Input value={password} onValueChange={setPassword} type="password" style={uiStyles.input} /></FieldBlock>
          <ActionButton label={slug === "encrypt-file" ? "Encrypt & Share" : "Decrypt & Share"} primary disabled={!files.length} onPress={() => void runFileCipher()} />
        </>
      )}
      {zipEntries.length > 0 && (
        <div style={uiStyles.subCard}>
          <span style={uiStyles.label}>Tap any entry to extract & share</span>
          {zipEntries.slice(0, 25).map((e) => (
            <div key={e.name} style={uiStyles.between}>
              <span style={uiStyles.body}>{e.name} ({formatByteSize(e.bytes.byteLength)})</span>
              <ActionButton label="Extract" onPress={() => void writeTempBinaryFile(e.name.split("/").pop() || "file", e.bytes).then(shareFileUri)} />
            </div>
          ))}
        </div>
      )}
      {report ? <ResultBox label="Output" value={report} mono /> : null}
      <ErrorBanner message={error} />
    </ToolCard>
  );
}

function AudioAndCodesMobile({ slug }: { slug: string }) {
  const [freq, setFreq] = useState(440);
  const [duration, setDuration] = useState(2);
  const [wave, setWave] = useState<Waveform>("sine");
  const [bpm, setBpm] = useState(120);
  const [runningMetro, setRunningMetro] = useState(false);
  const [beat, setBeat] = useState(0);
  const [dtmfDigits, setDtmfDigits] = useState("1234#");
  const [noiseColor, setNoiseColor] = useState<"white" | "pink" | "brown">("pink");
  const [recState, setRecState] = useState("idle");
  const [recUri, setRecUri] = useState<string | null>(null);
  const [qrKind, setQrKind] = useState<"url" | "wifi" | "text">(slug === "wifi-qr" ? "wifi" : "url");
  const [qrInput, setQrInput] = useState("https://example.org");
  const [wifiSsid, setWifiSsid] = useState("MyWiFi");
  const [wifiPass, setWifiPass] = useState("password123");
  const [barcodeFmt, setBarcodeFmt] = useState<"code128" | "code39" | "ean13" | "upca">(slug === "ean-barcode" ? "ean13" : slug === "upc-barcode" ? "upca" : "code128");
  const [barcodeVal, setBarcodeVal] = useState(slug === "ean-barcode" ? "590123412345" : slug === "upc-barcode" ? "03600029145" : "EVERYTHING-123");
  const metroRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!runningMetro) {
      if (metroRef.current) clearInterval(metroRef.current);
      return;
    }
    const ms = Math.round(60000 / bpm);
    metroRef.current = setInterval(() => {
      One.Haptics.selection();
      setBeat((b) => (b % 4) + 1);
    }, ms);
    return () => {
      if (metroRef.current) clearInterval(metroRef.current);
    };
  }, [runningMetro, bpm]);

  if (slug === "qr-generator" || slug === "wifi-qr" || slug === "vcard-qr") {
    const payload = qrKind === "wifi" ? `WIFI:T:WPA;S:${wifiSsid};P:${wifiPass};;` : qrInput;
    const qrData = useMemo(() => {
      try {
        const qr = QRCode.create(payload || " ", { errorCorrectionLevel: "M" });
        const n = qr.modules.size;
        let path = "";
        for (let r = 0; r < n; r++) {
          for (let c = 0; c < n; c++) {
            if (qr.modules.get(r, c)) path += `M${c + 2} ${r + 2}h1v1h-1z`;
          }
        }
        return { size: n + 4, path, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 4} ${n + 4}"><rect width="100%" height="100%" fill="#ffffff"/><path d="${path}" fill="#000000"/></svg>` };
      } catch {
        return null;
      }
    }, [payload]);

    return (
      <ToolCard title="QR Code Generator">
        <SegmentedChips options={[{ id: "url", label: "URL / Link" }, { id: "wifi", label: "Wi-Fi" }, { id: "text", label: "Text" }]} value={qrKind} onChange={setQrKind} />
        {qrKind === "wifi" ? (
          <>
            <FieldBlock label="SSID"><UI.Input value={wifiSsid} onValueChange={setWifiSsid} style={uiStyles.input} /></FieldBlock>
            <FieldBlock label="Password"><UI.Input value={wifiPass} onValueChange={setWifiPass} style={uiStyles.input} /></FieldBlock>
          </>
        ) : (
          <UI.TextArea value={qrInput} onValueChange={setQrInput} rows={3} style={uiStyles.textArea} />
        )}
        {qrData && (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: 12, backgroundColor: "#ffffff", borderRadius: 12 }}>
            <svg viewBox={`0 0 ${qrData.size} ${qrData.size}`} width={220} height={220}>
              <rect width={qrData.size} height={qrData.size} fill="#ffffff" />
              <path d={qrData.path} fill="#000000" />
            </svg>
          </div>
        )}
        {qrData && <ActionButton label="Share QR (.svg)" primary onPress={() => void writeTempTextFile("qr.svg", qrData.svg).then(shareFileUri)} />}
      </ToolCard>
    );
  }

  if (slug === "barcode-generator" || slug === "ean-barcode" || slug === "upc-barcode") {
    const res = useMemo(() => {
      try {
        const bc = encodeBarcode(barcodeFmt, barcodeVal);
        let d = "";
        for (let i = 0; i < bc.modules.length; i++) {
          if (bc.modules[i] === "1") d += `M${i * 2 + 8} 8h2v80h-2z`;
        }
        return { ok: true as const, width: bc.modules.length * 2 + 16, d, svg: barcodeSvg(bc, { showText: true }), text: bc.text };
      } catch (e) {
        return { ok: false as const, error: e instanceof Error ? e.message : "Invalid barcode" };
      }
    }, [barcodeFmt, barcodeVal]);

    return (
      <ToolCard title="Barcode Generator">
        <SegmentedChips options={[{ id: "code128", label: "Code 128" }, { id: "code39", label: "Code 39" }, { id: "ean13", label: "EAN-13" }, { id: "upca", label: "UPC-A" }]} value={barcodeFmt} onChange={setBarcodeFmt} />
        <UI.Input value={barcodeVal} onValueChange={setBarcodeVal} style={uiStyles.input} />
        {!res.ok ? (
          <ErrorBanner message={res.error} />
        ) : (
          <>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: 12, backgroundColor: "#ffffff", borderRadius: 12 }}>
              <svg viewBox={`0 0 ${res.width} 96`} width={280} height={96}>
                <rect width={res.width} height={96} fill="#ffffff" />
                <path d={res.d} fill="#000000" />
              </svg>
              <span style={{ color: "#111111", fontFamily: "monospace", fontSize: 13 }}>{res.text}</span>
            </div>
            <ActionButton label="Share Barcode (.svg)" primary onPress={() => void writeTempTextFile("barcode.svg", res.svg).then(shareFileUri)} />
          </>
        )}
      </ToolCard>
    );
  }

  if (slug === "metronome") {
    return (
      <ToolCard title="Haptic Metronome">
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", paddingBlock: 16 }}>
          <span style={{ fontSize: 38, fontWeight: "700", color: uiPalette.accent }}>Beat {beat || "—"} / 4</span>
          <span style={uiStyles.label}>{bpm} BPM</span>
        </div>
        <SliderRow label="Tempo (BPM)" value={bpm} min={40} max={240} onChange={setBpm} />
        <ActionButton label={runningMetro ? "Stop Metronome" : "Start Metronome"} primary onPress={() => setRunningMetro((r) => !r)} />
      </ToolCard>
    );
  }

  if (slug === "voice-recorder") {
    const startRec = async () => {
      const perm = await One.Audio.requestRecordingPermission();
      if (perm !== "granted") {
        setRecState("Microphone permission denied");
        return;
      }
      await One.Audio.startRecording();
      setRecState("recording");
    };
    const stopRec = async () => {
      const res = await One.Audio.stopRecording();
      setRecUri(res.uri);
      setRecState(`Recorded ${(res.durationMs / 1000).toFixed(1)}s (${formatByteSize(res.size)})`);
    };
    return (
      <ToolCard title="Voice Recorder">
        <StatGrid items={[{ label: "Recorder status", value: recState }]} />
        <div style={uiStyles.row}>
          <ActionButton label="Start Recording" primary onPress={() => void startRec()} disabled={recState === "recording"} />
          <ActionButton label="Stop" onPress={() => void stopRec()} disabled={recState !== "recording"} />
          {recUri && <ActionButton label="Play" onPress={() => void One.Audio.play(recUri)} />}
          {recUri && <ActionButton label="Share Recording" onPress={() => void shareFileUri(recUri)} />}
        </div>
      </ToolCard>
    );
  }

  const playOrSaveWav = async (shareOnly: boolean) => {
    const sr = 44100;
    const channels =
      slug === "binaural-beats"
        ? [tone("sine", freq, duration, sr), tone("sine", freq + 10, duration, sr)]
        : slug === "noise-generator"
          ? [noise(noiseColor, duration, sr)]
          : slug === "frequency-sweep"
            ? [sweep(200, freq, duration, sr)]
            : slug === "dtmf-generator"
              ? [dtmf(dtmfDigits, sr)]
              : [tone(wave, freq, duration, sr)];
    const wavBytes = new Uint8Array(encodeWavBits(channels, sr, 16));
    const uri = await writeTempBinaryFile(`${slug}.wav`, wavBytes);
    if (shareOnly) await shareFileUri(uri);
    else await One.Audio.play(uri);
  };

  return (
    <ToolCard title={`Audio Synthesizer: ${slug.replace(/-/g, " ").toUpperCase()}`}>
      {slug === "noise-generator" ? (
        <SegmentedChips options={[{ id: "white", label: "White Noise" }, { id: "pink", label: "Pink Noise" }, { id: "brown", label: "Brown Noise" }]} value={noiseColor} onChange={setNoiseColor} />
      ) : slug === "dtmf-generator" ? (
        <FieldBlock label="Digits (0-9, *, #, A-D)"><UI.Input value={dtmfDigits} onValueChange={setDtmfDigits} style={uiStyles.input} /></FieldBlock>
      ) : (
        <>
          <SegmentedChips options={[{ id: "sine", label: "Sine" }, { id: "square", label: "Square" }, { id: "triangle", label: "Triangle" }, { id: "sawtooth", label: "Sawtooth" }]} value={wave} onChange={setWave} />
          <SliderRow label="Frequency (Hz)" value={freq} min={80} max={2000} step={10} suffix=" Hz" onChange={setFreq} />
        </>
      )}
      <SliderRow label="Duration (sec)" value={duration} min={1} max={15} onChange={setDuration} />
      <div style={uiStyles.row}>
        <ActionButton label="Play Audio" primary onPress={() => void playOrSaveWav(false)} />
        <ActionButton label="Stop" onPress={() => void One.Audio.stop()} />
        <ActionButton label="Export .WAV" onPress={() => void playOrSaveWav(true)} />
      </div>
    </ToolCard>
  );
}

export const MEDIA_FILE_AUDIO_SLUGS = new Set([
  "image-compress",
  "image-optimizer",
  "image-convert",
  "jpg-to-png",
  "png-to-jpg",
  "jpg-to-webp",
  "png-to-webp",
  "webp-to-jpg",
  "webp-to-png",
  "avif-to-jpg",
  "avif-to-png",
  "bmp-to-png",
  "gif-to-png",
  "image-resize",
  "image-crop",
  "image-rotate",
  "image-flip",
  "batch-resize",
  "batch-convert",
  "batch-compress",
  "batch-images",
  "batch-rotate",
  "batch-crop",
  "webcam-photo",
  "image-viewer",
  "image-metadata",
  "image-dimensions",
  "exif-viewer",
  "remove-metadata",
  "exif-remover",
  "image-to-base64",
  "zip-tool",
  "zip-browser",
  "zip-create",
  "file-inspector",
  "file-type-detector",
  "file-size-analyzer",
  "folder-inspector",
  "file-hash",
  "file-compare",
  "duplicate-files",
  "batch-rename",
  "encrypt-file",
  "decrypt-file",
  "font-inspector",
  "hex-viewer",
  "qr-generator",
  "wifi-qr",
  "vcard-qr",
  "barcode-generator",
  "ean-barcode",
  "upc-barcode",
  "tone-generator",
  "noise-generator",
  "frequency-sweep",
  "binaural-beats",
  "dtmf-generator",
  "metronome",
  "voice-recorder",
]);

export function MediaFileAudioToolsMobile({ slug }: { slug: string }) {
  if (
    slug.startsWith("image-") ||
    slug.startsWith("batch-resize") ||
    slug.startsWith("batch-convert") ||
    slug.startsWith("batch-compress") ||
    slug === "batch-images" ||
    slug === "batch-rotate" ||
    slug === "batch-crop" ||
    slug.endsWith("-to-png") ||
    slug.endsWith("-to-jpg") ||
    slug.endsWith("-to-webp") ||
    slug === "webcam-photo" ||
    slug === "exif-viewer" ||
    slug === "exif-remover" ||
    slug === "remove-metadata"
  ) {
    return <ImageToolsMobile slug={slug} />;
  }
  if (
    slug.startsWith("zip-") ||
    slug.startsWith("file-") ||
    slug === "folder-inspector" ||
    slug === "duplicate-files" ||
    slug === "batch-rename" ||
    slug === "encrypt-file" ||
    slug === "decrypt-file" ||
    slug === "font-inspector" ||
    slug === "hex-viewer"
  ) {
    return <FileZipToolsMobile slug={slug} />;
  }
  return <AudioAndCodesMobile slug={slug} />;
}
