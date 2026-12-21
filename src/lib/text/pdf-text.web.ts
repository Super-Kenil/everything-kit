"use client";

import { PDFDocument, StandardFonts, rgb, type PDFFont } from "@cantoo/pdf-lib";
import type { ErrorInfo } from "@/components/tool/kit/display";
import { site } from "@/lib/site";

export type StampFont = "Helvetica" | "Times" | "Courier";

export type TextPdfOpts = {
  font: StampFont;
  size: number;
  lineHeight: number;
  margin: number;
  paper: "a4" | "letter";
  title: string;
  pageNumbers: boolean;
};

const FONTS = {
  Helvetica: StandardFonts.Helvetica,
  Times: StandardFonts.TimesRoman,
  Courier: StandardFonts.Courier,
} as const;

export function wrapPdfText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const tok of text.split(/(\s+)/)) {
    if (!tok) continue;
    const next = line + tok;
    if (font.widthOfTextAtSize(next, size) <= maxWidth) {
      line = next;
      continue;
    }
    if (line.trim()) out.push(line.trimEnd());
    line = tok.trimStart();
    while (font.widthOfTextAtSize(line, size) > maxWidth && line.length > 1) {
      let n = line.length;
      while (n > 1 && font.widthOfTextAtSize(line.slice(0, n), size) > maxWidth) n--;
      out.push(line.slice(0, n));
      line = line.slice(n);
    }
  }
  if (line.trim() || !out.length) out.push(line.trimEnd());
  return out;
}

export async function textToPdf(text: string, opts: TextPdfOpts): Promise<{ bytes: Uint8Array; pages: number; replaced: number }> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(FONTS[opts.font]);
  const bold = await doc.embedFont(
    opts.font === "Courier"
      ? StandardFonts.CourierBold
      : opts.font === "Times"
        ? StandardFonts.TimesRomanBold
        : StandardFonts.HelveticaBold,
  );
  const canEncode = (c: string) => {
    try {
      font.encodeText(c);
      return true;
    } catch {
      return false;
    }
  };
  let replaced = 0;
  const clean = (s: string) =>
    Array.from(s.replace(/\t/g, "    "), (c) => (canEncode(c) ? c : (replaced++, "?"))).join("");

  const [W, H] = opts.paper === "a4" ? [595.28, 841.89] : [612, 792];
  const max = W - 2 * opts.margin;
  const lh = opts.size * opts.lineHeight;
  if (opts.title.trim()) doc.setTitle(opts.title.trim());
  doc.setCreator(site.name);

  let page = doc.addPage([W, H]);
  let y = H - opts.margin;
  const nextPage = () => {
    page = doc.addPage([W, H]);
    y = H - opts.margin;
  };

  if (opts.title.trim()) {
    for (const l of wrapPdfText(clean(opts.title.trim()), bold, 1.6 * opts.size, max)) {
      page.drawText(l, { x: opts.margin, y: y - 1.6 * opts.size, size: 1.6 * opts.size, font: bold });
      y -= 1.6 * opts.size * 1.3;
    }
    y -= 0.6 * lh;
  }

  for (const raw of text.replace(/\r\n?/g, "\n").split("\n")) {
    const line = clean(raw);
    for (const l of line ? wrapPdfText(line, font, opts.size, max) : [""]) {
      if (y - lh < opts.margin) nextPage();
      if (l) page.drawText(l, { x: opts.margin, y: y - opts.size, size: opts.size, font });
      y -= lh;
    }
  }

  const pages = doc.getPages();
  if (opts.pageNumbers && pages.length > 1) {
    pages.forEach((p, i) => {
      const label = `${i + 1} / ${pages.length}`;
      p.drawText(label, { x: (W - font.widthOfTextAtSize(label, 9)) / 2, y: opts.margin / 2, size: 9, font, color: rgb(0.4, 0.4, 0.4) });
    });
  }

  return { bytes: await doc.save(), pages: pages.length, replaced };
}

export function pdfErrorInfo(e: unknown): ErrorInfo {
  const err = e as { code?: string; name?: string; message?: string } | undefined;
  const msg = err?.message ?? "";
  if (err?.code === "password" || err?.name === "PasswordException" || /password|encrypt/i.test(msg)) {
    return {
      title: "This PDF is password-protected.",
      reason: "Encrypted PDFs can’t be modified without removing the protection first.",
      action: "Remove the password with Unlock PDF (it runs in this browser too), then try again.",
    };
  }
  return {
    title: "This PDF could not be processed.",
    reason: "It may be encrypted, corrupted, or unsupported by this browser.",
    action: "Try another PDF, or remove the password using the original application.",
  };
}
