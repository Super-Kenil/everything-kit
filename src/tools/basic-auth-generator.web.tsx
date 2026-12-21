"use client";

import { useMemo, useState } from "react";
import { CopyButton } from "@/components/tool/kit/buttons";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { KeyValue } from "@/components/tool/kit/display";
import { Field, Input } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { ToolPage } from "@/components/tool/kit/tool-page";

function encodeUtf8Base64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function decodeUtf8Base64(b64: string): string | null {
  try {
    const binary = atob(b64.trim());
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

export default function BasicAuthGeneratorTool() {
  const [mode, setMode] = useState<"encode" | "decode">("encode");
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("s3cr3t");
  const [rawHeader, setRawHeader] = useState("Authorization: Basic YWRtaW46czNjcjN0");

  const token = useMemo(() => encodeUtf8Base64(`${username}:${password}`), [username, password]);
  const header = `Authorization: Basic ${token}`;
  const curlSnippet = `curl -H "${header}" https://api.example.com/`;

  const decoded = useMemo(() => {
    const cleaned = rawHeader.trim().replace(/^authorization:\s*/i, "").replace(/^basic\s+/i, "");
    if (!cleaned) return null;
    const text = decodeUtf8Base64(cleaned);
    if (text === null) return { error: "Invalid Base64 Basic Auth token." as const };
    const colon = text.indexOf(":");
    if (colon < 0) {
      return { error: null, username: text, password: "", raw: text };
    }
    return {
      error: null,
      username: text.slice(0, colon),
      password: text.slice(colon + 1),
      raw: text,
    };
  }, [rawHeader]);

  useToolStatus(
    mode === "encode"
      ? `Encoded Basic Auth header (${token.length} Base64 chars)`
      : decoded?.error
        ? { text: decoded.error, tone: "error" }
        : decoded
          ? `Decoded credentials for “${decoded.username || "(empty)"}”`
          : "Paste a Basic Auth header or token",
  );

  return (
    <ToolPage>
      <SegmentedControl
        label="Mode"
        value={mode}
        onChange={setMode}
        options={[
          { value: "encode", label: "Generate header" },
          { value: "decode", label: "Decode header" },
        ]}
      />

      {mode === "encode" ? (
        <>
          <section className="card grid gap-4 p-5 sm:grid-cols-2">
            <Field label="Username">
              {(id) => (
                <Input
                  id={id}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Username…"
                  autoComplete="off"
                />
              )}
            </Field>
            <Field label="Password">
              {(id) => (
                <Input
                  id={id}
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password…"
                  autoComplete="off"
                />
              )}
            </Field>
          </section>

          <section className="card flex flex-col gap-3 p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="label">Authorization header</h2>
              <CopyButton text={header} label="Copy header" />
            </div>
            <div className="rounded-md border border-border bg-field px-3 py-2.5 font-mono text-sm font-semibold break-all">
              {header}
            </div>

            <div className="mt-2 flex items-center justify-between gap-2">
              <h2 className="label">Base64 token only</h2>
              <CopyButton size="xs" text={token} label="Copy token" />
            </div>
            <div className="rounded-md border border-border bg-field px-3 py-2 font-mono text-xs break-all">
              {token}
            </div>

            <div className="mt-2 flex items-center justify-between gap-2">
              <h2 className="label">cURL example</h2>
              <CopyButton size="xs" text={curlSnippet} label="Copy cURL" />
            </div>
            <div className="rounded-md border border-border bg-field px-3 py-2 font-mono text-xs break-all">
              {curlSnippet}
            </div>
          </section>
        </>
      ) : (
        <section className="card flex flex-col gap-4 p-5">
          <Field label="Authorization header or Base64 token" hint="Accepts “Authorization: Basic ...” or raw Base64">
            {(id) => (
              <Input
                id={id}
                value={rawHeader}
                onChange={(e) => setRawHeader(e.target.value)}
                placeholder="Authorization: Basic dXNlcjpwYXNz"
                className="font-mono"
              />
            )}
          </Field>

          {decoded?.error ? (
            <p className="text-sm font-semibold text-danger">{decoded.error}</p>
          ) : (
            decoded && (
              <dl>
                <KeyValue k="Username" v={decoded.username || "(empty)"} mono />
                <KeyValue k="Password" v={decoded.password || "(empty)"} mono />
              </dl>
            )
          )}
        </section>
      )}
    </ToolPage>
  );
}
