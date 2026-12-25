"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDownUp, Download, FileUp } from "lucide-react";
import { Button, CopyButton, IconButton } from "@/components/tool/kit/buttons";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { FileDropZone } from "@/components/tool/kit/files";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Switch } from "@/components/tool/kit/switch";
import { Tabs } from "@/components/tool/kit/tabs";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { Pane, PlainTextArea } from "@/components/tool/kit/transform";
import { presetString, type ToolPreset } from "@/lib/design/helpers";
import { sniffSignature } from "@/lib/files/detect";
import { downloadBlob, downloadText, formatBytes } from "@/lib/files/helpers";
import { Base64Error, base64ToBytes, dataUrlMime, decodeToText, encodeText, toUrlSafe } from "@/lib/utilities/base64";

const MIME_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "application/pdf": "pdf",
  "application/zip": "zip",
};

function looksLikeBase64(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length < 8) return false;
  return /^data:[^,]+;base64,/.test(trimmed) || /^[A-Za-z0-9+/_-]+={0,2}$/.test(trimmed.replace(/\s+/g, ""));
}

function TextBase64Pane({
  initialText,
  initialDir,
}: {
  initialText?: string;
  initialDir?: "encode" | "decode";
}) {
  const [input, setInput] = useState(initialText ?? "");
  const [dir, setDir] = useState<"encode" | "decode">(
    initialDir ?? (initialText && looksLikeBase64(initialText) ? "decode" : "encode"),
  );
  const [urlSafe, setUrlSafe] = useState(false);

  const result = useMemo<{ text: string; error: string | null; binary: Uint8Array | null }>(() => {
    if (!input) return { text: "", error: null, binary: null };
    try {
      if (dir === "encode") return { text: encodeText(input, urlSafe), error: null, binary: null };
      const decoded = decodeToText(input);
      return {
        text: decoded.validUtf8 ? decoded.text : "",
        error: null,
        binary: decoded.validUtf8 ? null : decoded.bytes,
      };
    } catch (err) {
      return {
        text: "",
        error: err instanceof Base64Error ? err.message : "This is not valid Base64.",
        binary: null,
      };
    }
  }, [input, dir, urlSafe]);

  useToolStatus(
    result.error
      ? { text: result.error, tone: "error" }
      : result.binary
        ? `Decoded ${formatBytes(result.binary.length)} of binary data`
        : input
          ? `${dir === "encode" ? "Encoded" : "Decoded"} on-device`
          : "Type or paste text",
  );

  const detectedMime = result.binary
    ? (sniffSignature(result.binary)?.mime ?? dataUrlMime(input) ?? "application/octet-stream")
    : null;

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <SegmentedControl
          label="Direction"
          value={dir}
          onChange={setDir}
          options={[
            { value: "encode", label: "Encode" },
            { value: "decode", label: "Decode" },
          ]}
        />
        {dir === "encode" && <Switch label="URL-safe (base64url)" checked={urlSafe} onChange={setUrlSafe} />}
        <Button
          size="sm"
          variant="ghost"
          icon={ArrowDownUp}
          className="ml-auto"
          disabled={!result.text}
          onClick={() => {
            setInput(result.text);
            setDir(dir === "encode" ? "decode" : "encode");
          }}
        >
          Use output as input
        </Button>
      </div>
      <div className="grid min-h-[420px] gap-3 md:grid-cols-2">
        <Pane
          title={dir === "encode" ? "Text" : "Base64"}
          meta={input ? `${input.length.toLocaleString()} chars` : undefined}
          onClear={() => setInput("")}
        >
          <PlainTextArea
            label="Input"
            value={input}
            onChange={setInput}
            placeholder={dir === "encode" ? "Text to encode (UTF-8)" : "Base64 or data: URL to decode"}
          />
        </Pane>
        <Pane
          title={dir === "encode" ? "Base64" : "Text"}
          meta={result.text ? `${result.text.length.toLocaleString()} chars` : undefined}
          actions={<CopyButton iconOnly size="xs" label="Copy output" text={result.text} disabled={!result.text} />}
        >
          {result.error && (
            <p role="alert" className="border-b border-danger/20 bg-danger-muted px-3 py-2 text-xs text-danger">
              {result.error}
            </p>
          )}
          {result.binary ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
              <p className="text-sm text-secondary">
                The decoded data is binary ({detectedMime}, {formatBytes(result.binary.length)}), not UTF-8 text.
              </p>
              <Button
                icon={Download}
                onClick={() =>
                  detectedMime &&
                  downloadBlob(
                    new Blob([result.binary!.slice().buffer as ArrayBuffer], { type: detectedMime }),
                    `decoded.${MIME_EXT[detectedMime] ?? "bin"}`,
                  )
                }
              >
                Download file
              </Button>
            </div>
          ) : (
            <PlainTextArea label="Output" value={result.text} readOnly />
          )}
        </Pane>
      </div>
    </>
  );
}

function FileBase64Pane({ initialFile }: { initialFile?: File }) {
  const [file, setFile] = useState<File | null>(initialFile ?? null);
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [format, setFormat] = useState<"raw" | "dataurl" | "url">("raw");
  const [b64Input, setB64Input] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!file) return;
    setBusy(true);
    setDataUrl(null);
    let alive = true;
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ""));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    })
      .then((res) => {
        if (alive) setDataUrl(res);
      })
      .finally(() => {
        if (alive) setBusy(false);
      });
    return () => {
      alive = false;
    };
  }, [file]);

  const encoded = useMemo(() => {
    if (!dataUrl) return "";
    const raw = dataUrl.slice(dataUrl.indexOf(",") + 1);
    if (format === "dataurl") {
      return dataUrl.startsWith("data:;") || dataUrl.startsWith("data:base64")
        ? `data:application/octet-stream;base64,${raw}`
        : dataUrl;
    }
    if (format === "url") return toUrlSafe(raw);
    return raw;
  }, [dataUrl, format]);

  const decodeError = useMemo(() => {
    if (!b64Input.trim()) return null;
    try {
      base64ToBytes(b64Input);
      return null;
    } catch (err) {
      return (err as Error).message;
    }
  }, [b64Input]);

  useToolStatus(
    busy
      ? { text: "Encoding…", tone: "busy" }
      : file && dataUrl
        ? `${file.name}: ${formatBytes(file.size)} → ${formatBytes(encoded.length)} as Base64`
        : "Drop a file to encode",
  );

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section className="flex flex-col gap-3">
        <h2 className="text-2xs font-medium tracking-wider text-muted uppercase">File → Base64</h2>
        {file ? (
          <Pane
            title={file.name}
            meta={formatBytes(file.size)}
            onClear={() => setFile(null)}
            actions={
              <>
                <CopyButton iconOnly size="xs" label="Copy Base64" text={encoded} disabled={!encoded} />
                <IconButton
                  icon={Download}
                  size="xs"
                  label="Download as text"
                  onClick={() => downloadText(encoded, `${file.name}.b64.txt`)}
                />
              </>
            }
          >
            <div className="border-b border-subtle px-3 py-2">
              <SegmentedControl
                label="Output format"
                size="xs"
                value={format}
                onChange={setFormat}
                options={[
                  { value: "raw", label: "Base64" },
                  { value: "dataurl", label: "Data URL" },
                  { value: "url", label: "Base64URL" },
                ]}
              />
            </div>
            <PlainTextArea
              label="Base64 output"
              value={encoded.length > 200_000 ? `${encoded.slice(0, 200_000)}…` : encoded}
              readOnly
              className="min-h-[260px]"
            />
            {encoded.length > 200_000 && (
              <p className="border-t border-subtle px-3 py-1.5 text-2xs text-muted">
                Preview truncated. Copy or download to get all {encoded.length.toLocaleString()} characters.
              </p>
            )}
          </Pane>
        ) : (
          <FileDropZone onFiles={(files) => setFile(files[0])} title="Drop a file to encode" icon={FileUp} compact />
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-2xs font-medium tracking-wider text-muted uppercase">Base64 → File</h2>
        <Pane title="Base64 or data URL" onClear={() => setB64Input("")}>
          <PlainTextArea
            label="Base64 to decode into a file"
            value={b64Input}
            onChange={setB64Input}
            className="min-h-[260px]"
            placeholder="Paste Base64 to turn it back into a file"
          />
          {decodeError && (
            <p role="alert" className="border-t border-danger/20 bg-danger-muted px-3 py-2 text-xs text-danger">
              {decodeError}
            </p>
          )}
        </Pane>
        <Button
          icon={Download}
          disabled={!b64Input.trim() || !!decodeError}
          onClick={() => {
            const bytes = base64ToBytes(b64Input);
            const mime = sniffSignature(bytes)?.mime ?? dataUrlMime(b64Input) ?? "application/octet-stream";
            downloadBlob(
              new Blob([bytes.slice().buffer as ArrayBuffer], { type: mime }),
              `decoded.${MIME_EXT[mime] ?? "bin"}`,
            );
          }}
        >
          Download decoded file
        </Button>
      </section>
    </div>
  );
}

export default function Base64Tool({
  initial,
  preset,
}: {
  initial?: { files?: File[]; text?: string };
  preset?: ToolPreset;
}) {
  const initialFile = initial?.files?.[0];
  const [tab, setTab] = useState<"text" | "file">(
    initialFile || presetString(preset, "tab") === "file" ? "file" : "text",
  );
  const initialTextRef = useRef(initial?.text);

  return (
    <ToolPage wide>
      <Tabs
        label="Mode"
        value={tab}
        onChange={setTab}
        items={[
          { value: "text", label: "Text" },
          { value: "file", label: "File" },
        ]}
        className="border-b border-border"
      />
      {tab === "text" ? (
        <TextBase64Pane
          initialText={initialTextRef.current}
          initialDir={presetString(preset, "dir", ["encode", "decode"] as const)}
        />
      ) : (
        <FileBase64Pane initialFile={initialFile} />
      )}
    </ToolPage>
  );
}
