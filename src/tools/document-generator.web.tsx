"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { PDFDocument, StandardFonts, rgb } from "@cantoo/pdf-lib";
import { Download, Plus, Printer, RotateCcw, Trash2 } from "lucide-react";
import { Button, IconButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { useDebounced } from "@/components/tool/kit/hooks";
import { Field, Input, Textarea } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { PanelSection } from "@/components/tool/kit/panel";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Select } from "@/components/tool/kit/select";
import { toast } from "@/components/tool/kit/toast";
import { downloadBlob, presetFlag, presetString, type ToolPreset } from "@/lib/design/helpers";
import { pdfBlob } from "@/lib/pdf";
import { loadDraft, saveDraft } from "@/lib/text/drafts";

type Kind = "invoice" | "receipt" | "quote" | "bill" | "expense" | "packing" | "purchase" | "proforma" | "credit";
type Party = { name: string; details: string };
type LineItem = { id: string; description: string; qty: number; price: number; date?: string };
type Doc = {
  kind: Kind;
  number: string;
  date: string;
  due: string;
  currency: string;
  seller: Party;
  buyer: Party;
  items: LineItem[];
  taxRate: number;
  taxLabel: string;
  discount: number;
  discountType: "percent" | "amount";
  shipping: number;
  paymentMethod: string;
  notes: string;
  terms: string;
  qtyLabel: string;
  paper: "letter" | "a4";
};
type KindMeta = { title: string; numberLabel: string; dueLabel: string | null; buyerLabel: string; sellerLabel: string; prices: boolean };

const KIND_ORDER: Kind[] = ["invoice", "receipt", "quote", "bill", "expense", "packing", "purchase", "proforma", "credit"];

const KINDS: Record<Kind, KindMeta> = {
  invoice: { title: "Invoice", numberLabel: "Invoice no.", dueLabel: "Due date", buyerLabel: "Bill to", sellerLabel: "From", prices: true },
  receipt: { title: "Receipt", numberLabel: "Receipt no.", dueLabel: null, buyerLabel: "Received from", sellerLabel: "Issued by", prices: true },
  quote: { title: "Quote", numberLabel: "Quote no.", dueLabel: "Valid until", buyerLabel: "Prepared for", sellerLabel: "From", prices: true },
  bill: { title: "Bill", numberLabel: "Bill no.", dueLabel: null, buyerLabel: "Customer", sellerLabel: "From", prices: true },
  expense: { title: "Expense report", numberLabel: "Report no.", dueLabel: null, buyerLabel: "Submitted to", sellerLabel: "Employee", prices: true },
  packing: { title: "Packing slip", numberLabel: "Order no.", dueLabel: null, buyerLabel: "Ship to", sellerLabel: "From", prices: false },
  purchase: { title: "Purchase order", numberLabel: "PO no.", dueLabel: "Deliver by", buyerLabel: "Vendor", sellerLabel: "Ordered by", prices: true },
  proforma: { title: "Proforma invoice", numberLabel: "Proforma no.", dueLabel: "Valid until", buyerLabel: "Bill to", sellerLabel: "From", prices: true },
  credit: { title: "Credit note", numberLabel: "Credit note no.", dueLabel: null, buyerLabel: "Credit to", sellerLabel: "From", prices: true },
};

const CURRENCIES = ["USD", "EUR", "GBP", "INR", "JPY", "CAD", "AUD", "CHF", "CNY", "SGD", "AED", "BRL", "MXN", "ZAR", "SEK", "NZD"];
const NUMBER_PREFIX: Record<Kind, string> = { invoice: "INV", receipt: "RCT", quote: "QT", bill: "BILL", expense: "EXP", packing: "ORD", purchase: "PO", proforma: "PRO", credit: "CN" };

let itemSeq = 0;
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

function totals(doc: Doc) {
  const subtotal = round2(doc.items.reduce((sum, item) => sum + (Number(item.qty) || 0) * (Number(item.price) || 0), 0));
  const rawDiscount = doc.discountType === "percent" ? (subtotal * (doc.discount || 0)) / 100 : doc.discount || 0;
  const discount = round2(Math.min(subtotal, Math.max(0, rawDiscount)));
  const tax = round2(((subtotal - discount) * (doc.taxRate || 0)) / 100);
  const shipping = round2(doc.shipping || 0);
  const quantity = doc.items.reduce((sum, item) => sum + (Number(item.qty) || 0), 0);
  return { subtotal, discount, tax, shipping, total: round2(subtotal - discount + tax + shipping), quantity };
}

function money(value: number, currency: string, locale?: string) {
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}

const today = () => new Date().toISOString().slice(0, 10);
const plusDays = (days: number) => new Date(Date.now() + 864e5 * days).toISOString().slice(0, 10);
const newItem = (description = "", qty = 1, price = 0): LineItem => ({ id: `${Date.now().toString(36)}-${itemSeq++}`, description, qty, price });

function initialDoc(kind: Kind, hourly = false): Doc {
  const year = new Date().getFullYear();
  return {
    kind,
    number: `${NUMBER_PREFIX[kind]}-${year}-001`,
    date: today(),
    due: kind === "quote" ? plusDays(30) : plusDays(14),
    currency: "USD",
    seller: { name: "Your Studio LLC", details: "123 Market Street\nSan Francisco, CA 94103\nhello@yourstudio.com" },
    buyer: { name: "Client Company Inc.", details: "500 Oak Avenue\nAustin, TX 78701" },
    items:
      kind === "expense"
        ? [
            { ...newItem("Flight to client site", 1, 420), date: today() },
            { ...newItem("Hotel: 2 nights", 2, 165), date: today() },
            { ...newItem("Meals", 1, 86.4), date: today() },
          ]
        : hourly
          ? [newItem("Design consulting (hours)", 12.5, 120), newItem("Development (hours)", 20, 140)]
          : [newItem("Website design", 1, 2400), newItem("Logo & brand assets", 1, 900), newItem("Hosting (12 months)", 12, 15)],
    taxRate: 8.5 * (kind !== "expense" && kind !== "packing" ? 1 : 0),
    taxLabel: "Tax",
    discount: 0,
    discountType: "percent",
    shipping: 0,
    paymentMethod: kind === "receipt" ? "Card" : "",
    notes:
      kind === "quote" || kind === "proforma"
        ? "Prices are valid until the date above."
        : kind === "receipt"
          ? "Thank you for your payment."
          : kind === "purchase"
            ? "Please confirm this order and the delivery date."
            : kind === "credit"
              ? "This credit will be applied to your next invoice or refunded on request."
              : "Thank you for your business!",
    terms: kind === "invoice" ? "Payment due within 14 days. Bank transfer to: Example Bank · IBAN XX00 0000 0000 0000" : "",
    qtyLabel: hourly ? "Hours" : "Qty",
    paper: "letter",
  };
}

const WIN_ANSI_EXTRA = new Set("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘'“”•–—˜™š›œžŸ");

function encodable(ch: string): boolean {
  return (ch.codePointAt(0) ?? 0) <= 0xff || WIN_ANSI_EXTRA.has(ch);
}

async function makePdf(doc: Doc): Promise<{ bytes: Uint8Array; replaced: number }> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let replaced = 0;
  const safe = (text: string) =>
    Array.from(text.replace(/\r/g, ""), (ch) => (ch === "\n" || encodable(ch) ? ch : (replaced++, "?"))).join("");
  const meta = KINDS[doc.kind];
  const [pageW, pageH] = doc.paper === "a4" ? [595.28, 841.89] : [612, 792];
  const ink = rgb(0.07, 0.07, 0.07);
  const muted = rgb(0.38, 0.37, 0.35);
  const faint = rgb(0.85, 0.83, 0.79);
  pdf.setTitle(`${meta.title} ${doc.number}`);
  pdf.setCreator("Everything Kit");
  pdf.setProducer("Everything Kit (local)");
  let page = pdf.addPage([pageW, pageH]);
  let y = pageH - 48;
  const text = (s: string, x: number, yy: number, size: number, f = font, color = ink) => page.drawText(safe(s), { x, y: yy, size, font: f, color });
  const textRight = (s: string, xRight: number, yy: number, size: number, f = font, color = ink) => text(s, xRight - f.widthOfTextAtSize(safe(s), size), yy, size, f, color);
  const wrap = (s: string, width: number, size: number, f = font) => {
    const lines: string[] = [];
    for (const rawLine of safe(s).split("\n")) {
      let line = "";
      for (const word of rawLine.split(/\s+/)) {
        const next = line ? `${line} ${word}` : word;
        if (f.widthOfTextAtSize(next, size) > width && line) {
          lines.push(line);
          line = word;
        } else line = next;
      }
      lines.push(line);
    }
    return lines;
  };
  const fmt = (n: number) => money(n, doc.currency, "en-US");

  text(meta.title.toUpperCase(), 48, y - 26, 28, bold);
  const sellerLines = [doc.seller.name, ...doc.seller.details.split("\n")].filter(Boolean);
  sellerLines.forEach((line, i) => textRight(line, pageW - 48, y - 10 - 13 * i, i === 0 ? 11 : 9.5, i === 0 ? bold : font, i === 0 ? ink : muted));
  y -= Math.max(52, 16 + 13 * sellerLines.length);
  page.drawRectangle({ x: 48, y: y - 4, width: pageW - 96, height: 2, color: ink });
  y -= 26;

  const metaRows: [string, string][] = [
    [meta.numberLabel, doc.number],
    ["Date", doc.date],
  ];
  if (meta.dueLabel && doc.due) metaRows.push([meta.dueLabel, doc.due]);
  if (doc.kind === "receipt" && doc.paymentMethod) metaRows.push(["Paid by", doc.paymentMethod]);
  metaRows.forEach(([label, value], i) => {
    textRight(label, pageW - 48 - 120, y - 15 * i, 9, bold, muted);
    textRight(value, pageW - 48, y - 15 * i, 10);
  });
  text(meta.buyerLabel.toUpperCase(), 48, y, 8.5, bold, muted);
  const buyerLines = [doc.buyer.name, ...doc.buyer.details.split("\n")].filter(Boolean);
  buyerLines.forEach((line, i) => text(line, 48, y - 15 - 13 * i, i === 0 ? 11 : 9.5, i === 0 ? bold : font));
  y -= Math.max(15 * metaRows.length, 15 + 13 * buyerLines.length) + 26;

  const cols = meta.prices
    ? doc.kind === "expense"
      ? [48, 118, pageW - 48 - 210, pageW - 48 - 120, pageW - 48]
      : [48, pageW - 48 - 210, pageW - 48 - 120, pageW - 48]
    : [48, pageW - 48];
  const tableHeader = () => {
    page.drawRectangle({ x: 48, y: y - 6, width: pageW - 96, height: 22, color: ink });
    const white = rgb(1, 1, 1);
    if (doc.kind === "expense") {
      text("DATE", cols[0] + 6, y, 8.5, bold, white);
      text("DESCRIPTION", cols[1], y, 8.5, bold, white);
    } else text("DESCRIPTION", cols[0] + 6, y, 8.5, bold, white);
    if (meta.prices) {
      const offset = doc.kind === "expense" ? 1 : 0;
      textRight(doc.qtyLabel.toUpperCase(), cols[2 + offset] - 10, y, 8.5, bold, white);
      textRight("PRICE", cols[3 + offset] - 10, y, 8.5, bold, white);
      textRight("AMOUNT", cols[cols.length - 1] - 6, y, 8.5, bold, white);
    } else textRight(doc.qtyLabel.toUpperCase(), pageW - 48 - 6, y, 8.5, bold, white);
    y -= 26;
  };

  tableHeader();
  for (const item of doc.items) {
    const descX = doc.kind === "expense" ? cols[1] : cols[0] + 6;
    const descW = (meta.prices ? (doc.kind === "expense" ? cols[2] : cols[1]) - 20 : pageW - 48 - 80) - descX;
    const lines = wrap(item.description || "-", descW, 10);
    const rowH = 13 * Math.max(1, lines.length) + 8;
    if (y - rowH < 188) {
      page = pdf.addPage([pageW, pageH]);
      y = pageH - 48;
      tableHeader();
    }
    if (doc.kind === "expense") text(item.date ?? "", cols[0] + 6, y, 9.5, font, muted);
    lines.forEach((line, i) => text(line, descX, y - 13 * i, 10));
    if (meta.prices) {
      const offset = doc.kind === "expense" ? 1 : 0;
      textRight(String(item.qty), cols[2 + offset] - 10, y, 10);
      textRight(fmt(item.price), cols[3 + offset] - 10, y, 10);
      textRight(fmt((Number(item.qty) || 0) * (Number(item.price) || 0)), cols[cols.length - 1] - 6, y, 10, bold);
    } else textRight(String(item.qty), pageW - 48 - 6, y, 10, bold);
    y -= rowH;
    page.drawLine({ start: { x: 48, y: y + 8 }, end: { x: pageW - 48, y: y + 8 }, thickness: 0.75, color: faint });
  }

  const sum = totals(doc);
  y -= 8;
  if (meta.prices) {
    const rows: [string, string, boolean][] = [["Subtotal", fmt(sum.subtotal), false]];
    if (sum.discount) rows.push([`Discount${doc.discountType === "percent" ? ` (${doc.discount}%)` : ""}`, `−${fmt(sum.discount)}`, false]);
    if (doc.taxRate) rows.push([`${doc.taxLabel || "Tax"} (${doc.taxRate}%)`, fmt(sum.tax), false]);
    if (sum.shipping) rows.push(["Shipping", fmt(sum.shipping), false]);
    rows.push([doc.kind === "receipt" ? "Amount paid" : doc.kind === "expense" ? "Total to reimburse" : doc.kind === "credit" ? "Total credit" : "Total", fmt(sum.total), true]);
    for (const [label, value, grand] of rows) {
      if (grand) {
        page.drawRectangle({ x: pageW - 48 - 230, y: y - 8, width: 230, height: 26, color: rgb(1, 0.85, 0.3), borderColor: ink, borderWidth: 1.5 });
        text(label.toUpperCase(), pageW - 48 - 222, y, 10, bold);
        textRight(value, pageW - 48 - 8, y, 13, bold);
        y -= 34;
      } else {
        textRight(label, pageW - 48 - 110, y, 9.5, font, muted);
        textRight(value, pageW - 48 - 8, y, 10);
        y -= 16;
      }
    }
  } else {
    textRight(`Total items: ${sum.quantity}`, pageW - 48 - 6, y, 10, bold);
    y -= 24;
  }

  for (const [label, body] of [
    ["Notes", doc.notes],
    ["Terms", doc.terms],
  ] as const) {
    if (!body.trim()) continue;
    if (y < 108) {
      page = pdf.addPage([pageW, pageH]);
      y = pageH - 48;
    }
    text(label.toUpperCase(), 48, y, 8.5, bold, muted);
    y -= 14;
    for (const line of wrap(body, pageW - 96, 9.5)) {
      text(line, 48, y, 9.5);
      y -= 13;
    }
    y -= 10;
  }

  const pages = pdf.getPages();
  pages.forEach((p, i) => {
    const label = `${doc.number} · page ${i + 1} of ${pages.length}`;
    p.drawText(safe(label), { x: pageW - 48 - font.widthOfTextAtSize(safe(label), 8), y: 24, size: 8, font, color: muted });
  });
  return { bytes: await pdf.save(), replaced };
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);

export default function DocumentGenerator({ preset }: { preset?: ToolPreset }) {
  const kind = presetString(preset, "kind", KIND_ORDER) ?? "invoice";
  const draftKey = `document-${kind}`;
  const [doc, setDoc] = useState<Doc>(() => initialDoc(kind, presetFlag(preset, "hourly")));
  const [hydrated, setHydrated] = useState(false);
  const meta = KINDS[doc.kind];
  const sum = totals(doc);

  const previewHtml = useMemo(() => {
    const m = KINDS[doc.kind];
    const t = totals(doc);
    const moneyHtml = (n: number) => escapeHtml(money(n, doc.currency));
    const multiline = (s: string) => escapeHtml(s).replace(/\n/g, "<br>");
    const rows = doc.items
      .map(
        (item) =>
          `<tr>${doc.kind === "expense" ? `<td>${escapeHtml(item.date ?? "")}</td>` : ""}<td>${multiline(item.description)}</td><td class="n">${escapeHtml(String(item.qty))}</td>${m.prices ? `<td class="n">${moneyHtml(item.price)}</td><td class="n b">${moneyHtml((Number(item.qty) || 0) * (Number(item.price) || 0))}</td>` : ""}</tr>`,
      )
      .join("");
    const totalsHtml = m.prices
      ? `<table class="tot"><tr><td>Subtotal</td><td class="n">${moneyHtml(t.subtotal)}</td></tr>${t.discount ? `<tr><td>Discount</td><td class="n">−${moneyHtml(t.discount)}</td></tr>` : ""}${doc.taxRate ? `<tr><td>${escapeHtml(doc.taxLabel || "Tax")} (${doc.taxRate}%)</td><td class="n">${moneyHtml(t.tax)}</td></tr>` : ""}${t.shipping ? `<tr><td>Shipping</td><td class="n">${moneyHtml(t.shipping)}</td></tr>` : ""}<tr class="grand"><td>${doc.kind === "receipt" ? "Amount paid" : doc.kind === "credit" ? "Total credit" : "Total"}</td><td class="n">${moneyHtml(t.total)}</td></tr></table>`
      : `<p class="b" style="text-align:right">Total items: ${t.quantity}</p>`;
    return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(m.title)} ${escapeHtml(doc.number)}</title><style>
@page{size:${doc.paper === "a4" ? "A4" : "letter"};margin:16mm}body{font:13px/1.45 Inter,Helvetica,Arial,sans-serif;color:#111;margin:0}
h1{font-size:34px;letter-spacing:-.03em;margin:0;text-transform:uppercase}.hd{display:flex;justify-content:space-between;border-bottom:3px solid #111;padding-bottom:14px}
.seller{text-align:right;color:#555}.seller b{color:#111}.meta{display:flex;justify-content:space-between;margin:22px 0}.lbl{font-size:10px;font-weight:700;letter-spacing:.08em;color:#666;text-transform:uppercase}
table{width:100%;border-collapse:collapse}th{background:#111;color:#fff;text-align:left;font-size:10px;letter-spacing:.06em;text-transform:uppercase;padding:7px}td{padding:8px 7px;border-bottom:1px solid #ddd;vertical-align:top}
.n{text-align:right;white-space:nowrap}.b{font-weight:700}.tot{width:300px;margin:16px 0 0 auto}.tot td{border:0;padding:4px 7px}.grand td{background:#ffd84d;border:2px solid #111;font-weight:800;font-size:15px}
.notes{margin-top:26px}@media screen{body{padding:32px}}</style></head><body>
<div class="hd"><h1>${escapeHtml(m.title)}</h1><div class="seller"><b>${escapeHtml(doc.seller.name)}</b><br>${multiline(doc.seller.details)}</div></div>
<div class="meta"><div><div class="lbl">${escapeHtml(m.buyerLabel)}</div><b>${escapeHtml(doc.buyer.name)}</b><br>${multiline(doc.buyer.details)}</div>
<div style="text-align:right"><div><span class="lbl">${escapeHtml(m.numberLabel)}</span> ${escapeHtml(doc.number)}</div><div><span class="lbl">Date</span> ${escapeHtml(doc.date)}</div>${m.dueLabel && doc.due ? `<div><span class="lbl">${escapeHtml(m.dueLabel)}</span> ${escapeHtml(doc.due)}</div>` : ""}${doc.kind === "receipt" && doc.paymentMethod ? `<div><span class="lbl">Paid by</span> ${escapeHtml(doc.paymentMethod)}</div>` : ""}</div></div>
<table><thead><tr>${doc.kind === "expense" ? "<th>Date</th>" : ""}<th>Description</th><th class="n">${escapeHtml(doc.qtyLabel)}</th>${m.prices ? '<th class="n">Price</th><th class="n">Amount</th>' : ""}</tr></thead><tbody>${rows}</tbody></table>
${totalsHtml}${doc.notes ? `<div class="notes"><div class="lbl">Notes</div>${multiline(doc.notes)}</div>` : ""}${doc.terms ? `<div class="notes"><div class="lbl">Terms</div>${multiline(doc.terms)}</div>` : ""}
</body></html>`;
  }, [doc]);

  const debounced = useDebounced(doc, 600);
  const printRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    let active = true;
    loadDraft(draftKey).then((draft) => {
      if (!active) return;
      if (draft?.text) {
        try {
          setDoc({ ...initialDoc(kind), ...JSON.parse(draft.text), kind });
        } catch {}
      }
      setHydrated(true);
    });
    return () => {
      active = false;
    };
  }, [draftKey, kind]);

  useEffect(() => {
    if (hydrated) saveDraft(draftKey, JSON.stringify(debounced)).catch(() => {});
  }, [debounced, draftKey, hydrated]);

  const setField = <K extends keyof Doc>(key: K, value: Doc[K]) => setDoc((d) => ({ ...d, [key]: value }));
  const setParty = (key: "seller" | "buyer", patch: Partial<Party>) => setDoc((d) => ({ ...d, [key]: { ...d[key], ...patch } }));
  const setItem = (id: string, patch: Partial<LineItem>) => setDoc((d) => ({ ...d, items: d.items.map((item) => (item.id === id ? { ...item, ...patch } : item)) }));

  useToolStatus(meta.prices ? `${doc.items.length} items · total ${money(sum.total, doc.currency)} · saved in this browser` : `${doc.items.length} lines · ${sum.quantity} items`);

  const exportPdf = async () => {
    const { bytes, replaced } = await makePdf(doc);
    downloadBlob(pdfBlob(bytes), `${doc.number || meta.title}.pdf`);
    if (replaced) toast(`${replaced} character${replaced === 1 ? "" : "s"} can't be drawn by the built-in PDF font, use Print → Save as PDF for non-Latin text`, "info", 5000);
  };

  const panel = (
    <Fragment>
      <PanelSection title="Document">
        <Field label={meta.numberLabel}>{(id) => <Input id={id} value={doc.number} onChange={(e) => setField("number", e.target.value)} />}</Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Date">{(id) => <Input id={id} type="date" value={doc.date} onChange={(e) => setField("date", e.target.value)} />}</Field>
          {meta.dueLabel && <Field label={meta.dueLabel}>{(id) => <Input id={id} type="date" value={doc.due} onChange={(e) => setField("due", e.target.value)} />}</Field>}
        </div>
        {meta.prices && (
          <Field label="Currency">
            {(id) => (
              <Select id={id} value={doc.currency} onChange={(e) => setField("currency", e.target.value)}>
                {CURRENCIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
            )}
          </Field>
        )}
        {doc.kind === "receipt" && <Field label="Payment method">{(id) => <Input id={id} value={doc.paymentMethod} onChange={(e) => setField("paymentMethod", e.target.value)} />}</Field>}
        <Field label="Paper">
          <SegmentedControl
            label="Paper"
            size="xs"
            value={doc.paper}
            onChange={(v) => setField("paper", v)}
            options={[
              { value: "letter", label: "Letter" },
              { value: "a4", label: "A4" },
            ]}
          />
        </Field>
      </PanelSection>
      {(["seller", "buyer"] as const).map((key) => (
        <PanelSection title={key === "seller" ? meta.sellerLabel : meta.buyerLabel} key={key}>
          <Field label="Name">{(id) => <Input id={id} value={doc[key].name} onChange={(e) => setParty(key, { name: e.target.value })} />}</Field>
          <Field label="Address & contact">{(id) => <Textarea id={id} rows={3} value={doc[key].details} onChange={(e) => setParty(key, { details: e.target.value })} />}</Field>
        </PanelSection>
      ))}
      {meta.prices && doc.kind !== "expense" && (
        <PanelSection title="Tax & discount">
          <div className="grid grid-cols-2 gap-2">
            <Field label="Tax label">{(id) => <Input id={id} value={doc.taxLabel} onChange={(e) => setField("taxLabel", e.target.value)} />}</Field>
            <Field label="Tax rate %">{(id) => <Input id={id} inputMode="decimal" value={String(doc.taxRate)} onChange={(e) => setField("taxRate", Number(e.target.value) || 0)} />}</Field>
            <Field label={doc.discountType === "percent" ? "Discount %" : "Discount"}>{(id) => <Input id={id} inputMode="decimal" value={String(doc.discount)} onChange={(e) => setField("discount", Number(e.target.value) || 0)} />}</Field>
            <Field label="Discount type">
              <SegmentedControl
                label="Discount type"
                size="xs"
                value={doc.discountType}
                onChange={(v) => setField("discountType", v)}
                options={[
                  { value: "percent", label: "%" },
                  { value: "amount", label: "Amount" },
                ]}
              />
            </Field>
            <Field label="Shipping">{(id) => <Input id={id} inputMode="decimal" value={String(doc.shipping)} onChange={(e) => setField("shipping", Number(e.target.value) || 0)} />}</Field>
          </div>
        </PanelSection>
      )}
      <PanelSection title="Notes">
        <Field label="Notes">{(id) => <Textarea id={id} rows={2} value={doc.notes} onChange={(e) => setField("notes", e.target.value)} />}</Field>
        {doc.kind !== "packing" && <Field label="Terms / payment details">{(id) => <Textarea id={id} rows={2} value={doc.terms} onChange={(e) => setField("terms", e.target.value)} />}</Field>}
      </PanelSection>
    </Fragment>
  );

  return (
    <ToolLayout panel={panel} panelTitle={meta.title} panelWidth={340}>
      <ToolActions>
        <Button
          variant="ghost"
          icon={RotateCcw}
          onClick={() => {
            if (confirm("Start a new document? The current one will be replaced.")) setDoc(initialDoc(kind));
          }}
        >
          New
        </Button>
        <Button
          icon={Printer}
          onClick={() => {
            const frame = printRef.current;
            if (frame) {
              frame.srcdoc = previewHtml;
              frame.onload = () => frame.contentWindow?.print();
            }
          }}
        >
          Print
        </Button>
        <Button variant="primary" icon={Download} onClick={() => void exportPdf()}>
          PDF
        </Button>
      </ToolActions>
      <div className="grid h-full min-h-0 gap-4 overflow-auto p-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="card flex min-w-0 flex-col p-4" aria-label="Line items">
          <div className="mb-3 flex items-center gap-2">
            <h2 className="label">Line items</h2>
            <Field label="Quantity column" inline className="ml-auto">
              {(id) => <Input id={id} value={doc.qtyLabel} onChange={(e) => setField("qtyLabel", e.target.value)} className="h-8 w-24" />}
            </Field>
          </div>
          <ul className="flex flex-col gap-2">
            {doc.items.map((item, index) => (
              <li className="grid grid-cols-[minmax(0,1fr)_72px_96px_32px] items-start gap-2 rounded-md border border-border p-2" key={item.id}>
                <div className="flex flex-col gap-1">
                  {doc.kind === "expense" && <Input type="date" aria-label={`Item ${index + 1} date`} value={item.date ?? ""} onChange={(e) => setItem(item.id, { date: e.target.value })} className="h-8" />}
                  <Input aria-label={`Item ${index + 1} description`} value={item.description} onChange={(e) => setItem(item.id, { description: e.target.value })} placeholder="Description" />
                </div>
                <Input
                  aria-label={`Item ${index + 1} ${doc.qtyLabel}`}
                  inputMode="decimal"
                  value={String(item.qty)}
                  onChange={(e) => setItem(item.id, { qty: Number(e.target.value) || 0 })}
                  className="text-right"
                />
                {meta.prices ? (
                  <Input
                    aria-label={`Item ${index + 1} price`}
                    inputMode="decimal"
                    value={String(item.price)}
                    onChange={(e) => setItem(item.id, { price: Number(e.target.value) || 0 })}
                    className="text-right"
                  />
                ) : (
                  <span />
                )}
                <IconButton icon={Trash2} label={`Remove item ${index + 1}`} size="sm" onClick={() => setField("items", doc.items.filter((x) => x.id !== item.id))} />
              </li>
            ))}
          </ul>
          <Button variant="secondary" icon={Plus} className="mt-3 self-start" onClick={() => setField("items", [...doc.items, newItem("", 1, 0)])}>
            Add item
          </Button>
          {meta.prices && (
            <dl className="mt-4 ml-auto grid w-64 grid-cols-2 gap-y-1 text-sm">
              <dt>Subtotal</dt>
              <dd className="text-right font-mono">{money(sum.subtotal, doc.currency)}</dd>
              {sum.discount > 0 && (
                <Fragment>
                  <dt>Discount</dt>
                  <dd className="text-right font-mono">−{money(sum.discount, doc.currency)}</dd>
                </Fragment>
              )}
              {doc.taxRate > 0 && (
                <Fragment>
                  <dt>{doc.taxLabel}</dt>
                  <dd className="text-right font-mono">{money(sum.tax, doc.currency)}</dd>
                </Fragment>
              )}
              <dt className="mt-1 border-t border-border pt-1 font-black uppercase">Total</dt>
              <dd className="mt-1 border-t border-border pt-1 text-right font-mono text-[16px] font-black">{money(sum.total, doc.currency)}</dd>
            </dl>
          )}
        </section>
        <section className="card flex min-h-[560px] min-w-0 flex-col overflow-hidden p-0" aria-label="Preview">
          <p className="label border-b border-border px-3 py-2">Preview</p>
          <iframe title={`${meta.title} preview`} sandbox="" srcDoc={previewHtml} className="min-h-0 w-full flex-1 bg-white" />
        </section>
      </div>
      <iframe ref={printRef} title="Print" aria-hidden tabIndex={-1} className="pointer-events-none fixed -left-[9999px] h-0 w-0 opacity-0" />
    </ToolLayout>
  );
}
