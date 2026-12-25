"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Plus, Send, Square, Trash2 } from "lucide-react";
import { Button, CopyButton, IconButton } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { Dialog } from "@/components/tool/kit/dialog";
import { useDebounced } from "@/components/tool/kit/hooks";
import { Field, Input, Textarea } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Select } from "@/components/tool/kit/select";
import { Tabs } from "@/components/tool/kit/tabs";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { cn } from "@/lib/utils";
import { presetString } from "@/lib/design/helpers";
import { generateCode, parseCurl, type CodeTarget, type RequestSpec } from "@/lib/dev/http-url";
import { highlightJson } from "@/lib/dev/sql";
import { formatBytes } from "@/lib/files/helpers";
import { loadDraft, saveDraft } from "@/lib/text/drafts";

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];
const TARGETS: Array<{ value: CodeTarget; label: string }> = [
  { value: "curl", label: "cURL" },
  { value: "fetch", label: "fetch" },
  { value: "axios", label: "Axios" },
  { value: "httpie", label: "HTTPie" },
  { value: "python", label: "Python" },
  { value: "node", label: "Node.js" },
  { value: "go", label: "Go" },
  { value: "php", label: "PHP" },
];

interface ResponseData {
  status: number;
  statusText: string;
  ms: number;
  size: number;
  headers: Array<[string, string]>;
  body: string;
  json: boolean;
  type: string;
}

export default function HttpClientTool({ preset }: { preset?: Record<string, unknown> }) {
  const codeDefault = presetString(preset, "tab") === "code";
  const [req, setReq] = useState<RequestSpec>({
    method: "GET",
    url: "https://httpbin.org/get?hello=world",
    headers: [{ key: "Accept", value: "application/json", on: true }],
    body: "",
    bodyType: "none",
  });
  const [section, setSection] = useState<"request" | "code">(codeDefault ? "code" : "request");
  const [target, setTarget] = useState<CodeTarget>(
    presetString(
      preset,
      "target",
      TARGETS.map((t) => t.value),
    ) ?? "curl",
  );
  const [response, setResponse] = useState<ResponseData | null>(null);
  const [reqError, setReqError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [curlOpen, setCurlOpen] = useState(presetString(preset, "mode") === "import");
  const [curlInput, setCurlInput] = useState("");
  const [curlError, setCurlError] = useState<string | null>(null);
  const [respTab, setRespTab] = useState<"body" | "headers">("body");
  const [draftLoaded, setDraftLoaded] = useState(false);
  const ctrlRef = useRef<AbortController | null>(null);
  const debouncedReq = useDebounced(req, 500);

  useEffect(() => {
    void loadDraft("http-client").then((saved) => {
      if (saved?.text) {
        try {
          setReq(JSON.parse(saved.text) as RequestSpec);
        } catch {
          // ignore
        }
      }
      setDraftLoaded(true);
    });
  }, []);

  useEffect(() => {
    if (draftLoaded) void saveDraft("http-client", JSON.stringify(debouncedReq)).catch(() => {});
  }, [debouncedReq, draftLoaded]);

  const code = useMemo(() => generateCode(req, target), [req, target]);
  const validHost = (() => {
    try {
      return new URL(req.url).host;
    } catch {
      return null;
    }
  })();

  const sendRequest = async () => {
    if (!validHost) {
      setReqError("Enter a full URL starting with http:// or https://");
      return;
    }
    setBusy(true);
    setReqError(null);
    setResponse(null);
    const ctrl = new AbortController();
    ctrlRef.current = ctrl;
    const t0 = performance.now();
    const timer = setTimeout(() => ctrl.abort(), 30_000);
    try {
      const headers = new Headers();
      for (const h of req.headers) {
        if (h.key && h.on !== false) headers.set(h.key, h.value);
      }
      const hasBody = req.bodyType !== "none" && Boolean(req.body) && !["GET", "HEAD"].includes(req.method);
      if (hasBody && !headers.has("Content-Type")) {
        headers.set(
          "Content-Type",
          req.bodyType === "json"
            ? "application/json"
            : req.bodyType === "form"
              ? "application/x-www-form-urlencoded"
              : "text/plain",
        );
      }
      const res = await fetch(req.url, {
        method: req.method,
        headers,
        body: hasBody ? req.body : undefined,
        signal: ctrl.signal,
        credentials: "omit",
        referrerPolicy: "no-referrer",
        cache: "no-store",
      });
      const buf = await res.arrayBuffer();
      const contentType = res.headers.get("content-type") ?? "";
      let bodyText = new TextDecoder().decode(buf.slice(0, 2_000_000));
      let isJson = false;
      if (/json/i.test(contentType) || /^\s*[{[]/.test(bodyText)) {
        try {
          bodyText = JSON.stringify(JSON.parse(bodyText), null, 2);
          isJson = true;
        } catch {
          // keep raw
        }
      }
      setResponse({
        status: res.status,
        statusText: res.statusText,
        ms: Math.round(performance.now() - t0),
        size: buf.byteLength,
        headers: [...res.headers],
        body: bodyText,
        json: isJson,
        type: contentType,
      });
    } catch (err) {
      setReqError(
        (err as Error)?.name === "AbortError"
          ? "The request was cancelled or took longer than 30 seconds."
          : "The browser blocked or couldn't complete this request. Most often this is CORS: the server doesn't allow requests from other websites. It can also be a network error, a mixed-content block (http from https), or an invalid certificate. Use “Code” to run the same request from a terminal.",
      );
    } finally {
      clearTimeout(timer);
      setBusy(false);
    }
  };

  useToolStatus(
    reqError
      ? { text: "Request failed", tone: "error" }
      : response
        ? `${response.status} ${response.statusText} · ${response.ms} ms · ${formatBytes(response.size)}`
        : validHost
          ? `Will send directly from your browser to ${validHost}`
          : "",
  );

  const updateHeader = (idx: number, patch: Partial<{ key: string; value: string; on: boolean }>) =>
    setReq((curr) => ({
      ...curr,
      headers: curr.headers.map((h, i) => (i === idx ? { ...h, ...patch } : h)),
    }));

  return (
    <ToolPage wide>
      <ToolActions>
        <Button variant="ghost" icon={Download} onClick={() => setCurlOpen(true)}>
          Import cURL
        </Button>
      </ToolActions>
      <section className="card flex flex-col gap-3 p-4">
        <div className="flex flex-wrap gap-2">
          <Select
            aria-label="Method"
            value={req.method}
            onChange={(e) => setReq({ ...req, method: e.target.value })}
            className="w-28 font-mono font-black"
          >
            {METHODS.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </Select>
          <Input
            aria-label="URL"
            value={req.url}
            onChange={(e) => setReq({ ...req, url: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === "Enter") void sendRequest();
            }}
            className="h-9 min-w-[240px] flex-1 font-mono"
            spellCheck={false}
          />
          {busy ? (
            <Button icon={Square} onClick={() => ctrlRef.current?.abort()}>
              Cancel
            </Button>
          ) : (
            <Button
              variant="primary"
              icon={Send}
              onClick={() => void sendRequest()}
              disabled={(!codeDefault || section !== "code") && !validHost}
            >
              Send
            </Button>
          )}
        </div>
        <p className="text-xs">
          <b>Sent directly by your browser</b>, no proxy, no server of ours. Cookies aren't included. Servers must allow cross-origin requests (CORS) for the browser to show the response.
        </p>
        <Tabs
          label="Request sections"
          value={section}
          onChange={setSection}
          items={[
            { value: "request", label: "Headers & body" },
            { value: "code", label: "Code" },
          ]}
        />
        {section === "request" ? (
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="flex flex-col gap-2">
              <span className="label">Headers</span>
              {req.headers.map((h, idx) => (
                <div key={idx} className="grid grid-cols-[auto_minmax(0,1fr)_minmax(0,1.4fr)_auto] items-center gap-2">
                  <Checkbox label="" checked={h.on !== false} onChange={(on) => updateHeader(idx, { on })} />
                  <Input
                    aria-label={`Header ${idx + 1} name`}
                    value={h.key}
                    onChange={(e) => updateHeader(idx, { key: e.target.value })}
                    placeholder="Header"
                    className="font-mono"
                  />
                  <Input
                    aria-label={`Header ${idx + 1} value`}
                    value={h.value}
                    onChange={(e) => updateHeader(idx, { value: e.target.value })}
                    placeholder="Value"
                    className="font-mono"
                  />
                  <IconButton
                    icon={Trash2}
                    size="sm"
                    label={`Remove header ${idx + 1}`}
                    onClick={() => setReq({ ...req, headers: req.headers.filter((_, i) => i !== idx) })}
                  />
                </div>
              ))}
              <Button
                variant="ghost"
                icon={Plus}
                className="self-start"
                onClick={() => setReq({ ...req, headers: [...req.headers, { key: "", value: "", on: true }] })}
              >
                Add header
              </Button>
            </div>
            <div className="flex flex-col gap-2">
              <SegmentedControl
                label="Body"
                size="xs"
                value={req.bodyType}
                onChange={(bodyType) => setReq({ ...req, bodyType })}
                options={[
                  { value: "none", label: "No body" },
                  { value: "json", label: "JSON" },
                  { value: "text", label: "Text" },
                  { value: "form", label: "Form" },
                ]}
              />
              {req.bodyType !== "none" && (
                <Textarea
                  aria-label="Request body"
                  rows={7}
                  mono
                  value={req.body}
                  onChange={(e) => setReq({ ...req, body: e.target.value })}
                  placeholder={
                    req.bodyType === "json" ? '{ "name": "Ada" }' : req.bodyType === "form" ? "name=Ada&role=admin" : ""
                  }
                />
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <SegmentedControl label="Language" size="xs" value={target} onChange={setTarget} options={TARGETS} />
              <span className="ml-auto">
                <CopyButton text={code} />
              </span>
            </div>
            <pre
              className="card-flat max-h-[420px] overflow-auto p-3 font-mono text-[12.5px] leading-relaxed whitespace-pre"
              aria-label="Generated code"
            >
              {code}
            </pre>
          </div>
        )}
      </section>
      {reqError && (
        <div className="card border-[var(--danger)] p-4 text-sm" role="alert">
          <p className="font-black uppercase">Couldn't get a response</p>
          <p className="mt-1">{reqError}</p>
        </div>
      )}
      {response && (
        <section className="card flex min-w-0 flex-col gap-3 p-4">
          <div className="flex flex-wrap items-center gap-3">
            <span
              className={cn(
                "rounded-md border px-2 py-0.5 font-mono text-sm font-semibold",
                response.status < 300
                  ? "border-success/30 bg-success-muted text-success"
                  : response.status < 400
                    ? "border-warning/30 bg-[var(--warning-soft)] text-[var(--color-warning)]"
                    : "border-destructive/40 bg-danger-muted text-destructive",
              )}
            >
              {response.status} {response.statusText}
            </span>
            <span className="font-mono text-xs">
              {response.ms} ms · {formatBytes(response.size)} · {response.type || "unknown type"}
            </span>
            <span className="ml-auto">
              <CopyButton text={response.body} label="Copy body" />
            </span>
          </div>
          <Tabs
            label="Response"
            value={respTab}
            onChange={setRespTab}
            items={[
              { value: "body", label: "Body" },
              { value: "headers", label: `Headers (${response.headers.length})` },
            ]}
          />
          {respTab === "body" ? (
            <pre className="max-h-[520px] overflow-auto rounded-md border border-border bg-muted/40 p-3 font-mono text-[12.5px] leading-relaxed whitespace-pre-wrap break-all">
              {response.json ? highlightJson(response.body) : response.body || "(empty body)"}
            </pre>
          ) : (
            <div className="rounded-md border border-border p-2">
              {response.headers.map(([k, v]) => (
                <div
                  key={k}
                  className="grid grid-cols-[200px_minmax(0,1fr)] gap-3 border-b border-border py-1 font-mono text-xs last:border-0"
                >
                  <b>{k}</b>
                  <span className="break-all">{v}</span>
                </div>
              ))}
              <p className="mt-2 text-2xs text-secondary">
                Browsers only expose headers the server lists in Access-Control-Expose-Headers.
              </p>
            </div>
          )}
        </section>
      )}
      <Dialog
        open={curlOpen}
        onClose={() => setCurlOpen(false)}
        title="Import a cURL command"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCurlOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                try {
                  setReq(parseCurl(curlInput));
                  setCurlError(null);
                  setCurlOpen(false);
                } catch (err) {
                  setCurlError((err as Error).message);
                }
              }}
            >
              Import
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-2 p-4">
          <Field label="cURL" hint="In browser dev tools: Network → right-click a request → Copy as cURL">
            {(id) => (
              <Textarea
                id={id}
                rows={8}
                mono
                value={curlInput}
                onChange={(e) => setCurlInput(e.target.value)}
                placeholder="curl 'https://api.example.com' -H 'Authorization: Bearer …'"
              />
            )}
          </Field>
          {curlError && <p className="text-sm font-bold text-danger">{curlError}</p>}
        </div>
      </Dialog>
    </ToolPage>
  );
}
