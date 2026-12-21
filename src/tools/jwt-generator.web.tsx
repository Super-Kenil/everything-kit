"use client";

import { useEffect, useState } from "react";
import { KeyRound } from "lucide-react";
import { CopyButton } from "@/components/tool/kit/buttons";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { Notice } from "@/components/tool/kit/display";
import { useDebounced } from "@/components/tool/kit/hooks";
import { Field, Input, Textarea } from "@/components/tool/kit/inputs";
import { Select } from "@/components/tool/kit/select";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { Button } from "@/components/ui/button";

const ALGORITHMS = ["HS256", "HS384", "HS512", "RS256", "RS384", "RS512", "PS256", "ES256", "ES384", "EdDSA"];
const encoder = new TextEncoder();

function base64Url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 32768) bin += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const encodeJson = (value: unknown) => base64Url(encoder.encode(JSON.stringify(value)));
const hashFor = (alg: string) => `SHA-${alg.slice(2) === "DSA" ? "512" : alg.slice(2)}`;

async function signJwt(header: Record<string, unknown>, payload: Record<string, unknown>, keyText: string, alg: string): Promise<string> {
  const fullHeader = { ...header, alg, typ: header.typ ?? "JWT" };
  const signingInput = `${encodeJson(fullHeader)}.${encodeJson(payload)}`;
  const { importParams, signParams } = alg.startsWith("HS")
    ? { importParams: { name: "HMAC", hash: hashFor(alg) } as RsaHashedImportParams | HmacImportParams, signParams: "HMAC" as AlgorithmIdentifier }
    : alg.startsWith("RS")
      ? { importParams: { name: "RSASSA-PKCS1-v1_5", hash: hashFor(alg) } as RsaHashedImportParams, signParams: "RSASSA-PKCS1-v1_5" as AlgorithmIdentifier }
      : alg.startsWith("PS")
        ? { importParams: { name: "RSA-PSS", hash: hashFor(alg) } as RsaHashedImportParams, signParams: { name: "RSA-PSS", saltLength: Number(alg.slice(2)) / 8 } as RsaPssParams }
        : alg.startsWith("ES")
          ? { importParams: { name: "ECDSA", namedCurve: alg === "ES256" ? "P-256" : "P-384" } as EcKeyImportParams, signParams: { name: "ECDSA", hash: hashFor(alg) } as EcdsaParams }
          : { importParams: { name: "Ed25519" } as AlgorithmIdentifier, signParams: "Ed25519" as AlgorithmIdentifier };

  let key: CryptoKey;
  try {
    key = alg.startsWith("HS")
      ? await crypto.subtle.importKey("raw", encoder.encode(keyText), importParams, false, ["sign"])
      : await crypto.subtle.importKey("pkcs8", pemBytes(keyText, "PRIVATE KEY") as BufferSource, importParams, false, ["sign"]);
  } catch (e) {
    if ((e as Error).message.startsWith("Paste")) throw e;
    throw new Error(`This key doesn’t match ${alg}. Use a PKCS#8 “PRIVATE KEY” of the right type.`);
  }
  const signature = new Uint8Array(await crypto.subtle.sign(signParams, key, encoder.encode(signingInput)));
  return `${signingInput}.${base64Url(signature)}`;
}

function pemBytes(text: string, label: string): Uint8Array {
  const match = text.match(new RegExp(`-----BEGIN ${label}-----([\\s\\S]+?)-----END ${label}-----`));
  if (!match) throw new Error(`Paste a PEM ${label} (-----BEGIN ${label}-----).`);
  return Uint8Array.from(atob(match[1].replace(/\s+/g, "")), (c) => c.charCodeAt(0));
}

const now = () => Math.floor(Date.now() / 1000);

export default function JwtGenerator() {
  const [alg, setAlg] = useState("HS256");
  const [header, setHeader] = useState('{\n  "typ": "JWT"\n}');
  const [payload, setPayload] = useState(() => JSON.stringify({ sub: "1234567890", name: "Ada Lovelace", iat: now(), exp: now() + 3600 }, null, 2));
  const [key, setKey] = useState("your-256-bit-secret");
  const [token, setToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const debounced = useDebounced({ alg, header, payload, key }, 250);

  useEffect(() => {
    let alive = true;
    (async () => {
      let h: Record<string, unknown>;
      let p: Record<string, unknown>;
      try {
        h = JSON.parse(debounced.header);
        p = JSON.parse(debounced.payload);
      } catch (e) {
        throw new Error(`Invalid JSON: ${(e as Error).message}`);
      }
      if (!debounced.key) throw new Error(debounced.alg.startsWith("HS") ? "Enter a secret." : "Paste a PEM private key.");
      return signJwt(h, p, debounced.key, debounced.alg);
    })().then(
      (value) => {
        if (!alive) return;
        setToken(value);
        setError(null);
      },
      (e) => {
        if (!alive) return;
        setToken("");
        setError((e as Error).message);
      }
    );
    return () => {
      alive = false;
    };
  }, [debounced]);

  const setClaim = (claim: string, value: number) => {
    try {
      setPayload(JSON.stringify({ ...JSON.parse(payload), [claim]: value }, null, 2));
    } catch {
      // ignore malformed JSON while editing
    }
  };

  useToolStatus(error ? { text: error, tone: "error" } : token ? `Signed with ${alg} · ${token.length} characters` : "");

  const [head, body, signature] = token.split(".");

  return (
    <ToolPage wide>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card flex flex-col gap-3 p-4">
          <Field label="Algorithm">
            {(id) => (
              <Select
                id={id}
                value={alg}
                onChange={(e) => {
                  const next = e.target.value;
                  setAlg(next);
                  if (!next.startsWith("HS") && !key.includes("BEGIN")) setKey("");
                }}
              >
                {ALGORITHMS.map((a) => (
                  <option value={a} key={a}>
                    {a}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Header">{(id) => <Textarea id={id} rows={4} mono value={header} onChange={(e) => setHeader(e.target.value)} />}</Field>
          <Field label="Payload">{(id) => <Textarea id={id} rows={9} mono value={payload} onChange={(e) => setPayload(e.target.value)} />}</Field>
          <div className="flex flex-wrap gap-1.5">
            <Button type="button" variant="outline" size="xs" className="rounded-full" onClick={() => setClaim("iat", now())}>
              iat = now
            </Button>
            {[
              ["exp +1h", 3600],
              ["exp +1d", 86400],
              ["exp +30d", 2592000],
            ].map(([label, seconds]) => (
              <Button type="button" variant="outline" size="xs" className="rounded-full" onClick={() => setClaim("exp", now() + Number(seconds))} key={label}>
                {label}
              </Button>
            ))}
            <Button type="button" variant="outline" size="xs" className="rounded-full" onClick={() => setClaim("nbf", now())}>
              nbf = now
            </Button>
          </div>
          {alg.startsWith("HS") ? (
            <Field label="Secret">{(id) => <Input id={id} value={key} onChange={(e) => setKey(e.target.value)} className="font-mono" autoComplete="off" />}</Field>
          ) : (
            <Field label="Private key (PKCS#8 PEM)" hint="Generate one with the Key Pair Generator (PEM tab).">
              {(id) => <Textarea id={id} rows={6} mono value={key} onChange={(e) => setKey(e.target.value)} placeholder="-----BEGIN PRIVATE KEY-----" className="text-[11px]" />}
            </Field>
          )}
        </section>
        <section className="card flex flex-col gap-3 p-4">
          <div className="flex items-center justify-between">
            <span className="label flex items-center gap-1.5">
              <KeyRound className="size-3.5" strokeWidth={2.5} aria-hidden /> Token
            </span>
            <CopyButton text={token} disabled={!token} />
          </div>
          {error ? (
            <p className="text-sm font-semibold text-danger">{error}</p>
          ) : (
            <p className="font-mono text-xs break-all" aria-label="Signed token">
              <span className="text-[var(--syn-key)]">{head}</span>.<span className="text-[var(--syn-str)]">{body}</span>.<span className="text-[var(--syn-fn)]">{signature}</span>
            </p>
          )}
          <Notice tone="warning">Tokens signed here are real. Don’t use production secrets in a browser you don’t trust, although nothing leaves this page.</Notice>
        </section>
      </div>
    </ToolPage>
  );
}
