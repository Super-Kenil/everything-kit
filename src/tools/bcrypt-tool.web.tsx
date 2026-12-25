"use client";

import { useEffect, useState } from "react";
import bcrypt from "bcryptjs";
import { CheckCircle2, XCircle } from "lucide-react";
import { CopyButton } from "@/components/tool/kit/buttons";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { Badge } from "@/components/tool/kit/display";
import { useDebounced } from "@/components/tool/kit/hooks";
import { Field, Input } from "@/components/tool/kit/inputs";
import { NumberInput } from "@/components/tool/kit/number-input";
import { Slider } from "@/components/tool/kit/slider";
import { ToolPage } from "@/components/tool/kit/tool-page";

export default function BcryptTool() {
  const [plain, setPlain] = useState("everything-kit");
  const [rounds, setRounds] = useState(10);
  const [hashOut, setHashOut] = useState("");
  const [hashing, setHashing] = useState(false);

  const [verifyText, setVerifyText] = useState("everything-kit");
  const [verifyHash, setVerifyHash] = useState("");
  const [match, setMatch] = useState<boolean | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const debouncedPlain = useDebounced(plain, 120);

  useEffect(() => {
    let active = true;
    if (!debouncedPlain) {
      setHashOut("");
      setHashing(false);
      return;
    }
    setHashing(true);
    const safeRounds = Math.min(14, Math.max(4, Math.round(rounds)));
    bcrypt
      .hash(debouncedPlain, safeRounds)
      .then((res) => {
        if (!active) return;
        setHashOut(res);
        setVerifyHash((prev) => (prev === "" ? res : prev));
        setHashing(false);
      })
      .catch(() => {
        if (active) setHashing(false);
      });
    return () => {
      active = false;
    };
  }, [debouncedPlain, rounds]);

  useEffect(() => {
    let active = true;
    const h = verifyHash.trim();
    if (!h || !verifyText) {
      setMatch(null);
      setVerifyError(null);
      return;
    }
    if (!/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(h)) {
      setMatch(false);
      setVerifyError("Expected a valid $2a$ / $2b$ / $2y$ bcrypt hash (60 characters).");
      return;
    }
    setVerifyError(null);
    bcrypt
      .compare(verifyText, h)
      .then((ok) => {
        if (active) setMatch(ok);
      })
      .catch(() => {
        if (active) setMatch(false);
      });
    return () => {
      active = false;
    };
  }, [verifyText, verifyHash]);

  useToolStatus(
    hashing
      ? { text: `Hashing with cost factor ${rounds}…`, tone: "busy" }
      : hashOut
        ? `Hashed on-device with bcryptjs · cost ${rounds}`
        : "Enter a string to hash",
  );

  return (
    <ToolPage>
      <section className="card flex flex-col gap-4 p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="label">Generate bcrypt hash</h2>
          {hashing && <Badge tone="warning">Hashing…</Badge>}
        </div>

        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_220px]">
          <Field label="Input string">
            {(id) => (
              <Input
                id={id}
                value={plain}
                onChange={(e) => setPlain(e.target.value)}
                placeholder="String to hash with bcrypt…"
              />
            )}
          </Field>
          <Field label="Salt rounds (cost factor)" hint="Higher = slower (4–14)">
            {(id) => (
              <div className="flex items-center gap-3">
                <div className="flex-1">
                  <Slider
                    label="Rounds"
                    min={4}
                    max={14}
                    value={rounds}
                    onChange={setRounds}
                  />
                </div>
                <NumberInput
                  id={id}
                  value={rounds}
                  min={4}
                  max={14}
                  onChange={(v) => setRounds(Math.min(14, Math.max(4, v)))}
                  className="w-16"
                />
              </div>
            )}
          </Field>
        </div>

        <div className="flex items-center gap-2 rounded-md border border-border bg-field px-3 py-2.5">
          <code className="min-w-0 flex-1 font-mono text-[13px] font-semibold break-all">
            {hashOut || "Enter a string above to compute a bcrypt hash."}
          </code>
          <CopyButton text={hashOut} label="Copy hash" disabled={!hashOut} />
        </div>
      </section>

      <section className="card flex flex-col gap-4 p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="label">Compare string with hash</h2>
          {match !== null && !verifyError && (
            <Badge tone={match ? "success" : "danger"}>
              {match ? "Match" : "No match"}
            </Badge>
          )}
        </div>

        <Field label="Plain string">
          {(id) => (
            <Input
              id={id}
              value={verifyText}
              onChange={(e) => setVerifyText(e.target.value)}
              placeholder="Password or string to check…"
            />
          )}
        </Field>

        <Field label="Bcrypt hash" hint={verifyError ?? undefined}>
          {(id) => (
            <Input
              id={id}
              value={verifyHash}
              onChange={(e) => setVerifyHash(e.target.value)}
              placeholder="$2b$10$..."
              className="font-mono"
            />
          )}
        </Field>

        {match !== null && (
          <div
            role="status"
            className={`flex items-center gap-2 rounded-md border-2 px-3.5 py-2.5 text-sm font-bold ${
              match
                ? "border-success bg-success-muted text-success"
                : "border-danger bg-danger-muted text-danger"
            }`}
          >
            {match ? <CheckCircle2 className="size-4 shrink-0" /> : <XCircle className="size-4 shrink-0" />}
            {match ? "Yes — string matches the bcrypt hash." : verifyError ?? "No — string does not match the bcrypt hash."}
          </div>
        )}
      </section>
    </ToolPage>
  );
}
