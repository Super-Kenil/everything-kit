"use client";

import { useEffect, useRef, useState } from "react";
import { Link } from "one";
import { Eye, EyeOff, KeyRound, Lock, LockOpen, ShieldCheck, X } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { Badge, ErrorNotice, Notice, type ErrorInfo } from "@/components/tool/kit/display";
import { FileDropZone } from "@/components/tool/kit/files";
import { Field, Input } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { presetString } from "@/lib/design/helpers";
import { baseName } from "@/lib/files";
import { downloadBlob, formatBytes } from "@/lib/files/helpers";
import { pdfBlob, pdfOps } from "@/lib/pdf/ops";
import type { PdfPermissions, pdfProtect, pdfSecurity, pdfUnlock } from "@/lib/pdf/ops-impl";
import { toolHref } from "@/lib/registry";

type SecurityInfo = Awaited<ReturnType<typeof pdfSecurity>>;
type UnlockResult = Awaited<ReturnType<typeof pdfUnlock>>;
type ProtectResult = Awaited<ReturnType<typeof pdfProtect>>;

const PERMISSION_ITEMS: Array<{ key: keyof PdfPermissions; label: string }> = [
  { key: "print", label: "Print" },
  { key: "printHigh", label: "Print at full quality" },
  { key: "copy", label: "Copy text and images" },
  { key: "modify", label: "Edit content" },
  { key: "annotate", label: "Comment and annotate" },
  { key: "fillForms", label: "Fill in forms" },
  { key: "assemble", label: "Insert, rotate or delete pages" },
  { key: "accessibility", label: "Screen readers & accessibility" },
];

const ALL_ALLOWED: PdfPermissions = {
  print: true,
  printHigh: true,
  modify: true,
  copy: true,
  annotate: true,
  fillForms: true,
  accessibility: true,
  assemble: true,
};

const RESTRICT_DEFAULT: PdfPermissions = {
  ...ALL_ALLOWED,
  copy: false,
  modify: false,
  annotate: false,
  assemble: false,
};

function describeCryptoError(err: unknown): ErrorInfo {
  const e = err as { code?: string; message?: string } | null;
  const code = e?.code;
  const reason = e?.message || "Something went wrong.";
  if (code === "password") {
    return {
      title: "Wrong password.",
      reason,
      action: "Check the spelling and keyboard layout, PDF passwords are case-sensitive.",
    };
  }
  if (code === "unsupported") {
    return {
      title: "This protection can't be handled here.",
      reason,
      action: "Open it in the app that created it.",
    };
  }
  return {
    title: "This PDF couldn't be processed.",
    reason,
    action: "Make sure the file is a complete, undamaged PDF.",
  };
}

function PasswordInput({
  label,
  value,
  onChange,
  autoComplete,
  hint,
  autoFocus,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  autoComplete?: string;
  hint?: string;
  autoFocus?: boolean;
}) {
  const [show, setShow] = useState(false);
  return (
    <Field label={label} hint={hint}>
      {(id) => (
        <div className="flex gap-2">
          <Input
            id={id}
            type={show ? "text" : "password"}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            autoComplete={autoComplete}
            autoFocus={autoFocus}
            className="flex-1 font-mono"
          />
          <Button
            variant="ghost"
            size="sm"
            icon={show ? EyeOff : Eye}
            aria-label={show ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
            onClick={() => setShow(!show)}
          />
        </div>
      )}
    </Field>
  );
}

export default function PdfPasswordTool({
  initial,
  preset,
}: {
  initial?: { files?: File[] };
  preset?: Record<string, unknown>;
}) {
  const mode = presetString(preset, "mode", ["unlock", "protect", "change", "restrict"] as const) ?? "unlock";
  const [file, setFile] = useState<File | null>(null);
  const [info, setInfo] = useState<SecurityInfo | null>(null);
  const [error, setError] = useState<ErrorInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);
  const [currentPwd, setCurrentPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");
  const [ownerPwd, setOwnerPwd] = useState("");
  const [algo, setAlgo] = useState<"aes256" | "aes128">("aes256");
  const [perms, setPerms] = useState<PdfPermissions>(mode === "restrict" ? RESTRICT_DEFAULT : ALL_ALLOWED);
  const [restrict, setRestrict] = useState(mode === "restrict");
  const initRef = useRef(false);

  useEffect(() => {
    if (!initRef.current && initial?.files?.[0]) {
      initRef.current = true;
      setFile(initial.files[0]);
    }
  }, [initial]);

  useEffect(() => {
    if (!file) return;
    setInfo(null);
    setError(null);
    setDoneMsg(null);
    pdfOps.call<SecurityInfo>("security", { file }).then(setInfo, (err) => {
      setError(describeCryptoError(err));
      setFile(null);
    });
  }, [file]);

  const isUnlock = mode === "unlock";
  const isEncrypted = Boolean(info?.encrypted);
  const needsCurrentPwd = isEncrypted && "needsPassword" in info! && Boolean(info.needsPassword);
  const hasUserPwd = mode !== "restrict" || Boolean(newPwd);
  const mismatch = newPwd !== confirmPwd;
  const activePerms = restrict ? perms : ALL_ALLOWED;
  const hasUnsupported = Boolean(info && "unsupported" in info && info.unsupported);

  const canProtect =
    Boolean(info) &&
    !hasUnsupported &&
    (!needsCurrentPwd || Boolean(currentPwd)) &&
    !mismatch &&
    (mode === "restrict" ? Boolean(newPwd) || !Object.values(activePerms).every(Boolean) : Boolean(newPwd));

  const handleUnlock = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const res = await pdfOps.call<UnlockResult>("unlock", { file, password: currentPwd });
      downloadBlob(pdfBlob(res.bytes), `${baseName(file.name)}-unlocked.pdf`);
      setDoneMsg(
        res.as === "none"
          ? `Restrictions removed (${res.algorithm}) · ${formatBytes(res.bytes.length)}`
          : `Unlocked with the ${res.as} password (${res.algorithm}) · ${formatBytes(res.bytes.length)}`,
      );
    } catch (err) {
      setError(describeCryptoError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleProtect = async () => {
    if (!file || !canProtect) return;
    setBusy(true);
    setError(null);
    try {
      const opts = {
        userPassword: hasUserPwd ? newPwd : "",
        ownerPassword: ownerPwd,
        algorithm: algo,
        permissions: activePerms,
      };
      const res = await pdfOps.call<ProtectResult>("protect", { file, opts, current: isEncrypted && currentPwd });
      downloadBlob(pdfBlob(res.bytes), `${baseName(file.name)}-protected.pdf`);
      const anyRestricted = !Object.values(activePerms).every(Boolean);
      setDoneMsg(
        `${opts.userPassword ? "Password set" : "Restrictions set"} with ${algo === "aes256" ? "AES-256" : "AES-128"} · ${formatBytes(res.bytes.length)}` +
          (anyRestricted && !ownerPwd
            ? ". A random owner password was used, so permissions can only be changed by removing them here."
            : ""),
      );
    } catch (err) {
      setError(describeCryptoError(err));
    } finally {
      setBusy(false);
    }
  };

  useToolStatus(
    doneMsg
      ? { text: doneMsg, tone: "success" }
      : busy
        ? { text: isUnlock ? "Decrypting…" : "Encrypting…", tone: "busy" }
        : info
          ? info.encrypted
            ? `Encrypted · ${"algorithm" in info && info.algorithm ? info.algorithm : "unsupported"}`
            : "Not encrypted"
          : file
            ? { text: "Reading…", tone: "busy" }
            : "Open a PDF",
  );

  if (!file) {
    return (
      <ToolPage>
        <FileDropZone
          onFiles={(files) => setFile(files[0] ?? null)}
          accept=".pdf,application/pdf"
          title={
            {
              unlock: "Drop a password-protected PDF",
              protect: "Drop a PDF to protect",
              change: "Drop a protected PDF",
              restrict: "Drop a PDF to restrict",
            }[mode]
          }
          hint={
            {
              unlock:
                "Enter its password once and save a copy that opens without one. Permission-only locks are removed without a password.",
              protect: "Encrypt it with AES-256 so it only opens with your password.",
              change: "Replace its password or permissions, you'll need the current password.",
              restrict: "Block copying, editing or printing without requiring a password to open it.",
            }[mode]
          }
          icon={isUnlock ? LockOpen : Lock}
        />
        {error && <ErrorNotice error={error} />}
        <Notice>
          Decryption and encryption run in this browser with Web Crypto. Your file and password are never uploaded or stored.
        </Notice>
      </ToolPage>
    );
  }

  const infoPerms = info && "permissions" in info ? info.permissions : undefined;

  return (
    <ToolPage>
      <ToolActions>
        <Button
          variant="ghost"
          icon={X}
          aria-label="Close"
          onClick={() => {
            setFile(null);
            setInfo(null);
            setDoneMsg(null);
            setError(null);
            setCurrentPwd("");
            setNewPwd("");
            setConfirmPwd("");
          }}
        >
          <span className="max-md:hidden">Close</span>
        </Button>
        {isUnlock ? (
          <Button
            variant="primary"
            icon={LockOpen}
            loading={busy}
            disabled={!info?.encrypted || hasUnsupported || (needsCurrentPwd && !currentPwd)}
            onClick={() => void handleUnlock()}
          >
            {info?.encrypted && !needsCurrentPwd ? (
              "Remove restrictions"
            ) : (
              <>
                <span className="max-md:hidden">Unlock & download</span>
                <span className="md:hidden">Unlock</span>
              </>
            )}
          </Button>
        ) : (
          <Button variant="primary" icon={Lock} loading={busy} disabled={!canProtect} onClick={() => void handleProtect()}>
            <span className="max-md:hidden">{mode !== "restrict" || newPwd ? "Protect & download" : "Restrict & download"}</span>
            <span className="md:hidden">{mode !== "restrict" || newPwd ? "Protect" : "Restrict"}</span>
          </Button>
        )}
      </ToolActions>
      {error && <ErrorNotice error={error} onDismiss={() => setError(null)} />}
      <section className="card flex flex-col gap-3 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <b className="min-w-0 truncate">{file.name}</b>
          <span className="text-sm text-secondary">{formatBytes(file.size)}</span>
          {info && (
            <Badge tone={info.encrypted ? "warning" : "default"} className="ml-auto">
              {info.encrypted
                ? `${needsCurrentPwd ? "Password" : "Permissions only"} · ${
                    "algorithm" in info && info.algorithm ? info.algorithm : "unknown"
                  }`
                : "Not encrypted"}
            </Badge>
          )}
        </div>
        {!info && <p className="text-sm text-secondary">Reading security settings…</p>}
        {info && "unsupported" in info && info.unsupported && (
          <ErrorNotice
            compact
            error={{
              title: "Unsupported protection.",
              reason: info.unsupported,
              action: "Remove it in the app that applied it.",
            }}
          />
        )}
        {infoPerms && !hasUnsupported && (
          <div className="flex flex-wrap gap-1.5">
            {PERMISSION_ITEMS.map((item) => (
              <Badge key={item.key} tone={infoPerms[item.key] ? "success" : "danger"}>
                {infoPerms[item.key] ? "✓" : "✕"} {item.label}
              </Badge>
            ))}
          </div>
        )}
        {doneMsg && (
          <p className="rounded-md border border-success/30 bg-success-muted p-3 text-sm font-semibold text-success" role="status">
            {doneMsg}
          </p>
        )}
      </section>
      {isUnlock && info && !info.encrypted && (
        <Notice title="Nothing to unlock">
          This PDF has no password or permission restrictions.{" "}
          <Link className="font-bold underline" href={toolHref("pdf-protect")}>
            Protect it with a password instead →
          </Link>
        </Notice>
      )}
      {info && !hasUnsupported && (isUnlock ? needsCurrentPwd : needsCurrentPwd) && (
        <section className="card flex flex-col gap-3 p-5">
          <h2 className="label flex items-center gap-1.5">
            <KeyRound className="size-3.5" strokeWidth={2.5} aria-hidden="true" />{" "}
            {isUnlock ? "Password" : "Current password"}
          </h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (isUnlock) void handleUnlock();
            }}
          >
            <PasswordInput
              label={isUnlock ? "PDF password" : "Current password"}
              value={currentPwd}
              onChange={setCurrentPwd}
              autoComplete="current-password"
              autoFocus
              hint="The open (user) password or the owner password both work."
            />
          </form>
        </section>
      )}
      {isUnlock && info?.encrypted && !needsCurrentPwd && !hasUnsupported && (
        <Notice>
          This PDF opens without a password but restricts what readers may do. Removing the restrictions keeps the content identical. Only do this for files you're allowed to modify.
        </Notice>
      )}
      {!isUnlock && info && !hasUnsupported && (
        <section className="card flex flex-col gap-4 p-5">
          <h2 className="label flex items-center gap-1.5">
            <ShieldCheck className="size-3.5" strokeWidth={2.5} aria-hidden="true" />{" "}
            {mode === "change" || isEncrypted ? "New protection" : "Protection"}
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <PasswordInput
              label={mode === "restrict" ? "Open password (optional)" : mode === "change" ? "New password" : "Password"}
              value={newPwd}
              onChange={setNewPwd}
              autoComplete="new-password"
            />
            <div>
              <PasswordInput
                label="Confirm password"
                value={confirmPwd}
                onChange={setConfirmPwd}
                autoComplete="new-password"
              />
              {mismatch && confirmPwd && <p className="mt-1 text-xs font-semibold text-danger">Passwords don't match.</p>}
            </div>
          </div>
          {newPwd && newPwd.length < 8 && (
            <p className="text-xs text-secondary">
              Short passwords can be guessed by brute force, encryption is only as strong as the password. Use 8+ characters or a passphrase.
            </p>
          )}
          <Field label="Encryption">
            <SegmentedControl
              label="Encryption"
              value={algo}
              onChange={setAlgo}
              options={[
                { value: "aes256", label: "AES-256 (recommended)" },
                { value: "aes128", label: "AES-128 (older readers)" },
              ]}
            />
          </Field>
          <Checkbox label="Restrict what readers can do" checked={restrict} onChange={setRestrict} />
          {restrict && (
            <div className="flex flex-col gap-3 rounded-md border border-border p-3">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {PERMISSION_ITEMS.map((item) => (
                  <Checkbox
                    key={item.key}
                    label={`Allow: ${item.label}`}
                    checked={perms[item.key]}
                    onChange={(checked) => setPerms({ ...perms, [item.key]: checked })}
                  />
                ))}
              </div>
              <PasswordInput
                label="Owner password (optional)"
                value={ownerPwd}
                onChange={setOwnerPwd}
                autoComplete="new-password"
                hint="Lets you change permissions later in other PDF apps. Leave empty to use a random one."
              />
              <p className="text-xs text-secondary">
                Permissions are honoured by Acrobat, Preview, Chrome and most readers, but they are a request, not a guarantee, some apps ignore them. Use an open password to keep content private.
              </p>
            </div>
          )}
        </section>
      )}
    </ToolPage>
  );
}
