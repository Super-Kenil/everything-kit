"use client";

import { useEffect, useState } from "react";
import { Download, KeySquare } from "lucide-react";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { Notice } from "@/components/tool/kit/display";
import { Field, Input, Textarea } from "@/components/tool/kit/inputs";
import { Select } from "@/components/tool/kit/select";
import { Tabs } from "@/components/tool/kit/tabs";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { downloadText } from "@/lib/design/helpers";
import { presetString, type ToolPreset } from "@/lib/design/helpers";

const KEY_TYPES = [
  { value: "ed25519", label: "Ed25519" },
  { value: "rsa-2048", label: "RSA 2048" },
  { value: "rsa-3072", label: "RSA 3072" },
  { value: "rsa-4096", label: "RSA 4096" },
  { value: "p256", label: "ECDSA P-256" },
  { value: "p384", label: "ECDSA P-384" },
] as const;

type KeyType = (typeof KEY_TYPES)[number]["value"];
type Generated = {
  alg: KeyType;
  publicPem: string;
  privatePem: string;
  publicJwk: JsonWebKey;
  privateJwk: JsonWebKey;
  sshPublic: string;
  sshPrivate: string;
  fingerprint: string;
};

const toB64 = (bytes: Uint8Array) => {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 32768) bin += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(bin);
};

const fromB64Url = (value: string) =>
  Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((value.length + 3) % 4)), (c) => c.charCodeAt(0));

function pem(label: string, bytes: Uint8Array): string {
  return `-----BEGIN ${label}-----\n${toB64(bytes)
    .replace(/.{64}/g, "$&\n")
    .replace(/\n$/, "")}\n-----END ${label}-----\n`;
}

const encoder = new TextEncoder();
const u32 = (n: number) => Uint8Array.of(n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};
const sshString = (value: string | Uint8Array) => {
  const bytes = typeof value === "string" ? encoder.encode(value) : value;
  return concat(u32(bytes.length), bytes);
};
const sshMpint = (value: Uint8Array) => {
  let i = 0;
  while (i < value.length - 1 && value[i] === 0) i++;
  const trimmed = value.subarray(i);
  return sshString(trimmed[0] & 128 ? concat(Uint8Array.of(0), trimmed) : trimmed);
};

const sshName = (alg: KeyType) => (alg.startsWith("rsa") ? "ssh-rsa" : alg === "ed25519" ? "ssh-ed25519" : `ecdsa-sha2-nistp${alg.slice(1)}`);

function sshBlob(alg: KeyType, pub: JsonWebKey): Uint8Array {
  const name = sshName(alg);
  if (alg.startsWith("rsa")) return concat(sshString(name), sshMpint(fromB64Url(pub.e!)), sshMpint(fromB64Url(pub.n!)));
  if (alg === "ed25519") return concat(sshString(name), sshString(fromB64Url(pub.x!)));
  return concat(sshString(name), sshString(`nistp${alg.slice(1)}`), sshString(concat(Uint8Array.of(4), fromB64Url(pub.x!), fromB64Url(pub.y!))));
}

async function fingerprint(alg: KeyType, pub: JsonWebKey): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", sshBlob(alg, pub) as BufferSource));
  return `SHA256:${toB64(digest).replace(/=+$/, "")}`;
}

async function generate(alg: KeyType, comment = ""): Promise<Generated> {
  const keyPair = await crypto.subtle.generateKey(
    (alg.startsWith("rsa")
      ? { name: "RSASSA-PKCS1-v1_5", modulusLength: Number(alg.slice(4)), publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }
      : alg === "p256" || alg === "p384"
        ? { name: "ECDSA", namedCurve: alg === "p256" ? "P-256" : "P-384" }
        : { name: "Ed25519" }) as RsaHashedKeyGenParams,
    true,
    ["sign", "verify"]
  );
  const [spki, pkcs8, publicJwk, privateJwk] = await Promise.all([
    crypto.subtle.exportKey("spki", keyPair.publicKey),
    crypto.subtle.exportKey("pkcs8", keyPair.privateKey),
    crypto.subtle.exportKey("jwk", keyPair.publicKey),
    crypto.subtle.exportKey("jwk", keyPair.privateKey),
  ]);
  const publicPem = pem("PUBLIC KEY", new Uint8Array(spki));
  const privatePem = pem("PRIVATE KEY", new Uint8Array(pkcs8));
  const sshPublic = `${sshName(alg)} ${toB64(sshBlob(alg, publicJwk))}${comment ? ` ${comment}` : ""}`;

  const random = crypto.getRandomValues(new Uint32Array(1))[0];
  let inner: Uint8Array;
  if (alg.startsWith("rsa")) inner = concat(sshString(sshName(alg)), sshMpint(fromB64Url(publicJwk.n!)), sshMpint(fromB64Url(publicJwk.e!)), sshMpint(fromB64Url(privateJwk.d!)), sshMpint(fromB64Url(privateJwk.qi!)), sshMpint(fromB64Url(privateJwk.p!)), sshMpint(fromB64Url(privateJwk.q!)));
  else if (alg === "ed25519") {
    const publicBytes = fromB64Url(publicJwk.x!);
    inner = concat(sshString(sshName(alg)), sshString(publicBytes), sshString(concat(fromB64Url(privateJwk.d!), publicBytes)));
  } else inner = concat(sshString(sshName(alg)), sshString(`nistp${alg.slice(1)}`), sshString(concat(Uint8Array.of(4), fromB64Url(publicJwk.x!), fromB64Url(publicJwk.y!))), sshMpint(fromB64Url(privateJwk.d!)));
  let check = concat(u32(random), u32(random), inner, sshString(comment));
  const pad = (8 - (check.length % 8)) % 8;
  check = concat(check, Uint8Array.from({ length: pad }, (_, i) => i + 1));
  const container = concat(encoder.encode("openssh-key-v1\0"), sshString("none"), sshString("none"), sshString(new Uint8Array(0)), u32(1), sshString(sshBlob(alg, publicJwk)), sshString(check));
  const sshPrivate = `-----BEGIN OPENSSH PRIVATE KEY-----\n${toB64(container)
    .replace(/.{70}/g, "$&\n")
    .replace(/\n$/, "")}\n-----END OPENSSH PRIVATE KEY-----\n`;

  return { alg, publicPem, privatePem, publicJwk, privateJwk, sshPublic, sshPrivate, fingerprint: await fingerprint(alg, publicJwk) };
}

function Output({ label, value, file }: { label: string; value: string; file: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="label">{label}</span>
        <div className="flex gap-2">
          <CopyButton text={value} />
          <Button size="sm" icon={Download} onClick={() => downloadText(value.endsWith("\n") ? value : `${value}\n`, file)}>
            {file}
          </Button>
        </div>
      </div>
      <Textarea readOnly value={value} rows={Math.min(12, value.split("\n").length + 1)} mono aria-label={label} className="text-[11px]" />
    </div>
  );
}

export default function KeyGenerator({ preset }: { preset?: ToolPreset }) {
  const [alg, setAlg] = useState<KeyType>(() => presetString(preset, "alg", KEY_TYPES.map((k) => k.value)) ?? "ed25519");
  const [view, setView] = useState<"ssh" | "pem" | "jwk">(() => presetString(preset, "view", ["ssh", "pem", "jwk"] as const) ?? "ssh");
  const [comment, setComment] = useState("");
  const [result, setResult] = useState<Generated | null>(null);
  const [busy, setBusy] = useState(false);
  const [ed25519, setEd25519] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    crypto.subtle
      .generateKey({ name: "Ed25519" }, false, ["sign", "verify"])
      .then(
        () => true,
        () => false
      )
      .then((ok) => {
        setEd25519(ok);
        if (!ok) setAlg((current) => (current === "ed25519" ? "rsa-3072" : current));
      });
  }, []);

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      setResult(await generate(alg, comment.trim()));
    } catch {
      setError("This browser couldn't generate that key type.");
    } finally {
      setBusy(false);
    }
  };

  useToolStatus(error ? { text: error, tone: "error" } : busy ? { text: alg.startsWith("rsa") ? "Generating (RSA can take a few seconds)…" : "Generating…", tone: "busy" } : result ? `${KEY_TYPES.find((k) => k.value === result.alg)?.label} · ${result.fingerprint}` : "Choose a key type and generate");

  const file = result ? (result.alg === "ed25519" ? "id_ed25519" : result.alg.startsWith("rsa") ? "id_rsa" : "id_ecdsa") : "id";

  return (
    <ToolPage>
      <ToolActions>
        <Button variant="primary" icon={KeySquare} loading={busy} onClick={() => void run()}>
          {result ? "Generate new" : "Generate key pair"}
        </Button>
      </ToolActions>
      <section className="card grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
        <Field label="Key type">
          {(id) => (
            <Select id={id} value={alg} onChange={(e) => setAlg(e.target.value as KeyType)}>
              {KEY_TYPES.map((k) => (
                <option value={k.value} disabled={k.value === "ed25519" && !ed25519} key={k.value}>
                  {k.label}
                  {k.value === "ed25519" ? (ed25519 ? " (recommended)" : " (not supported here)") : ""}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Comment" hint="Usually you@machine (SSH only).">
          {(id) => <Input id={id} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="you@laptop" />}
        </Field>
      </section>
      {error && <p className="text-sm font-semibold text-danger">{error}</p>}
      {result && (
        <>
          <Tabs label="Format" value={view} onChange={setView} items={[{ value: "ssh", label: "OpenSSH" }, { value: "pem", label: "PEM" }, { value: "jwk", label: "JWK" }]} className="border-b border-border" />
          <section className="card flex flex-col gap-4 p-4">
            {view === "ssh" && (
              <>
                <Output label="Public key (authorized_keys, GitHub, servers)" value={result.sshPublic} file={`${file}.pub`} />
                <Output label="Private key (~/.ssh)" value={result.sshPrivate} file={file} />
                <p className="font-mono text-xs">Fingerprint: {result.fingerprint}</p>
                <p className="text-xs text-secondary">
                  Save the private key to <code>~/.ssh/{file}</code> and run <code>chmod 600 ~/.ssh/{file}</code>. It isn't passphrase-protected; add one with <code>ssh-keygen -p -f ~/.ssh/{file}</code>.
                </p>
              </>
            )}
            {view === "pem" && (
              <>
                <Output label="Public key (SPKI)" value={result.publicPem} file="public.pem" />
                <Output label="Private key (PKCS#8)" value={result.privatePem} file="private.pem" />
              </>
            )}
            {view === "jwk" && (
              <>
                <Output label="Public JWK" value={JSON.stringify(result.publicJwk, null, 2)} file="public.jwk.json" />
                <Output label="Private JWK" value={JSON.stringify(result.privateJwk, null, 2)} file="private.jwk.json" />
              </>
            )}
          </section>
        </>
      )}
      <Notice>Keys are generated by your browser's Web Crypto with a secure random source and exist only in this tab. Keep private keys private, never paste them into websites.</Notice>
    </ToolPage>
  );
}
