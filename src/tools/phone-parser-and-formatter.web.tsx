"use client";

import { useMemo, useState } from "react";
import {
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberWithError,
  type CountryCode,
  type NumberType,
} from "libphonenumber-js/max";
import { CopyButton } from "@/components/tool/kit/buttons";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { Badge } from "@/components/tool/kit/display";
import { Field, Input } from "@/components/tool/kit/inputs";
import { Select } from "@/components/tool/kit/select";
import { ToolPage } from "@/components/tool/kit/tool-page";

const TYPE_LABELS: Record<NonNullable<NumberType>, string> = {
  MOBILE: "Mobile",
  FIXED_LINE: "Fixed line",
  FIXED_LINE_OR_MOBILE: "Fixed line or mobile",
  PERSONAL_NUMBER: "Personal number",
  PREMIUM_RATE: "Premium rate",
  SHARED_COST: "Shared cost",
  TOLL_FREE: "Toll free",
  UAN: "Universal access number",
  VOICEMAIL: "Voicemail",
  VOIP: "VoIP",
  PAGER: "Pager",
};

const regionNames =
  typeof Intl !== "undefined" && typeof Intl.DisplayNames === "function"
    ? new Intl.DisplayNames(["en"], { type: "region" })
    : null;

function getCountryName(code?: string): string {
  if (!code) return "Unknown";
  try {
    return regionNames?.of(code) ?? code;
  } catch {
    return code;
  }
}

const COUNTRIES = getCountries()
  .map((code) => ({
    code,
    name: getCountryName(code),
    callingCode: getCountryCallingCode(code),
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

export default function PhoneParserAndFormatterTool() {
  const [country, setCountry] = useState<CountryCode>("US");
  const [rawPhone, setRawPhone] = useState("+1 202-456-1414");

  const parsed = useMemo(() => {
    const trimmed = rawPhone.trim();
    if (!trimmed) return { info: null, error: null as string | null };
    try {
      const p = parsePhoneNumberWithError(trimmed, country);
      const numType = p.getType();
      return {
        error: null,
        info: {
          countryCode: p.country ?? "Unknown",
          countryName: getCountryName(p.country),
          callingCode: `+${p.countryCallingCode}`,
          valid: p.isValid(),
          possible: p.isPossible(),
          type: numType ? TYPE_LABELS[numType] ?? numType : "Unknown",
          international: p.formatInternational(),
          national: p.formatNational(),
          e164: p.format("E.164"),
          rfc3966: p.format("RFC3966"),
        },
      };
    } catch (err) {
      return {
        info: null,
        error: err instanceof Error ? err.message : "Unable to parse phone number.",
      };
    }
  }, [rawPhone, country]);

  useToolStatus(
    parsed.error
      ? { text: parsed.error, tone: "error" }
      : parsed.info
        ? `${parsed.info.countryName} (${parsed.info.callingCode}) · ${parsed.info.valid ? "Valid" : "Invalid"}`
        : "Enter a phone number to parse and format",
  );

  return (
    <ToolPage>
      <section className="card grid gap-4 p-5 sm:grid-cols-2">
        <Field label="Default country">
          {(id) => (
            <Select
              id={id}
              value={country}
              onChange={(e) => setCountry(e.target.value as CountryCode)}
            >
              {COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name} (+{c.callingCode})
                </option>
              ))}
            </Select>
          )}
        </Field>

        <Field label="Phone number" hint={parsed.error ?? "Accepts national or +international numbers"}>
          {(id) => (
            <Input
              id={id}
              value={rawPhone}
              onChange={(e) => setRawPhone(e.target.value)}
              placeholder="+1 202-456-1414 or 06 12 34 56 78"
              aria-invalid={!!parsed.error}
              className="font-mono text-base"
            />
          )}
        </Field>
      </section>

      {parsed.info && (
        <section className="card flex flex-col gap-3 p-5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="label mr-auto">Parsed phone details</h2>
            <Badge tone={parsed.info.valid ? "success" : "danger"}>
              {parsed.info.valid ? "Valid number" : "Invalid number"}
            </Badge>
            <Badge tone={parsed.info.possible ? "success" : "warning"}>
              {parsed.info.possible ? "Possible length" : "Implausible length"}
            </Badge>
          </div>

          <dl className="divide-y divide-border">
            {[
              ["Country code", parsed.info.countryCode],
              ["Country", parsed.info.countryName],
              ["Calling code", parsed.info.callingCode],
              ["Type", parsed.info.type],
              ["International", parsed.info.international],
              ["National", parsed.info.national],
              ["E.164", parsed.info.e164],
              ["RFC3966", parsed.info.rfc3966],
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
