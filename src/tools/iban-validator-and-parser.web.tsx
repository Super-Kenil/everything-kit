"use client";

import { useMemo, useState } from "react";
import {
  extractIBAN,
  friendlyFormatIBAN,
  isQRIBAN,
  validateIBAN,
  ValidationErrorsIBAN,
} from "ibantools";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { Badge } from "@/components/tool/kit/display";
import { Field, Input } from "@/components/tool/kit/inputs";
import { ToolPage } from "@/components/tool/kit/tool-page";

const IBAN_ERROR_MESSAGES: Record<number, string> = {
  [ValidationErrorsIBAN.NoIBANProvided]: "No IBAN provided",
  [ValidationErrorsIBAN.NoIBANCountry]: "Unknown or unsupported country code",
  [ValidationErrorsIBAN.WrongBBANLength]: "Wrong BBAN length for this country",
  [ValidationErrorsIBAN.WrongBBANFormat]: "Wrong BBAN character format",
  [ValidationErrorsIBAN.ChecksumNotNumber]: "IBAN check digits are not numeric",
  [ValidationErrorsIBAN.WrongIBANChecksum]: "Invalid IBAN mod-97 checksum",
  [ValidationErrorsIBAN.WrongAccountBankBranchChecksum]: "Invalid bank/branch account checksum",
  [ValidationErrorsIBAN.QRIBANNotAllowed]: "QR-IBAN not allowed",
};

const EXAMPLES = [
  "FR7630006000011234567890189",
  "DE89370400440532013000",
  "GB29NWBK60161331926819",
  "CH4431999123000889012",
];

export default function IbanValidatorAndParserTool() {
  const [rawIban, setRawIban] = useState("DE89370400440532013000");

  const info = useMemo(() => {
    const clean = rawIban.toUpperCase().replace(/[\s-]+/g, "");
    if (!clean) return null;
    const { valid, errorCodes } = validateIBAN(clean);
    const { countryCode, bban } = extractIBAN(clean);
    const errors = errorCodes.map((c) => IBAN_ERROR_MESSAGES[c]).filter(Boolean);
    return {
      electronic: clean,
      friendly: friendlyFormatIBAN(clean) ?? clean,
      valid,
      qrIban: isQRIBAN(clean),
      countryCode: countryCode ?? "Unknown",
      bban: bban ?? "—",
      errors,
    };
  }, [rawIban]);

  useToolStatus(
    !info
      ? "Enter an IBAN to validate and parse"
      : info.valid
        ? `Valid ${info.countryCode} IBAN`
        : { text: info.errors[0] ?? "Invalid IBAN", tone: "error" },
  );

  return (
    <ToolPage>
      <section className="card flex flex-col gap-4 p-5">
        <Field label="IBAN number" hint="Spaces and hyphens are ignored automatically">
          {(id) => (
            <Input
              id={id}
              value={rawIban}
              onChange={(e) => setRawIban(e.target.value)}
              placeholder="DE89 3704 0044 0532 0130 00"
              aria-invalid={!!info && !info.valid}
              className="font-mono text-base uppercase"
            />
          )}
        </Field>

        <div className="flex flex-wrap items-center gap-2">
          <span className="label mr-1">Examples:</span>
          {EXAMPLES.map((ex) => (
            <Button key={ex} size="xs" onClick={() => setRawIban(ex)}>
              {ex.slice(0, 2)} · {ex.slice(0, 8)}…
            </Button>
          ))}
        </div>
      </section>

      {info && (
        <section className="card flex flex-col gap-3 p-5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="label mr-auto">IBAN inspection</h2>
            <Badge tone={info.valid ? "success" : "danger"}>
              {info.valid ? "Valid IBAN" : "Invalid IBAN"}
            </Badge>
            <Badge tone={info.qrIban ? "accent" : "default"}>
              {info.qrIban ? "QR-IBAN" : "Standard IBAN"}
            </Badge>
          </div>

          {info.errors.length > 0 && (
            <div className="rounded-md border border-destructive/40 bg-danger-muted px-3 py-2 text-xs font-bold text-danger">
              {info.errors.join(" · ")}
            </div>
          )}

          <dl className="divide-y divide-border">
            {[
              ["Country code", info.countryCode],
              ["BBAN", info.bban],
              ["Friendly format", info.friendly],
              ["Electronic format", info.electronic],
            ].map(([label, val]) => (
              <div key={label} className="flex items-center gap-3 py-2">
                <dt className="w-36 shrink-0 text-xs font-bold uppercase text-secondary">{label}</dt>
                <dd className="min-w-0 flex-1 font-mono text-sm font-semibold break-all">{val}</dd>
                <CopyButton iconOnly size="xs" text={val} label={`Copy ${label}`} />
              </div>
            ))}
          </dl>
        </section>
      )}
    </ToolPage>
  );
}
