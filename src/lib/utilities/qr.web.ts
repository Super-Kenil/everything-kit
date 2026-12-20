import QRCode from "qrcode";

const safeColor = (color: string, fallback: string) => (/^#[0-9a-f]{3,8}$/i.test(color) ? color : fallback);
const escapeSemi = (s: string) => s.replace(/([\\;,:"])/g, "\\$1");

export type QrKind = "url" | "text" | "wifi" | "email" | "phone" | "sms" | "vcard" | "geo";
export type QrEcLevel = "L" | "M" | "Q" | "H";

export interface QrMatrix {
  size: number;
  dark: (row: number, col: number) => boolean;
  version: number;
}

export interface QrStyle {
  fg: string;
  bg: string;
  margin: number;
  rounded: boolean;
}

export class QrTooLongError extends Error {}

export function makeQr(text: string, ecLevel: QrEcLevel): QrMatrix {
  try {
    const qr = QRCode.create(text, { errorCorrectionLevel: ecLevel });
    const size = qr.modules.size;
    return {
      size,
      dark: (row: number, col: number) => Boolean(qr.modules.get(row, col)),
      version: qr.version || Math.round((size - 17) / 4),
    };
  } catch {
    throw new QrTooLongError(
      "Too much content for a QR code at this error-correction level. Shorten it or lower the level."
    );
  }
}

export function drawQr(ctx: CanvasRenderingContext2D, qr: QrMatrix, style: QrStyle, scale: number) {
  const modules = qr.size + 2 * style.margin;
  ctx.canvas.width = ctx.canvas.height = modules * scale;
  ctx.fillStyle = style.bg;
  ctx.fillRect(0, 0, modules * scale, modules * scale);
  ctx.fillStyle = style.fg;
  for (let r = 0; r < qr.size; r++) {
    for (let c = 0; c < qr.size; c++) {
      if (!qr.dark(r, c)) continue;
      const x = (c + style.margin) * scale;
      const y = (r + style.margin) * scale;
      if (style.rounded) {
        ctx.beginPath();
        ctx.arc(x + scale / 2, y + scale / 2, scale / 2, 0, 2 * Math.PI);
        ctx.fill();
      } else {
        ctx.fillRect(x, y, scale, scale);
      }
    }
  }
}

export function qrSvg(qr: QrMatrix, style: QrStyle, unitPx = 10): string {
  const fg = safeColor(style.fg, "#000000");
  const bg = safeColor(style.bg, "#ffffff");
  const total = qr.size + 2 * style.margin;
  let path = "";
  for (let r = 0; r < qr.size; r++) {
    for (let c = 0; c < qr.size; c++) {
      if (!qr.dark(r, c)) continue;
      const x = c + style.margin;
      const y = r + style.margin;
      path += style.rounded ? `M${x + 0.5},${y}a.5,.5 0 1,1 0,1a.5,.5 0 1,1 0,-1z` : `M${x},${y}h1v1h-1z`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${total * unitPx}" height="${total * unitPx}" shape-rendering="${style.rounded ? "auto" : "crispEdges"}"><rect width="100%" height="100%" fill="${bg}"/><path fill="${fg}" d="${path}"/></svg>`;
}

export function qrPayload(kind: QrKind, fields: Record<string, string>): string {
  switch (kind) {
    case "url":
      return fields.url?.trim() ?? "";
    case "text":
      return fields.text ?? "";
    case "email": {
      const qs = new URLSearchParams();
      if (fields.subject) qs.set("subject", fields.subject);
      if (fields.body) qs.set("body", fields.body);
      const query = qs.toString().replace(/\+/g, "%20");
      return `mailto:${fields.to ?? ""}${query ? `?${query}` : ""}`;
    }
    case "phone":
      return `tel:${(fields.phone ?? "").replace(/[^\d+]/g, "")}`;
    case "sms":
      return `SMSTO:${(fields.phone ?? "").replace(/[^\d+]/g, "")}:${fields.message ?? ""}`;
    case "wifi":
      return `WIFI:T:${fields.security || "WPA"};S:${escapeSemi(fields.ssid ?? "")};${
        fields.security === "nopass" ? "" : `P:${escapeSemi(fields.password ?? "")};`
      }${fields.hidden === "true" ? "H:true;" : ""};`;
    case "vcard":
      return [
        "BEGIN:VCARD",
        "VERSION:3.0",
        `N:${escapeSemi(fields.last ?? "")};${escapeSemi(fields.first ?? "")};;;`,
        `FN:${escapeSemi([fields.first, fields.last].filter(Boolean).join(" "))}`,
        fields.org && `ORG:${escapeSemi(fields.org)}`,
        fields.title && `TITLE:${escapeSemi(fields.title)}`,
        fields.phone && `TEL;TYPE=CELL:${fields.phone}`,
        fields.email && `EMAIL:${fields.email}`,
        fields.url && `URL:${fields.url}`,
        "END:VCARD",
      ]
        .filter(Boolean)
        .join("\n");
    case "geo":
      return `geo:${fields.lat ?? 0},${fields.lng ?? 0}`;
  }
}

export function describePayload(raw: string): { kind: string; label: string; href?: string } {
  if (/^https?:\/\//i.test(raw)) return { kind: "url", label: "Link", href: raw };
  if (/^mailto:/i.test(raw)) return { kind: "email", label: "Email", href: raw };
  if (/^tel:/i.test(raw)) return { kind: "phone", label: "Phone number", href: raw };
  if (/^WIFI:/i.test(raw)) {
    const ssid = raw.match(/S:((?:\\.|[^;])*)/)?.[1]?.replace(/\\(.)/g, "$1");
    return { kind: "wifi", label: `Wi-Fi network${ssid ? ` “${ssid}”` : ""}` };
  }
  if (/^BEGIN:VCARD/i.test(raw)) return { kind: "vcard", label: "Contact card" };
  if (/^geo:/i.test(raw)) return { kind: "geo", label: "Location" };
  if (/^SMSTO:/i.test(raw)) return { kind: "sms", label: "Text message" };
  return { kind: "text", label: "Text" };
}
