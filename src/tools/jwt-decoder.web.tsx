"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ShieldAlert } from "lucide-react";
import { CopyButton } from "@/components/tool/kit/buttons";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { Badge, Notice } from "@/components/tool/kit/display";
import { useTextHandoff } from "@/components/tool/kit/files";
import { Input } from "@/components/tool/kit/inputs";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { Pane } from "@/components/tool/kit/transform";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { ToolPreset } from "@/lib/design/helpers";

class JwtError extends Error {
  part: string;
  constructor(message: string, part: string) {
    super(message);
    this.part = part;
  }
}

const base64UrlToBytes = (value: string): Uint8Array => {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "===".slice((normalized.length + 3) % 4);
  const bin = atob(padded);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};

const bytesToBase64Url = (bytes: Uint8Array): string => {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

function decodePart(part: string, name: string): unknown {
  let bytes: Uint8Array;
  try {
    bytes = base64UrlToBytes(part);
  } catch {
    throw new JwtError(`The ${name} is not valid Base64URL.`, name);
  }
  const text = new TextDecoder().decode(bytes);
  try {
    return JSON.parse(text);
  } catch {
    throw new JwtError(`The ${name} decodes but is not valid JSON.`, name);
  }
}

const CLAIM_NAMES: Record<string, string> = {
  iss: "Issuer",
  sub: "Subject",
  aud: "Audience",
  exp: "Expires at",
  nbf: "Not valid before",
  iat: "Issued at",
  jti: "JWT ID",
  auth_time: "Authenticated at",
  azp: "Authorized party",
  scope: "Scope",
  nonce: "Nonce",
  alg: "Signing algorithm",
  typ: "Token type",
  kid: "Key ID",
};

function relativeFrom(date: Date): string {
  const diff = date.getTime() - Date.now();
  const abs = Math.abs(diff);
  const units: [number, string][] = [
    [31557600000, "year"],
    [2629800000, "month"],
    [604800000, "week"],
    [86400000, "day"],
    [3600000, "hour"],
    [60000, "minute"],
  ];
  const [ms, unit] = units.find(([ms]) => abs >= ms) ?? [1000, "second"];
  const n = Math.round(abs / ms);
  return `${n} ${unit}${n === 1 ? "" : "s"} ${diff < 0 ? "ago" : "from now"}`;
}

function decodeJwt(token: string, now = Date.now()) {
  const raw = token.trim().replace(/^Bearer\s+/i, "");
  if (!raw) throw new JwtError("Paste a token to decode.", "structure");
  const parts = raw.split(".");
  if (parts.length === 5) throw new JwtError("This looks like an encrypted JWE (5 parts). Encrypted tokens cannot be decoded without the key.", "structure");
  if (parts.length !== 3) throw new JwtError(`A JWT has 3 parts separated by dots; this has ${parts.length}.`, "structure");
  const header = decodePart(parts[0], "header");
  if (typeof header !== "object" || header === null || Array.isArray(header)) throw new JwtError("The header must be a JSON object.", "header");
  const payload = decodePart(parts[1], "payload");
  const times: { claim: string; value: number; date: Date }[] = [];
  let expired: boolean | null = null;
  let notYetValid: boolean | null = null;
  if (payload && typeof payload === "object" && !Array.isArray(payload)) {
    const claims = payload as Record<string, unknown>;
    for (const claim of ["iat", "nbf", "exp", "auth_time"]) {
      const value = claims[claim];
      if (typeof value === "number" && Number.isFinite(value)) times.push({ claim, value, date: new Date(1000 * value) });
    }
    if (typeof claims.exp === "number") expired = 1000 * claims.exp < now;
    if (typeof claims.nbf === "number") notYetValid = 1000 * claims.nbf > now;
  }
  return { header: header as Record<string, unknown>, payload, signature: parts[2], parts, times, expired, notYetValid };
}

function Highlight({ value }: { value: unknown }) {
  const json = JSON.stringify(value, null, 2) ?? "undefined";
  const html = json
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"((?:[^"\\]|\\.)*)"(\s*:)?/g, (m, _s, colon) => (colon ? `<span class="text-[var(--syn-key)]">${m.slice(0, -colon.length)}</span>${colon}` : `<span class="text-[var(--syn-str)]">${m}</span>`))
    .replace(/\b(true|false|null)\b/g, '<span class="text-[var(--syn-fn)]">$1</span>')
    .replace(/(?<![\w"])(-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)/gi, '<span class="text-[var(--syn-num)]">$1</span>');
  return <pre className="overflow-auto p-3 font-mono text-[12.5px] leading-[20px] whitespace-pre-wrap break-all text-primary" dangerouslySetInnerHTML={{ __html: html }} />;
}

function Verify({ jwt }: { jwt: ReturnType<typeof decodeJwt> }) {
  const [secret, setSecret] = useState("");
  const [valid, setValid] = useState<boolean | null>(null);
  const alg = String(jwt.header.alg ?? "");
  const hash = { HS256: "SHA-256", HS384: "SHA-384", HS512: "SHA-512" }[alg];

  useEffect(() => {
    if (!secret || !hash) {
      setValid(null);
      return;
    }
    let alive = true;
    (async () => {
      const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash }, false, ["sign"]);
      const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${jwt.parts[0]}.${jwt.parts[1]}`)));
      if (alive) setValid(bytesToBase64Url(sig) === jwt.parts[2]);
    })();
    return () => {
      alive = false;
    };
  }, [secret, hash, jwt]);

  if (!hash)
    return (
      <p className="text-xs text-muted">
        Signature verification here supports HMAC tokens (HS256/384/512). This token uses {alg || "an unknown algorithm"}.
      </p>
    );
  return (
    <div className="flex flex-col gap-2">
      <label className="text-xs text-secondary" htmlFor="jwt-secret">
        Verify with shared secret ({alg}): computed on-device with Web Crypto
      </label>
      <div className="flex items-center gap-2">
        <Input id="jwt-secret" type="password" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder="Secret" className="font-mono" autoComplete="off" />
        {valid === true && (
          <Badge tone="success">
            <span className="mr-1">✓</span> Signature valid
          </Badge>
        )}
        {valid === false && (
          <Badge tone="danger">
            <span className="mr-1">✕</span> Invalid
          </Badge>
        )}
      </div>
    </div>
  );
}

const SAMPLE =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkFkYSBMb3ZlbGFjZSIsInJvbGUiOiJhZG1pbiIsImlhdCI6MTc1OTU3MjgwMCwiZXhwIjoxOTE3MzM5MjAwfQ.E3wSB2OFFn7mbo4w3J7KNaExbU4b3ukFZGcNOTX6yUo";

export default function JwtDecoder({ preset }: { preset?: ToolPreset }) {
  const [token, setToken] = useState("");
  useTextHandoff((text) => setToken(text.trim()));

  const result = useMemo(() => {
    if (!token.trim()) return null;
    try {
      return { ok: true as const, jwt: decodeJwt(token) };
    } catch (e) {
      return { ok: false as const, error: e instanceof JwtError ? e.message : "This token could not be decoded." };
    }
  }, [token]);

  useToolStatus(result ? (result.ok ? { text: "Decoded on-device · signature not verified", tone: "info" as const } : { text: result.error, tone: "error" as const }) : "Paste a JWT");

  const parts = token.trim().replace(/^Bearer\s+/i, "").split(".");
  const claims = result?.ok && result.jwt.payload && typeof result.jwt.payload === "object" ? (result.jwt.payload as Record<string, unknown>) : null;

  return (
    <ToolPage wide>
      <Notice tone="warning" title="Decoding does not verify the signature.">
        Anyone can create a token with any claims. Only trust a JWT after your server verifies its signature. This token never leaves your browser.
      </Notice>
      <div className="grid gap-4 lg:grid-cols-2">
        <Pane
          title="Encoded token"
          onClear={() => setToken("")}
          actions={
            token ? undefined : (
              <ShadcnButton
                type="button"
                variant="link"
                size="xs"
                className="mr-1 h-auto p-0 text-2xs text-primary"
                onClick={() => setToken(SAMPLE)}
              >
                Sample
              </ShadcnButton>
            )
          }
        >
          <div className="relative min-h-[220px] flex-1 bg-inset">
            <Textarea
              aria-label="JWT"
              value={token}
              onValueChange={setToken}
              spellCheck={false}
              placeholder="eyJhbGciOi…"
              className="absolute inset-0 z-10 min-h-0 resize-none rounded-none border-0 bg-transparent p-3 font-mono text-[12.5px] leading-[20px] break-all text-transparent shadow-none caret-[var(--text-primary)] placeholder:text-muted focus-visible:ring-0 dark:bg-transparent md:text-[12.5px]"
            />
            <div aria-hidden className="pointer-events-none p-3 font-mono text-[12.5px] leading-[20px] break-all">
              {parts.map((part, i) => (
                <span key={i}>
                  <span className={i === 0 ? "text-[#ec8a8a]" : i === 1 ? "text-[#c49cf0]" : i === 2 ? "text-[var(--syn-fn)]" : "text-secondary"}>{part}</span>
                  {i < parts.length - 1 && <span className="text-muted">.</span>}
                </span>
              ))}
            </div>
          </div>
          {result && !result.ok && (
            <p role="alert" className="border-t border-danger/20 bg-danger-muted px-3 py-2 text-xs text-danger">
              {result.error}
            </p>
          )}
        </Pane>
        <div className="flex flex-col gap-4">
          <Pane title="Header" actions={result?.ok && <CopyButton iconOnly size="xs" label="Copy header" text={JSON.stringify(result.jwt.header, null, 2)} />}>
            {result?.ok ? <Highlight value={result.jwt.header} /> : <p className="p-3 text-xs text-muted">-</p>}
          </Pane>
          <Pane
            title="Payload"
            meta={result?.ok && result.jwt.expired !== null ? (result.jwt.expired ? "expired" : "not expired") : undefined}
            actions={result?.ok && <CopyButton iconOnly size="xs" label="Copy payload" text={JSON.stringify(result.jwt.payload, null, 2)} />}
          >
            {result?.ok ? <Highlight value={result.jwt.payload} /> : <p className="p-3 text-xs text-muted">-</p>}
          </Pane>
        </div>
      </div>
      {result?.ok && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="card-flat p-3">
            <h2 className="mb-2 text-2xs font-medium tracking-wider text-muted uppercase">Claims</h2>
            <dl className="text-sm">
              {claims &&
                Object.entries(claims).map(([key, value]) => {
                  const time = result.jwt.times.find((t) => t.claim === key);
                  return (
                    <div className="grid grid-cols-[110px_1fr] gap-3 border-b border-subtle py-1.5 last:border-0" key={key}>
                      <dt className="truncate font-mono text-xs text-[var(--syn-key)]" title={CLAIM_NAMES[key]}>
                        {key}
                        {CLAIM_NAMES[key] && <span className="block font-sans text-2xs text-muted">{CLAIM_NAMES[key]}</span>}
                      </dt>
                      <dd className="min-w-0 break-all text-xs text-primary">
                        {time ? (
                          <>
                            {time.date.toLocaleString()} <span className="text-muted">({relativeFrom(time.date)})</span>
                            {key === "exp" && result.jwt.expired && (
                              <Badge tone="danger" className="ml-2">
                                Expired
                              </Badge>
                            )}
                            {key === "nbf" && result.jwt.notYetValid && (
                              <Badge tone="warning" className="ml-2">
                                Not yet valid
                              </Badge>
                            )}
                          </>
                        ) : (
                          <span className="font-mono">{typeof value === "string" ? value : JSON.stringify(value)}</span>
                        )}
                      </dd>
                    </div>
                  );
                })}
            </dl>
          </section>
          <section className="card-flat flex flex-col gap-3 p-3">
            <h2 className="flex items-center gap-1.5 text-2xs font-medium tracking-wider text-muted uppercase">
              <ShieldAlert className="size-3" aria-hidden /> Signature
            </h2>
            <p className="font-mono text-xs break-all text-[var(--syn-fn)]">{result.jwt.signature || "(none)"}</p>
            {String(result.jwt.header.alg).toLowerCase() === "none" && (
              <p className="flex items-center gap-1.5 text-xs text-warning">
                <AlertTriangle className="size-3.5" /> “alg: none” means the token is unsigned.
              </p>
            )}
            <Verify jwt={result.jwt} />
          </section>
        </div>
      )}
    </ToolPage>
  );
}
