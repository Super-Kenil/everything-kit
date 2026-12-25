"use client";

import { useEffect, useState, type ReactNode } from "react";
import { CheckCircle2, Download, XCircle } from "lucide-react";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { Badge } from "@/components/tool/kit/display";
import { FileDropZone } from "@/components/tool/kit/files";
import { useDebounced } from "@/components/tool/kit/hooks";
import { Input } from "@/components/tool/kit/inputs";
import { ProgressCard, type Progress } from "@/components/tool/kit/progress";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Switch } from "@/components/tool/kit/switch";
import { Tabs } from "@/components/tool/kit/tabs";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { Pane, PlainTextArea } from "@/components/tool/kit/transform";
import { useIncomingFiles } from "@/lib/use-files";
import { presetString } from "@/lib/design/helpers";
import type { ToolPreset } from "@/lib/design/helpers";
import {
  COMMON_ERRORS,
  HASH_ALGORITHMS,
  describeError,
  downloadText,
  formatBytes,
  hashBytes,
  hashText,
  hashesMatch,
  hmac,
  type ErrorInfo,
  type HashResult,
} from "@/lib/files/helpers";

function ResultList({ results, encoding, uppercase, expected }: { results: HashResult[]; encoding: string; uppercase: boolean; expected: string }) {
  return (
    <ul className="card-flat flex flex-col divide-y divide-subtle">
      {results.map((result) => {
        const value = encoding === "hex" ? (uppercase ? result.hex.toUpperCase() : result.hex) : result.base64;
        const match = expected.trim() ? hashesMatch(expected, result.hex) || expected.trim() === result.base64 : null;
        return (
          <li className={match ? "flex items-center gap-3 bg-success-muted px-3 py-2.5" : "flex items-center gap-3 px-3 py-2.5"} key={result.algorithm}>
            <span className="w-16 shrink-0 text-xs font-medium text-secondary">
              {result.algorithm}
              {result.algorithm === "SHA-1" && <span className="block text-2xs font-normal text-muted">legacy</span>}
            </span>
            <code className="min-w-0 flex-1 font-mono text-xs break-all text-primary">{value}</code>
            {match && <CheckCircle2 className="size-4 shrink-0 text-success" aria-label="Matches expected hash" />}
            <CopyButton iconOnly size="xs" label={`Copy ${result.algorithm}`} text={value} />
          </li>
        );
      })}
    </ul>
  );
}

function useEncodingOptions() {
  const [encoding, setEncoding] = useState("hex");
  const [uppercase, setUppercase] = useState(false);
  const [expected, setExpected] = useState("");
  return { encoding, setEncoding, uppercase, setUppercase, expected, setExpected };
}

type EncodingOptions = ReturnType<typeof useEncodingOptions>;

function EncodingBar({ options, extra }: { options: EncodingOptions; extra?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <SegmentedControl
        label="Encoding"
        value={options.encoding}
        onChange={options.setEncoding}
        options={[
          { value: "hex", label: "Hex" },
          { value: "base64", label: "Base64" },
        ]}
      />
      {options.encoding === "hex" && <Switch label="Uppercase" checked={options.uppercase} onChange={options.setUppercase} />}
      {extra}
    </div>
  );
}

function TextHasher() {
  const [input, setInput] = useState("");
  const [useHmac, setUseHmac] = useState(false);
  const [key, setKey] = useState("");
  const [results, setResults] = useState<HashResult[]>([]);
  const options = useEncodingOptions();
  const debounced = useDebounced(input, 80);

  useEffect(() => {
    let active = true;
    if (useHmac && !key) {
      setResults([]);
      return;
    }
    Promise.all(
      useHmac ? HASH_ALGORITHMS.filter((algorithm) => algorithm !== "SHA-1").map((algorithm) => hmac(algorithm, key, debounced)) : HASH_ALGORITHMS.map((algorithm) => hashText(algorithm, debounced))
    ).then(
      (next) => active && setResults(next),
      () => active && setResults([])
    );
    return () => {
      active = false;
    };
  }, [debounced, useHmac, key]);

  useToolStatus(`${new TextEncoder().encode(input).length.toLocaleString()} bytes (UTF-8) hashed with Web Crypto`);

  return (
    <div className="flex flex-col gap-4">
      <Pane title="Input text" onClear={() => setInput("")} meta={`${input.length.toLocaleString()} chars`}>
        <PlainTextArea label="Text to hash" value={input} onChange={setInput} className="min-h-[160px]" placeholder="Text is encoded as UTF-8 before hashing" />
      </Pane>
      <EncodingBar
        options={options}
        extra={
          <>
            <Switch label="HMAC" checked={useHmac} onChange={setUseHmac} />
            {useHmac && <Input aria-label="HMAC key" placeholder="Secret key" value={key} onChange={(e) => setKey(e.target.value)} className="w-56 font-mono" type="password" />}
          </>
        }
      />
      {useHmac && !key ? <p className="text-xs text-muted">Enter a secret key to compute HMAC-SHA signatures.</p> : <ResultList results={results} encoding={options.encoding} uppercase={options.uppercase} expected={options.expected} />}
      <Input aria-label="Expected hash" placeholder="Paste an expected hash to verify" value={options.expected} onChange={(e) => options.setExpected(e.target.value)} className="font-mono" />
    </div>
  );
}

function FileHasher({ incoming }: { incoming?: File[] }) {
  const [queue, setQueue] = useState<File[]>([]);
  const [hashed, setHashed] = useState<{ file: File; results: HashResult[] }[]>([]);
  const [current, setCurrent] = useState<File | null>(null);
  const [error, setError] = useState<ErrorInfo | null>(null);
  const options = useEncodingOptions();

  useEffect(() => {
    if (incoming?.length) setQueue((previous) => [...previous, ...incoming]);
  }, [incoming]);

  useEffect(() => {
    if (current || !queue.length) return;
    const [file, ...rest] = queue;
    setCurrent(file);
    setQueue(rest);
    void (async () => {
      try {
        const buffer = await file.arrayBuffer();
        const results = await Promise.all(HASH_ALGORITHMS.map((algorithm) => hashBytes(algorithm, buffer)));
        setHashed((previous) => [...previous, { file, results }]);
      } catch (cause) {
        setError(describeError(cause, { ...COMMON_ERRORS.fileRead, title: `“${file.name}” could not be hashed.` }));
      } finally {
        setCurrent(null);
      }
    })();
  }, [queue, current]);

  useToolStatus(current ? { text: `Hashing ${current.name}…`, tone: "busy" } : hashed.length ? `${hashed.length} file${hashed.length === 1 ? "" : "s"} hashed on-device` : "Drop files to hash");

  const total = hashed.length + queue.length + (current ? 1 : 0);
  const progress: Progress | null = current ? { done: hashed.length, total, label: `${formatBytes(current.size)} · file ${hashed.length + 1} of ${total}` } : null;

  return (
    <div className="flex flex-col gap-4">
      <FileDropZone onFiles={(files) => setQueue((previous) => [...previous, ...files])} multiple compact title="Drop files to hash" hint="Files are read into memory and hashed with Web Crypto" />
      {error && (
        <div className="card flex items-start gap-2 p-3 text-sm">
          <span className="flex-1">
            <b>{error.title}</b> {error.reason}
          </span>
          <Button size="xs" variant="ghost" onClick={() => setError(null)}>
            Dismiss
          </Button>
        </div>
      )}
      {progress && <ProgressCard title={`Hashing ${current?.name ?? ""}`} progress={progress} />}
      {hashed.length > 0 && (
        <>
          <EncodingBar
            options={options}
            extra={
              <Button
                size="sm"
                icon={Download}
                className="ml-auto"
                onClick={() => downloadText(hashed.map((entry) => `${entry.results.find((result) => result.algorithm === "SHA-256")?.hex}  ${entry.file.name}`).join("\n") + "\n", "SHA256SUMS")}
              >
                Export SHA256SUMS
              </Button>
            }
          />
          <Input aria-label="Expected hash" placeholder="Paste an expected hash to verify" value={options.expected} onChange={(e) => options.setExpected(e.target.value)} className="font-mono" />
          {hashed.map((entry, index) => {
            const match = options.expected.trim() ? entry.results.some((result) => hashesMatch(options.expected, result.hex)) : null;
            return (
              <section className="flex flex-col gap-2" key={index}>
                <h3 className="flex items-center gap-2 text-sm">
                  <span className="truncate font-medium text-primary">{entry.file.name}</span>
                  <span className="text-xs text-muted">{formatBytes(entry.file.size)}</span>
                  {match === true && <Badge tone="success">Matches</Badge>}
                  {match === false && (
                    <Badge tone="danger">
                      <XCircle className="mr-1 size-3" />
                      No match
                    </Badge>
                  )}
                </h3>
                <ResultList results={entry.results} encoding={options.encoding} uppercase={options.uppercase} expected={options.expected} />
              </section>
            );
          })}
        </>
      )}
    </div>
  );
}

export default function HashGenerator({ preset }: { preset?: ToolPreset }) {
  const [tab, setTab] = useState<"text" | "file">(presetString(preset, "tab", ["text", "file"] as const) ?? "text");
  const [incoming, setIncoming] = useState<File[]>([]);
  useIncomingFiles((files) => {
    if (!files.length) return;
    setIncoming(files);
    setTab("file");
  });

  return (
    <ToolPage>
      <Tabs
        label="Input type"
        value={tab}
        onChange={setTab}
        items={[
          { value: "text", label: "Text" },
          { value: "file", label: "Files" },
        ]}
        className="border-b border-border"
      />
      {tab === "text" ? <TextHasher /> : <FileHasher incoming={incoming} />}
    </ToolPage>
  );
}
