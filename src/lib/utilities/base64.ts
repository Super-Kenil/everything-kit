export class Base64Error extends Error {}

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 32768) {
    bin += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + 32768)));
  }
  return btoa(bin);
}

export function toUrlSafe(b64: string, pad = false): string {
  const url = b64.replace(/\+/g, "-").replace(/\//g, "_");
  return pad ? url : url.replace(/=+$/, "");
}

export function base64ToBytes(raw: string): Uint8Array {
  let cleaned = raw.trim();
  const dataPrefix = cleaned.match(/^data:([^;,]*)(;[^,]*)?,/);
  if (dataPrefix) cleaned = cleaned.slice(dataPrefix[0].length);
  cleaned = cleaned.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");

  if (/[^A-Za-z0-9+/=]/.test(cleaned)) {
    const bad = cleaned.match(/[^A-Za-z0-9+/=]/)![0];
    throw new Base64Error(`Invalid character “${bad}”. Base64 may only contain A–Z, a–z, 0–9, +, / (or - and _ for URL-safe) and = padding.`);
  }
  const stripped = cleaned.replace(/=+$/, "");
  if (stripped.includes("=")) throw new Base64Error("Padding (=) can only appear at the end.");
  if (stripped.length % 4 === 1) throw new Base64Error("The input length is not valid Base64, it may be truncated.");

  const bin = atob(stripped + "=".repeat((4 - (stripped.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function dataUrlMime(input: string): string | null {
  const m = input.trim().match(/^data:([^;,]+)/);
  return m ? m[1] : null;
}

export function decodeToText(input: string): { text: string; validUtf8: boolean; bytes: Uint8Array } {
  const bytes = base64ToBytes(input);
  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes), validUtf8: true, bytes };
  } catch {
    return { text: new TextDecoder("utf-8").decode(bytes), validUtf8: false, bytes };
  }
}

export function encodeText(text: string, urlSafe = false): string {
  const b64 = bytesToBase64(new TextEncoder().encode(text));
  return urlSafe ? toUrlSafe(b64) : b64;
}
