"use client";

import { useState } from "react";
import { PDFDocument } from "@cantoo/pdf-lib";
import { Loader2, Lock, LockOpen } from "lucide-react";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { Notice } from "@/components/tool/kit/display";
import { Field } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { FileDrop, Section, Workspace } from "@/components/tool/kit";
import { Button } from "@/components/ui/button";
import { PasswordInput, PasswordInputControl, PasswordInputToggle } from "@/components/ui/password-input";
import { useIncomingFiles } from "@/lib/use-files";
import { baseName, download } from "@/lib/files";
import { formatBytes } from "@/lib/store";
import { pdfBlob } from "@/lib/pdf";
import { presetString, type ToolPreset } from "@/lib/design/helpers";
import { randomBytes, toBase64 } from "@/lib/utilities/generators";

type Mode = "unlock" | "protect" | "change" | "restrict";

const PERMISSIONS = [
  { key: "printing", label: "Print" },
  { key: "modifying", label: "Edit content" },
  { key: "copying", label: "Copy text and images" },
  { key: "annotating", label: "Comment and annotate" },
  { key: "fillingForms", label: "Fill in forms" },
  { key: "contentAccessibility", label: "Screen readers & accessibility" },
  { key: "documentAssembly", label: "Insert, rotate or delete pages" },
] as const;

type PermissionKey = (typeof PERMISSIONS)[number]["key"];
const ALL_ON: Record<PermissionKey, boolean> = { printing: true, modifying: true, copying: true, annotating: true, fillingForms: true, contentAccessibility: true, documentAssembly: true };

const MODE_TITLES: Record<Mode, string> = { unlock: "Unlock", protect: "Protect", change: "Change password", restrict: "Restrict" };

export default function PdfPassword({ preset }: { preset?: ToolPreset }) {
  const mode = (presetString(preset, "mode", ["unlock", "protect", "change", "restrict"] as const) ?? "unlock") as Mode;
  const [file, setFile] = useState<File | null>(null);
  const [encrypted, setEncrypted] = useState<boolean | null>(null);
  const [needsPassword, setNeedsPassword] = useState(false);
  const [pw, setPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [ownerPw, setOwnerPw] = useState("");
  const [show, setShow] = useState(false);
  const [algorithm, setAlgorithm] = useState<"AES-256" | "AES-128">("AES-256");
  const [restrict, setRestrict] = useState(mode === "restrict");
  const [permissions, setPermissions] = useState(ALL_ON);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const open = async (files: File[], password?: string) => {
    const f = files.find((x) => x.type === "application/pdf" || x.name.toLowerCase().endsWith(".pdf"));
    if (!f) return;
    setFile(f);
    setMsg(null);
    try {
      const d = await PDFDocument.load(await f.arrayBuffer(), password !== undefined ? { password } : { ignoreEncryption: true });
      setEncrypted(d.isEncrypted);
      setNeedsPassword(false);
      if (password !== undefined) setMsg({ tone: "ok", text: "Password accepted." });
    } catch {
      setEncrypted(null);
      setNeedsPassword(true);
      setMsg({ tone: "error", text: password !== undefined ? "Wrong password. Try again." : "This PDF is password protected. Enter its password." });
    }
  };
  useIncomingFiles((files) => void open(files));

  const loadForAction = async (f: File) => {
    if (needsPassword && pw) return PDFDocument.load(await f.arrayBuffer(), { password: pw });
    if (needsPassword) throw new Error("Enter the current password first.");
    return PDFDocument.load(await f.arrayBuffer(), { ignoreEncryption: true });
  };

  const run = async () => {
    if (!file) return;
    if (mode !== "unlock" && newPw !== confirm) {
      setMsg({ tone: "error", text: "Passwords don't match." });
      return;
    }
    if (mode !== "unlock" && !newPw && !restrict) {
      setMsg({ tone: "error", text: "Enter a password." });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const source = await loadForAction(file);
      let bytes: Uint8Array;
      let name: string;
      if (mode === "unlock") {
        const clean = await PDFDocument.create();
        const pages = await clean.copyPages(source, source.getPageIndices());
        pages.forEach((p) => clean.addPage(p));
        const title = source.getTitle();
        if (title) clean.setTitle(title);
        clean.setProducer("Everything Kit");
        bytes = await clean.save({ useObjectStreams: true });
        name = `${baseName(file.name)}-unlocked.pdf`;
        const check = await PDFDocument.load(bytes, { ignoreEncryption: true });
        if (check.isEncrypted) throw new Error("Output is still encrypted");
      } else {
        const doc = await PDFDocument.create();
        const pages = await doc.copyPages(source, source.getPageIndices());
        pages.forEach((p) => doc.addPage(p));
        const perms = restrict ? Object.fromEntries(Object.entries(permissions).map(([k, v]) => [k, v ? (k === "printing" ? "highResolution" : true) : false])) : undefined;
        const userPassword = newPw || undefined;
        const ownerPassword = ownerPw || (userPassword ? undefined : toBase64(randomBytes(18)));
        doc.encrypt({
          userPassword,
          ownerPassword,
          permissions: perms,
          algorithm,
        });
        bytes = await doc.save();
        name = `${baseName(file.name)}-protected.pdf`;
      }
      download(pdfBlob(bytes), name);
      setMsg({ tone: "ok", text: mode === "unlock" ? "Saved a copy that opens without a password." : `Saved ${ { protect: "protected", change: "changed", restrict: "restricted" }[mode] } copy · ${formatBytes(bytes.length)}` });
    } catch (e) {
      const m = (e as Error).message || "";
      setMsg({ tone: "error", text: /password/i.test(m) ? "Wrong password. Try again." : m || "Could not process this PDF." });
    } finally {
      setBusy(false);
    }
  };

  if (!file)
    return (
      <Workspace status={`${MODE_TITLES[mode]} a PDF`}>
        <FileDrop
          onFiles={(files) => void open(files)}
          accept="application/pdf,.pdf"
          title={{ unlock: "Drop a locked PDF", protect: "Drop a PDF to protect", change: "Drop a protected PDF", restrict: "Drop a PDF to restrict" }[mode]}
          hint={
            {
              unlock: "Enter its password once and save a copy that opens without one. Nothing is cracked or uploaded.",
              protect: "Encrypt it with AES-256 so it only opens with your password.",
              change: "Replace its password or permissions; you'll need the current password.",
              restrict: "Block copying, editing or printing without requiring a password to open it.",
            }[mode]
          }
          cat="pdf"
        />
        <Notice>Encryption and decryption run in this browser with Web Crypto. Your file and password are never uploaded or stored.</Notice>
      </Workspace>
    );

  const passwordInput = (label: string, value: string, onChange: (v: string) => void) => (
    <Field label={label}>
      {(id) => (
        <PasswordInput
          value={value}
          onValueChange={onChange}
          visible={show}
          onVisibleChange={setShow}
          autoComplete="off"
          className="h-11"
        >
          <PasswordInputControl
            id={id}
            placeholder={label}
            className="text-[14px]"
          />
          <PasswordInputToggle aria-label={show ? "Hide password" : "Show password"} />
        </PasswordInput>
      )}
    </Field>
  );

  const actionLabel =
    mode === "unlock" ? (encrypted === false ? "Save a clean copy" : "Unlock & download") : restrict && !newPw ? "Restrict & download" : mode === "change" ? "Change & download" : "Protect & download";

  const disabled = busy || (mode === "unlock" ? (needsPassword && !pw) : mode === "restrict" ? !newPw && Object.values(permissions).every(Boolean) : !newPw);

  return (
    <Workspace
      tone={msg?.tone === "error" ? "error" : "ok"}
      status={msg?.text ?? `${file.name} · ${formatBytes(file.size)} · ${encrypted ? "encrypted" : needsPassword ? "password required" : "not encrypted"}`}
      side={
        <>
          <Section title="File">
            <div className="text-[13px] font-bold break-all">{file.name}</div>
            <Button variant="outline" onClick={() => (setFile(null), setMsg(null), setPw(""), setNewPw(""), setConfirm(""))}>
              Open another PDF
            </Button>
          </Section>
          {mode !== "unlock" && (
            <>
              <Section title="Encryption">
                <SegmentedControl label="Encryption" value={algorithm} onChange={setAlgorithm} options={[{ value: "AES-256", label: "AES-256" }, { value: "AES-128", label: "AES-128" }]} />
              </Section>
              <Section title="Permissions">
                <Checkbox label="Restrict what readers can do" checked={restrict} onChange={setRestrict} />
                {restrict &&
                  PERMISSIONS.map((p) => (
                    <Checkbox key={p.key} label={`Allow: ${p.label}`} checked={permissions[p.key]} onChange={(v) => setPermissions({ ...permissions, [p.key]: v })} />
                  ))}
              </Section>
            </>
          )}
        </>
      }
    >
      <div className="grid-paper flex h-full min-h-[460px] items-center justify-center p-6">
        <form
          className="card w-full max-w-[520px] p-6"
          onSubmit={(e) => {
            e.preventDefault();
            void run();
          }}
        >
          <span className="dropzone-icon !size-14 !bg-cat text-[#111]">{mode === "unlock" ? <LockOpen className="!size-7" aria-hidden="true" /> : <Lock className="!size-7" aria-hidden="true" />}</span>
          <h2 className="headline mt-5 text-[24px]">
            {mode === "unlock" ? (needsPassword ? "Enter the password" : encrypted === false ? "This PDF isn't locked" : "Unlock this PDF") : `${MODE_TITLES[mode]} this PDF`}
          </h2>
          <p className="mt-1 text-[13.5px] text-secondary">
            {mode === "unlock" ? "We'll decrypt it on this device and save a copy without the password." : "Everything happens in your browser; the password never leaves this device."}
          </p>
          <div className="mt-5 flex flex-col gap-4">
            {(mode === "unlock" || mode === "change" || needsPassword) && passwordInput(mode === "unlock" ? "PDF password" : "Current password", pw, setPw)}
            {mode !== "unlock" && (
              <>
                <Field label={newPw ? "Confirm password" : "Confirm"}>
                  {(id) => (
                    <PasswordInput
                      value={confirm}
                      onValueChange={setConfirm}
                      visible={show}
                      onVisibleChange={setShow}
                      autoComplete="off"
                      className="h-11"
                    >
                      <PasswordInputControl id={id} placeholder="Repeat password" className="text-[14px]" />
                      <PasswordInputToggle aria-label={show ? "Hide password" : "Show password"} />
                    </PasswordInput>
                  )}
                </Field>
                {confirm && newPw !== confirm && <span className="text-xs font-semibold text-danger">Passwords don't match.</span>}
                {restrict && passwordInput("Owner password (optional)", ownerPw, setOwnerPw)}
              </>
            )}
          </div>
          {msg && <p className={`mt-3 rounded-md border p-2.5 text-[13px] font-medium ${msg.tone === "error" ? "border-destructive/40 bg-danger-muted text-destructive" : "border-success/30 bg-success-muted text-success"}`}>{msg.text}</p>}
          <Button type="submit" size="lg" className="mt-5 w-full" disabled={disabled}>
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : mode === "unlock" ? <LockOpen className="size-4" aria-hidden="true" /> : <Lock className="size-4" aria-hidden="true" />} {actionLabel}
          </Button>
        </form>
      </div>
    </Workspace>
  );
}
