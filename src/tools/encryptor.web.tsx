"use client";

import { useState } from "react";
import { Download, Eye, EyeOff, FileLock2, Lock, LockOpen, X } from "lucide-react";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ErrorNotice, Notice } from "@/components/tool/kit/display";
import { FileDropZone } from "@/components/tool/kit/files";
import { Field, Input, Textarea } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Tabs } from "@/components/tool/kit/tabs";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { downloadBlob, formatBytes, presetString, type ToolPreset } from "@/lib/text/helpers";
import { useIncomingFiles } from "@/lib/use-files";

const MAGIC = [69, 86, 82, 89]; // "EVRY"
const ITERATIONS = 600_000;

class CryptoFormatError extends Error {
  code: string;
  constructor(message: string, code: string) {
    super(message);
    this.code = code;
  }
}

async function deriveKey(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<CryptoKey> {
  const raw = await crypto.subtle.importKey("raw", new TextEncoder().encode(password.normalize("NFC")), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    raw,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

function isEvryHeader(bytes: Uint8Array): boolean {
  return bytes.length > 53 && MAGIC.every((b, i) => bytes[i] === b) && bytes[4] === 1;
}

async function encryptBytes(data: Uint8Array, password: string, name = "", iterations = ITERATIONS): Promise<Uint8Array<ArrayBuffer>> {
  if (!password) throw new CryptoFormatError("Enter a password.", "password");
  const salt = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(16)));
  const iv = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(12)));
  const header = new Uint8Array(new ArrayBuffer(37));
  header.set(MAGIC);
  header[4] = 1;
  new DataView(header.buffer).setUint32(5, iterations);
  header.set(salt, 9);
  header.set(iv, 25);

  const nameBytes = new TextEncoder().encode(name).subarray(0, 65535);
  const payload = new Uint8Array(new ArrayBuffer(2 + nameBytes.length + data.length));
  new DataView(payload.buffer).setUint16(0, nameBytes.length);
  payload.set(nameBytes, 2);
  payload.set(data, 2 + nameBytes.length);

  const key = await deriveKey(password, salt, iterations);
  const encrypted = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: header }, key, payload));
  const out = new Uint8Array(new ArrayBuffer(37 + encrypted.length));
  out.set(header);
  out.set(encrypted, 37);
  return out;
}

async function decryptBytes(bytes: Uint8Array, password: string): Promise<{ name: string; data: Uint8Array<ArrayBuffer> }> {
  if (!isEvryHeader(bytes)) throw new CryptoFormatError("This isn’t a file encrypted with this tool (format EVRY v1).", "format");
  const header = new Uint8Array(bytes.slice(0, 37).buffer);
  const iterations = new DataView(bytes.buffer, bytes.byteOffset).getUint32(5);
  if (iterations < 1000 || iterations > 10_000_000) throw new CryptoFormatError("The file header is damaged.", "format");
  const salt = new Uint8Array(bytes.slice(9, 25).buffer);
  const iv = new Uint8Array(bytes.slice(25, 37).buffer);
  const cipher = new Uint8Array(bytes.slice(37).buffer);

  const key = await deriveKey(password, salt, iterations);
  let decrypted: Uint8Array;
  try {
    decrypted = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData: header }, key, cipher));
  } catch {
    throw new CryptoFormatError("Wrong password, or the file was changed after it was encrypted.", "password");
  }
  const nameLen = new DataView(decrypted.buffer).getUint16(0);
  const name = new TextDecoder().decode(decrypted.subarray(2, 2 + nameLen));
  const data = new Uint8Array(decrypted.slice(2 + nameLen).buffer);
  return { name, data };
}

async function encryptTextToB64(text: string, password: string): Promise<string> {
  const bytes = await encryptBytes(new TextEncoder().encode(text), password, "");
  let s = "";
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(s);
}

async function decryptB64ToText(b64: string, password: string): Promise<string> {
  let bytes: Uint8Array;
  try {
    bytes = Uint8Array.from(atob(b64.trim().replace(/\s+/g, "")), (c) => c.charCodeAt(0));
  } catch {
    throw new CryptoFormatError("That isn’t valid Base64 ciphertext.", "format");
  }
  const { data } = await decryptBytes(bytes, password);
  return new TextDecoder().decode(data);
}

function PasswordField({ value, onChange, label, confirm }: { value: string; onChange: (v: string) => void; label: string; confirm?: boolean }) {
  const [show, setShow] = useState(false);
  return (
    <Field label={label}>
      {(id) => (
        <div className="flex gap-2">
          <Input
            id={id}
            type={show ? "text" : "password"}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            autoComplete={confirm ? "new-password" : "off"}
            className="flex-1 font-mono"
          />
          <Button variant="ghost" icon={show ? EyeOff : Eye} aria-label={show ? "Hide password" : "Show password"} onClick={() => setShow(!show)} />
        </div>
      )}
    </Field>
  );
}

export default function EncryptorTool({ preset }: { preset?: ToolPreset }) {
  const [tab, setTab] = useState<"file" | "text">(() => presetString(preset, "tab", ["file", "text"] as const) ?? "file");
  const [dir, setDir] = useState<"encrypt" | "decrypt">(() => presetString(preset, "dir", ["encrypt", "decrypt"] as const) ?? "encrypt");
  const [file, setFile] = useState<File | null>(null);
  const [textIn, setTextIn] = useState("");
  const [textOut, setTextOut] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const openFile = async (f: File) => {
    setFile(f);
    setSuccess(null);
    setError(null);
    const head = new Uint8Array(await f.slice(0, 64).arrayBuffer());
    setDir(isEvryHeader(head) ? "decrypt" : "encrypt");
  };

  useIncomingFiles(async (files) => {
    const f = files[0];
    if (!f) return;
    if (tab === "text" && f.type.startsWith("text/")) {
      setTextIn(await f.text());
    } else {
      await openFile(f);
    }
  });

  const mismatch = dir === "encrypt" && password !== confirm;
  const ready = Boolean(password) && !mismatch && (tab === "file" ? Boolean(file) : Boolean(textIn.trim()));

  const run = async () => {
    if (!ready) return;
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      if (tab === "text") {
        const res = dir === "encrypt" ? await encryptTextToB64(textIn, password) : await decryptB64ToText(textIn, password);
        setTextOut(res);
        setSuccess(dir === "encrypt" ? "Encrypted: share the text and tell the recipient the password separately." : "Decrypted");
      } else if (file) {
        const raw = new Uint8Array(await file.arrayBuffer());
        if (dir === "encrypt") {
          const enc = await encryptBytes(raw, password, file.name);
          downloadBlob(new Blob([enc], { type: "application/octet-stream" }), `${file.name}.enc`);
          setSuccess(`Encrypted ${formatBytes(file.size)} → ${file.name}.enc`);
        } else {
          const dec = await decryptBytes(raw, password);
          const name = dec.name || file.name.replace(/\.enc$/i, "") || "decrypted";
          downloadBlob(new Blob([dec.data]), name);
          setSuccess(`Decrypted → ${name} (${formatBytes(dec.data.length)})`);
        }
      }
    } catch (e) {
      setError((e as Error).message || "That didn’t work.");
    } finally {
      setBusy(false);
    }
  };

  useToolStatus(
    error
      ? { text: error, tone: "error" }
      : busy
        ? { text: dir === "encrypt" ? "Encrypting…" : "Decrypting…", tone: "busy" }
        : success
          ? { text: success, tone: "info" }
          : "AES-256-GCM · PBKDF2-SHA-256 · 600,000 iterations",
  );

  return (
    <ToolPage>
      <ToolActions>
        <Button variant="primary" icon={dir === "encrypt" ? Lock : LockOpen} loading={busy} disabled={!ready} onClick={() => void run()}>
          {dir === "encrypt" ? "Encrypt" : "Decrypt"}
        </Button>
      </ToolActions>

      <Tabs
        label="Input"
        value={tab}
        onChange={(next) => (setTab(next), setSuccess(null), setError(null))}
        items={[
          { value: "file", label: "File" },
          { value: "text", label: "Text" },
        ]}
        className="border-b border-border"
      />

      <SegmentedControl
        label="Direction"
        value={dir}
        onChange={(next) => (setDir(next), setSuccess(null), setTextOut(""))}
        options={[
          { value: "encrypt", label: "Encrypt" },
          { value: "decrypt", label: "Decrypt" },
        ]}
      />

      {tab === "file" ? (
        file ? (
          <section className="card flex items-center gap-3 p-4">
            <FileLock2 className="size-5 shrink-0" strokeWidth={2.5} aria-hidden />
            <span className="min-w-0 flex-1 truncate font-semibold">{file.name}</span>
            <span className="font-mono text-xs">{formatBytes(file.size)}</span>
            <Button size="sm" variant="ghost" icon={X} onClick={() => setFile(null)}>
              Remove
            </Button>
          </section>
        ) : (
          <FileDropZone
            onFiles={(files) => files[0] && void openFile(files[0])}
            title="Drop any file"
            hint="Encrypt it into a .enc file, or drop a .enc file made here to decrypt it."
            icon={FileLock2}
          />
        )
      ) : (
        <Field label={dir === "encrypt" ? "Text to encrypt" : "Encrypted text (Base64)"}>
          {(id) => <Textarea id={id} rows={6} value={textIn} onChange={(e) => setTextIn(e.target.value)} mono={dir === "decrypt"} />}
        </Field>
      )}

      <section className="card grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
        <PasswordField label="Password" value={password} onChange={setPassword} confirm={dir === "encrypt"} />
        {dir === "encrypt" && (
          <div>
            <PasswordField label="Confirm password" value={confirm} onChange={setConfirm} confirm />
            {mismatch && confirm && <p className="mt-1 text-xs font-semibold text-danger">Passwords don’t match.</p>}
          </div>
        )}
        {dir === "encrypt" && password && password.length < 10 && (
          <p className="text-xs text-secondary sm:col-span-2">Use a long passphrase: anyone with the encrypted file can try passwords offline.</p>
        )}
      </section>

      {error && (
        <ErrorNotice
          error={{
            title: `Couldn’t ${dir}.`,
            reason: error,
            action: dir === "decrypt" ? "Check the password. Files must have been encrypted with this tool." : "Try again.",
          }}
          onDismiss={() => setError(null)}
        />
      )}

      {success && (
        <p className="rounded-md border border-success/30 bg-success-muted p-3 text-sm font-semibold text-success" role="status">
          {success}
        </p>
      )}

      {tab === "text" && textOut && (
        <section className="card flex flex-col gap-2 p-4">
          <div className="flex items-center justify-between">
            <span className="label">{dir === "encrypt" ? "Encrypted (Base64)" : "Decrypted text"}</span>
            <div className="flex gap-2">
              <CopyButton text={textOut} />
              <Button
                size="sm"
                icon={Download}
                onClick={() => downloadBlob(new Blob([textOut], { type: "text/plain" }), dir === "encrypt" ? "message.enc.txt" : "message.txt")}
              >
                Save
              </Button>
            </div>
          </div>
          <Textarea readOnly rows={6} value={textOut} mono aria-label="Output" />
        </section>
      )}

      <Notice title="How it works">
        Your password is stretched with PBKDF2-SHA-256 (600,000 iterations, random 16-byte salt) into an AES-256-GCM key; a random 12-byte nonce is used per file, and the header
        is authenticated so tampering is detected. The format is documented in the source (“EVRY” v1). There’s no recovery: if the password is lost, the data is too.
      </Notice>
    </ToolPage>
  );
}
