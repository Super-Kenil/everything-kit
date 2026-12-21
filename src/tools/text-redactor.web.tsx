"use client";

import { Fragment, useMemo, useState } from "react";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { useTextHandoff } from "@/components/tool/kit/files";
import { Field, Textarea } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { TransformLayout } from "@/components/tool/kit/transform";

type Kind = "email" | "phone" | "card" | "iban" | "ip" | "url" | "ssn";
type HitKind = Kind | "custom";
type Style = "block" | "label" | "partial";

const KIND_LIST: { id: Kind; label: string }[] = [
  { id: "email", label: "Email addresses" },
  { id: "phone", label: "Phone numbers" },
  { id: "card", label: "Payment card numbers" },
  { id: "iban", label: "IBANs" },
  { id: "ip", label: "IP addresses" },
  { id: "url", label: "URLs" },
  { id: "ssn", label: "US Social Security numbers" },
];

const PATTERNS: Record<Kind, RegExp> = {
  email: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
  url: /\b(?:https?:\/\/|www\.)[^\s<>"')\]]+[^\s<>"')\].,;:!?]/gi,
  card: /\b(?:\d[ -]?){12,18}\d\b/g,
  iban: /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,7}(?:[ ]?[A-Z0-9]{1,4})?\b/g,
  ssn: /\b(?!000|666|9\d\d)\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b/g,
  ip: /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b|\b(?:[0-9a-f]{1,4}:){7}[0-9a-f]{1,4}\b|\b(?:[0-9a-f]{1,4}:){1,7}:(?:[0-9a-f]{1,4}(?::[0-9a-f]{1,4}){0,6})?\b/gi,
  phone: /(?<![\w.+])(?:\+\d{1,3}[\s.-]?)?(?:\(\d{1,4}\)[\s.-]?)?\d{2,4}(?:[\s.-]\d{2,4}){1,4}(?!\w|\.\d)/g,
};

const LABELS: Record<HitKind, string> = {
  email: "EMAIL",
  phone: "PHONE",
  card: "CARD",
  iban: "IBAN",
  ip: "IP",
  url: "URL",
  ssn: "SSN",
  custom: "REDACTED",
};

const SAMPLE = `Hi team: the customer is Ada Lovelace (ada.lovelace@example.com, +44 20 7946 0958).
She paid with card 4242 4242 4242 4242 and asked for a refund to IBAN GB82 WEST 1234 5698 7654 32.
Server logs show requests from 203.0.113.42. Ticket: https://support.example.com/t/88231`;

function luhnValid(digits: string): boolean {
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = digits.charCodeAt(i) - 48;
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

function ibanValid(raw: string): boolean {
  const s = raw.replace(/\s/g, "");
  if (s.length < 15 || s.length > 34) return false;
  const digits = (s.slice(4) + s.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let mod = 0;
  for (const ch of digits) mod = (10 * mod + Number(ch)) % 97;
  return mod === 1;
}

type Hit = { kind: HitKind; start: number; end: number; text: string };

function findHits(text: string, kinds: Set<Kind>, customLines: string[]): Hit[] {
  const hits: Hit[] = [];
  for (const kind of ["email", "url", "iban", "card", "ssn", "ip", "phone"] as Kind[]) {
    if (!kinds.has(kind)) continue;
    for (const m of text.matchAll(PATTERNS[kind])) {
      const start = m.index!;
      const end = start + m[0].length;
      if (kind === "card" && !luhnValid(m[0].replace(/\D/g, ""))) continue;
      if (kind === "iban" && !ibanValid(m[0])) continue;
      if (kind === "phone") {
        const len = m[0].replace(/\D/g, "").length;
        if (len < 7 || len > 15) continue;
      }
      hits.push({ kind, start, end, text: m[0] });
    }
  }
  for (const word of customLines.map((l) => l.trim()).filter(Boolean)) {
    const re = new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
    for (const m of text.matchAll(re)) {
      hits.push({ kind: "custom", start: m.index!, end: m.index! + m[0].length, text: m[0] });
    }
  }
  hits.sort((a, b) => a.start - b.start || b.end - a.end);
  const chosen: Hit[] = [];
  let cursor = -1;
  for (const h of hits) {
    if (h.start >= cursor) {
      chosen.push(h);
      cursor = h.end;
    }
  }
  return chosen;
}

function formatReplacement(hit: Hit, style: Style): string {
  if (style === "label") return `[${LABELS[hit.kind]}]`;
  if (style === "partial" && (hit.kind === "card" || hit.kind === "phone" || hit.kind === "iban")) {
    return hit.text.replace(/[A-Za-z0-9]/g, (c, idx) =>
      hit.text.slice(idx).replace(/[^A-Za-z0-9]/g, "").length <= 4 ? c : "•",
    );
  }
  if (style === "partial" && hit.kind === "email") {
    const [u, d] = hit.text.split("@");
    return `${u[0]}${"•".repeat(Math.max(1, u.length - 1))}@${d}`;
  }
  return "█".repeat(Math.max(3, [...hit.text].length));
}

export default function TextRedactorTool() {
  const [text, setText] = useState(SAMPLE);
  const [kinds, setKinds] = useState<Set<Kind>>(() => new Set(["email", "phone", "card", "iban", "ip", "ssn"]));
  const [custom, setCustom] = useState("Ada Lovelace");
  const [style, setStyle] = useState<Style>("block");

  useTextHandoff((t) => setText(t));

  const hits = useMemo(() => findHits(text, kinds, custom.split("\n")), [text, kinds, custom]);

  const output = useMemo(() => {
    let out = "";
    let pos = 0;
    for (const h of hits) {
      out += text.slice(pos, h.start) + formatReplacement(h, style);
      pos = h.end;
    }
    return out + text.slice(pos);
  }, [text, hits, style]);

  const counts = hits.reduce<Record<string, number>>((acc, h) => {
    acc[h.kind] = (acc[h.kind] ?? 0) + 1;
    return acc;
  }, {});

  useToolStatus(`${hits.length} item${hits.length === 1 ? "" : "s"} redacted`);

  const highlighted = useMemo(() => {
    const nodes: React.ReactNode[] = [];
    let pos = 0;
    hits.forEach((h, i) => {
      nodes.push(text.slice(pos, h.start));
      nodes.push(
        <mark className="redact-mark" title={h.kind} key={i}>
          {text.slice(h.start, h.end)}
        </mark>,
      );
      pos = h.end;
    });
    nodes.push(text.slice(pos));
    return nodes;
  }, [text, hits]);

  return (
    <TransformLayout
      input={text}
      setInput={setText}
      output={output}
      outputLabel="Redacted"
      outputMeta={`${hits.length} found`}
      mono={false}
      downloadName="redacted.txt"
      options={
        <Fragment>
          <div className="flex flex-wrap gap-x-4 gap-y-1.5">
            {KIND_LIST.map((item) => (
              <Checkbox
                key={item.id}
                label={`${item.label}${counts[item.id] ? ` (${counts[item.id]})` : ""}`}
                checked={kinds.has(item.id)}
                onChange={(checked) => {
                  const next = new Set(kinds);
                  if (checked) next.add(item.id);
                  else next.delete(item.id);
                  setKinds(next);
                }}
              />
            ))}
          </div>
          <Field label="Replace with">
            <SegmentedControl
              label="Replacement style"
              value={style}
              onChange={setStyle}
              options={[
                { value: "block", label: "█████" },
                { value: "label", label: "[EMAIL]" },
                { value: "partial", label: "•••• 4242" },
              ]}
            />
          </Field>
        </Fragment>
      }
      below={
        <div className="grid gap-3 lg:grid-cols-2">
          <Field label="Also redact these words or names (one per line)">
            {(id) => <Textarea id={id} rows={3} value={custom} onChange={(e) => setCustom(e.target.value)} />}
          </Field>
          <div className="card max-h-48 overflow-auto p-3 text-[13px] leading-relaxed whitespace-pre-wrap">
            <span className="label mb-1 block">Highlighted matches</span>
            {highlighted}
          </div>
        </div>
      }
    />
  );
}
