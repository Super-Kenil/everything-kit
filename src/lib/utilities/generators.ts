import { WORDS } from "./words";

const SETS = {
  lower: "abcdefghijklmnopqrstuvwxyz",
  upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  digits: "0123456789",
  symbols: "!@#$%^&*()-_=+[]{};:,.<>/?~",
};

const AMBIGUOUS = /[Il1O0o]/g;

export type PasswordOptions = {
  length: number;
  lower: boolean;
  upper: boolean;
  digits: boolean;
  symbols: boolean;
  avoidAmbiguous: boolean;
};

export type PassphraseOptions = {
  words: number;
  separator: string;
  capitalize: boolean;
  includeNumber: boolean;
};

export const randInt = (max: number) => {
  if (max <= 0) return 0;
  const lim = Math.floor(0x100000000 / max) * max;
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf);
  while (buf[0] >= lim);
  return buf[0] % max;
};

export const randomBytes = (length: number) => {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
};

export const toHex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

export const toBase64 = (bytes: Uint8Array, urlSafe = false) => {
  let raw = "";
  for (const b of bytes) raw += String.fromCharCode(b);
  const b64 = btoa(raw);
  return urlSafe ? b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : b64;
};

const poolOf = (o: PasswordOptions) =>
  (Object.keys(SETS) as (keyof typeof SETS)[])
    .filter((k) => o[k])
    .map((k) => (o.avoidAmbiguous ? SETS[k].replace(AMBIGUOUS, "") : SETS[k]));

export const poolSize = (o: PasswordOptions) => poolOf(o).reduce((n, p) => n + p.length, 0);

export const generatePassword = (o: PasswordOptions) => {
  const pools = poolOf(o);
  if (!pools.length) return "";
  const all = pools.join("");
  const length = Math.max(pools.length, Math.min(256, Math.floor(o.length)));
  const chars = pools.map((p) => p[randInt(p.length)]);
  while (chars.length < length) chars.push(all[randInt(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
};

export const generatePassphrase = (o: PassphraseOptions) => {
  const count = Math.max(2, Math.min(20, o.words));
  const words = Array.from({ length: count }, () => {
    const w = WORDS[randInt(WORDS.length)];
    return o.capitalize ? w[0].toUpperCase() + w.slice(1) : w;
  });
  if (o.includeNumber) words[randInt(words.length)] += String(randInt(10));
  return words.join(o.separator);
};

export const randomString = (length: number, alphabet: string) => {
  const chars = [...new Set(alphabet)].join("");
  if (!chars) return "";
  return Array.from({ length: Math.max(1, Math.min(4096, length)) }, () => chars[randInt(chars.length)]).join("");
};

export const entropyBits = (pool: number, length: number) => (pool > 1 ? length * Math.log2(pool) : 0);

export const passphraseEntropy = (o: PassphraseOptions) => {
  const count = Math.max(2, Math.min(20, o.words));
  return count * Math.log2(WORDS.length) + (o.includeNumber ? Math.log2(10 * count) : 0);
};

export const strengthLabel = (bits: number) =>
  bits < 40
    ? { label: "Weak", level: 0 }
    : bits < 60
      ? { label: "Fair", level: 1 }
      : bits < 80
        ? { label: "Strong", level: 2 }
        : bits < 128
          ? { label: "Very strong", level: 3 }
          : { label: "Excellent", level: 4 };

export const crackTime = (bits: number) => {
  const seconds = 2 ** bits / 2 / 1e10;
  if (seconds > 315576e5 * 1e9) return "far longer than the age of the universe";
  for (const [unit, label] of [
    [315576e5 * 1e6, "million years"],
    [315576e5 * 1e3, "thousand years"],
    [315576e5, "years"],
    [86400, "days"],
    [3600, "hours"],
    [60, "minutes"],
  ] as const) {
    if (seconds >= unit) return `${Math.round(seconds / unit).toLocaleString()} ${label}`;
  }
  return seconds < 1 ? "instantly" : `${Math.round(seconds)} seconds`;
};

export const RANDOM_ALPHABETS = {
  alnum: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789",
  lower: "abcdefghijklmnopqrstuvwxyz0123456789",
  hex: "0123456789abcdef",
  digits: "0123456789",
  base58: "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz",
} as const;

export type RandomAlphabet = keyof typeof RANDOM_ALPHABETS | "custom";
