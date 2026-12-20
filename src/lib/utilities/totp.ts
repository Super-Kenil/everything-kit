const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Decode(input: string): Uint8Array {
  const clean = input.toUpperCase().replace(/[\s=-]/g, "");
  if (!/^[A-Z2-7]*$/.test(clean)) throw new Error("The secret must be Base32 (letters A–Z and digits 2–7).");
  const out: number[] = [];
  let bits = 0;
  let value = 0;
  for (const c of clean) {
    value = (value << 5) | ALPHABET.indexOf(c);
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Uint8Array.from(out);
}

export function base32Encode(bytes: Uint8Array): string {
  let out = "";
  let bits = 0;
  let value = 0;
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

export async function totp(secret: Uint8Array, timeMs: number, period = 30, digits = 6, algorithm = "SHA1"): Promise<string> {
  const key = await crypto.subtle.importKey("raw", secret as BufferSource, { name: "HMAC", hash: `SHA-${algorithm.slice(3)}` }, false, ["sign"]);
  const counter = Math.floor(timeMs / 1000 / period);
  const msg = new Uint8Array(8);
  new DataView(msg.buffer).setUint32(0, Math.floor(counter / 0x100000000));
  new DataView(msg.buffer).setUint32(4, counter >>> 0);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, msg));
  const offset = 15 & mac[mac.length - 1];
  const value = ((127 & mac[offset]) << 24) | (mac[offset + 1] << 16) | (mac[offset + 2] << 8) | mac[offset + 3];
  return String(value % 10 ** digits).padStart(digits, "0");
}

export type UriInfo = {
  type: string;
  label: string;
  issuer: string;
  secret: string;
  algorithm: string;
  digits: number;
  period: number;
  counter: number;
};

export function parseOtpauthUri(uri: string): UriInfo {
  const match = uri.trim().match(/^otpauth:\/\/(totp|hotp)\/([^?]*)\?(.*)$/i);
  if (!match) throw new Error("Not an otpauth:// URI.");
  const params = new URLSearchParams(match[3]);
  const label = decodeURIComponent(match[2]);
  const algorithm = (params.get("algorithm") ?? "SHA1").toUpperCase();
  const secret = (params.get("secret") ?? "").replace(/\s/g, "");
  base32Decode(secret);
  return {
    type: match[1].toLowerCase(),
    label,
    issuer: params.get("issuer") ?? (label.includes(":") ? label.split(":")[0] : ""),
    secret,
    algorithm: algorithm === "SHA256" || algorithm === "SHA512" ? algorithm : "SHA1",
    digits: Number(params.get("digits")) === 8 ? 8 : 6,
    period: Math.max(1, Number(params.get("period")) || 30),
    counter: Number(params.get("counter")) || 0,
  };
}
