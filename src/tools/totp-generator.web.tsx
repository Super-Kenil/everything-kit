"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { KeyRound, RefreshCw } from "lucide-react";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { Notice } from "@/components/tool/kit/display";
import { Field, Input } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { Progress, ProgressIndicator, ProgressTrack } from "@/components/ui/progress";
import { makeQr, qrSvg } from "@/lib/utilities/qr";

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function decodeBase32(input: string): Uint8Array<ArrayBuffer> {
  const cleaned = input.toUpperCase().replace(/[\s=-]/g, "");
  if (!/^[A-Z2-7]*$/.test(cleaned)) {
    throw new Error("The secret must be Base32 (letters A–Z and digits 2–7).");
  }
  const bytes: number[] = [];
  let bits = 0;
  let value = 0;
  for (const ch of cleaned) {
    value = (value << 5) | BASE32.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Uint8Array.from(bytes);
}

function encodeBase32(bytes: Uint8Array): string {
  let out = "";
  let bits = 0;
  let value = 0;
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits) out += BASE32[(value << (5 - bits)) & 31];
  return out;
}

type HashAlg = "SHA1" | "SHA256" | "SHA512";

async function hotp(
  secret: Uint8Array<ArrayBuffer>,
  counter: number,
  digits = 6,
  alg: HashAlg = "SHA1",
): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    secret,
    { name: "HMAC", hash: `SHA-${alg.slice(3)}` },
    false,
    ["sign"],
  );
  const buf = new Uint8Array(8);
  const view = new DataView(buf.buffer);
  view.setUint32(0, Math.floor(counter / 0x100000000));
  view.setUint32(4, counter >>> 0);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, buf));
  const offset = sig[sig.length - 1] & 0x0f;
  const code =
    (((sig[offset] & 0x7f) << 24) | (sig[offset + 1] << 16) | (sig[offset + 2] << 8) | sig[offset + 3]) %
    10 ** digits;
  return String(code).padStart(digits, "0");
}

const currentStep = (ms: number, period = 30) => Math.floor(ms / 1000 / period);

function parseOtpAuth(raw: string) {
  const match = raw.trim().match(/^otpauth:\/\/(totp|hotp)\/([^?]*)\?(.*)$/i);
  if (!match) throw new Error("Not an otpauth:// URI.");
  const params = new URLSearchParams(match[3]);
  const label = decodeURIComponent(match[2]);
  const algRaw = (params.get("algorithm") ?? "SHA1").toUpperCase();
  const secret = (params.get("secret") ?? "").replace(/\s/g, "");
  decodeBase32(secret);
  return {
    type: match[1].toLowerCase() as "totp" | "hotp",
    label,
    issuer: params.get("issuer") ?? (label.includes(":") ? label.split(":")[0] : ""),
    secret,
    algorithm: (algRaw === "SHA256" || algRaw === "SHA512" ? algRaw : "SHA1") as HashAlg,
    digits: (Number(params.get("digits")) === 8 ? 8 : 6) as 6 | 8,
    period: (Number(params.get("period")) === 60 ? 60 : 30) as 30 | 60,
  };
}

export default function TotpGeneratorTool() {
  const [input, setInput] = useState("");
  const [digits, setDigits] = useState<6 | 8>(6);
  const [period, setPeriod] = useState<30 | 60>(30);
  const [algorithm, setAlgorithm] = useState<HashAlg>("SHA1");
  const [issuer, setIssuer] = useState("");
  const [account, setAccount] = useState("");
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [codes, setCodes] = useState<{ prev: string; cur: string; next: string } | null>(null);
  const qrRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 250);
    return () => clearInterval(id);
  }, []);

  const parsed = useMemo(() => {
    const trimmed = input.trim();
    if (!trimmed) return { secret: null, error: null, uri: undefined };
    try {
      if (trimmed.startsWith("otpauth://")) {
        const uri = parseOtpAuth(trimmed);
        return { secret: decodeBase32(uri.secret), error: null, uri };
      }
      const bytes = decodeBase32(trimmed);
      return {
        secret: bytes.length ? bytes : null,
        error: bytes.length < 10 ? "Short secret: most services use 16–32 Base32 characters." : null,
        uri: undefined,
      };
    } catch (err) {
      return { secret: null, error: (err as Error).message, uri: undefined };
    }
  }, [input]);

  useEffect(() => {
    if (!parsed.uri) return;
    setDigits(parsed.uri.digits);
    setPeriod(parsed.uri.period);
    setAlgorithm(parsed.uri.algorithm);
    setIssuer(parsed.uri.issuer);
    setAccount(
      parsed.uri.label.includes(":") ? parsed.uri.label.split(":").slice(1).join(":") : parsed.uri.label,
    );
  }, [parsed]);

  const step = currentStep(nowMs, period);
  useEffect(() => {
    const secret = parsed.secret;
    if (!secret) {
      setCodes(null);
      return;
    }
    let alive = true;
    void Promise.all(
      [-1, 0, 1].map((offset) => hotp(secret, currentStep((step + offset) * period * 1000, period), digits, algorithm)),
    ).then(([prev, cur, next]) => {
      if (alive) setCodes({ prev, cur, next });
    });
    return () => {
      alive = false;
    };
  }, [parsed.secret, step, period, digits, algorithm]);

  const remaining = period - ((nowMs / 1000) % period);
  const normalizedSecret = parsed.secret ? encodeBase32(parsed.secret) : "";
  const otpauthUri = useMemo(() => {
    if (!normalizedSecret) return "";
    const label = issuer ? `${issuer}:${account || "account"}` : account || "account";
    const encodedLabel = encodeURIComponent(label).replace(/%3A/g, ":");
    const qs = new URLSearchParams({ secret: normalizedSecret });
    if (issuer) qs.set("issuer", issuer);
    if (algorithm !== "SHA1") qs.set("algorithm", algorithm);
    if (digits !== 6) qs.set("digits", String(digits));
    if (period !== 30) qs.set("period", String(period));
    return `otpauth://totp/${encodedLabel}?${qs.toString()}`;
  }, [normalizedSecret, issuer, account, algorithm, digits, period]);

  useEffect(() => {
    if (!qrRef.current) return;
    qrRef.current.innerHTML = otpauthUri
      ? qrSvg(makeQr(otpauthUri, "M"), { fg: "#111111", bg: "#ffffff", margin: 2, rounded: false }, 5)
      : "";
  }, [otpauthUri]);

  useToolStatus(
    codes
      ? `Code changes in ${Math.ceil(remaining)} s`
      : parsed.error
        ? { text: parsed.error, tone: "error" }
        : "Paste a 2FA secret or otpauth:// link",
  );

  return (
    <ToolPage>
      <ToolActions>
        <Button icon={RefreshCw} onClick={() => setInput(encodeBase32(crypto.getRandomValues(new Uint8Array(20))))}>
          New secret
        </Button>
      </ToolActions>

      <Field
        label="Secret (Base32) or otpauth:// URI"
        hint="From a service's “can't scan the QR code?” option. It stays in this tab and isn't saved."
      >
        {(id) => (
          <Input
            id={id}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="JBSWY3DPEHPK3PXP"
            className="font-mono"
            autoComplete="off"
          />
        )}
      </Field>

      {parsed.error && <p className="text-sm font-semibold text-danger">{parsed.error}</p>}

      {codes && (
        <section className="card flex flex-col items-center gap-3 p-6" aria-live="polite">
          <span className="label">Current code</span>
          <div className="flex items-center gap-3">
            <span className="font-mono text-5xl font-black tracking-wider tabular-nums" data-testid="totp-code">
              {codes.cur.length === 6
                ? `${codes.cur.slice(0, 3)} ${codes.cur.slice(3)}`
                : `${codes.cur.slice(0, 4)} ${codes.cur.slice(4)}`}
            </span>
            <CopyButton text={codes.cur} iconOnly label="Copy code" />
          </div>
          <Progress
            value={Math.ceil(remaining)}
            min={0}
            max={period}
            aria-label="Time left"
            className="max-w-xs"
          >
            <ProgressTrack>
              <ProgressIndicator className={remaining < 6 ? "bg-destructive" : undefined} />
            </ProgressTrack>
          </Progress>
          <p className="font-mono text-xs text-secondary">
            previous {codes.prev} · next {codes.next}
          </p>
        </section>
      )}

      <section className="card grid grid-cols-1 gap-3 p-4 sm:grid-cols-3">
        <Field label="Digits">
          <SegmentedControl
            label="Digits"
            size="xs"
            value={String(digits)}
            onChange={(v) => setDigits(Number(v) as 6 | 8)}
            options={[
              { value: "6", label: "6" },
              { value: "8", label: "8" },
            ]}
          />
        </Field>
        <Field label="Period">
          <SegmentedControl
            label="Period"
            size="xs"
            value={String(period)}
            onChange={(v) => setPeriod(Number(v) as 30 | 60)}
            options={[
              { value: "30", label: "30 s" },
              { value: "60", label: "60 s" },
            ]}
          />
        </Field>
        <Field label="Algorithm">
          <SegmentedControl
            label="Algorithm"
            size="xs"
            value={algorithm}
            onChange={(v) => setAlgorithm(v as HashAlg)}
            options={[
              { value: "SHA1", label: "SHA-1" },
              { value: "SHA256", label: "SHA-256" },
              { value: "SHA512", label: "SHA-512" },
            ]}
          />
        </Field>
      </section>

      {normalizedSecret && (
        <section className="card flex flex-col gap-3 p-4">
          <h2 className="label flex items-center gap-1.5">
            <KeyRound className="size-3.5" strokeWidth={2.5} aria-hidden />
            {" Set up an authenticator app"}
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Issuer">
              {(id) => <Input id={id} value={issuer} onChange={(e) => setIssuer(e.target.value)} placeholder="My Service" />}
            </Field>
            <Field label="Account">
              {(id) => (
                <Input id={id} value={account} onChange={(e) => setAccount(e.target.value)} placeholder="you@example.com" />
              )}
            </Field>
          </div>
          <div className="flex flex-wrap items-start gap-4">
            <div
              ref={qrRef}
              className="w-40 shrink-0 border border-border [&_svg]:h-auto [&_svg]:w-full"
              role="img"
              aria-label="QR code for authenticator apps"
            />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <code className="font-mono text-xs break-all">{otpauthUri}</code>
              <div className="flex gap-2">
                <CopyButton text={otpauthUri} label="Copy URI" />
                <CopyButton text={normalizedSecret} label="Copy secret" />
              </div>
            </div>
          </div>
        </section>
      )}

      <Notice tone="warning">
        A 2FA secret is as sensitive as a password: anyone who has it can generate your codes. Codes are computed on-device with Web Crypto (RFC 6238); nothing is sent or stored.
      </Notice>
    </ToolPage>
  );
}
