import { zip } from "fflate";

export function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

export type ToolPreset = Record<string, unknown>;

export function presetString<T extends string>(
  preset: ToolPreset | undefined,
  key: string,
  allowed?: readonly T[]
): T | undefined {
  const v = preset?.[key];
  if (typeof v === "string") {
    if (!allowed || (allowed as readonly string[]).includes(v)) return v as T;
  }
  return undefined;
}

export function presetNumber(preset: ToolPreset | undefined, key: string): number | undefined {
  const v = preset?.[key];
  return typeof v === "number" ? v : undefined;
}

export function presetFlag(preset: ToolPreset | undefined, key: string): boolean {
  return preset?.[key] === true;
}

const RESERVED_NAMES = /^(con|prn|aux|nul|com\d|lpt\d)$/i;

export function sanitizeFilename(name: string, fallback = "file"): string {
  let clean = String(name ?? "")
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[\\/:*?"<>|]/g, "-")
    .replace(/^\.+/, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean || RESERVED_NAMES.test(clean.replace(/\.[^.]*$/, ""))) clean = fallback;
  if (clean.length > 180) {
    const dot = clean.lastIndexOf(".");
    const ext = dot > 0 && clean.length - dot <= 10 ? clean.slice(dot) : "";
    clean = clean.slice(0, 180 - ext.length) + ext;
  }
  return clean;
}

export function sanitizeArchivePath(path: string): string {
  return path
    .replace(/\\/g, "/")
    .split("/")
    .filter((p) => p && p !== "." && p !== "..")
    .map((p) => sanitizeFilename(p, "_"))
    .join("/");
}

function fileStem(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(0, dot) : name;
}

function fileExt(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1) : "";
}

export function uniqueName(name: string, used: Set<string>): string {
  if (!used.has(name)) {
    used.add(name);
    return name;
  }
  const stem = fileStem(name);
  const ext = fileExt(name);
  for (let i = 2; ; i++) {
    const candidate = ext ? `${stem} (${i}).${ext}` : `${stem} (${i})`;
    if (!used.has(candidate)) {
      used.add(candidate);
      return candidate;
    }
  }
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = sanitizeFilename(filename, "download");
  a.rel = "noopener";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function downloadText(text: string, filename: string, mime = "text/plain;charset=utf-8") {
  downloadBlob(new Blob([text], { type: mime }), filename);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}

export async function copyImageBlob(blob: Blob): Promise<boolean> {
  try {
    if (typeof ClipboardItem === "undefined") return false;
    let png = blob;
    if (blob.type !== "image/png") {
      const bmp = await createImageBitmap(blob);
      const canvas = document.createElement("canvas");
      canvas.width = bmp.width;
      canvas.height = bmp.height;
      canvas.getContext("2d")!.drawImage(bmp, 0, 0);
      bmp.close();
      png = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode"))), "image/png")
      );
    }
    await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
    return true;
  } catch {
    return false;
  }
}

export async function buildZip(entries: { name: string; data: Uint8Array | Blob }[], level = 0): Promise<Blob> {
  const used = new Set<string>();
  const archive: Record<string, [Uint8Array, { level: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 }]> = {};
  for (const entry of entries) {
    const key = uniqueName(sanitizeArchivePath(entry.name) || "file", used);
    const bytes = entry.data instanceof Uint8Array ? entry.data : new Uint8Array(await entry.data.arrayBuffer());
    archive[key] = [bytes, { level: level as 0 }];
  }
  return new Promise((resolve, reject) => {
    zip(archive, (err, data) => {
      if (err) reject(err);
      else resolve(new Blob([new Uint8Array(data)], { type: "application/zip" }));
    });
  });
}

export function formatPercent(v: number): string {
  return `${Math.round(v * 100)}%`;
}

function fracDigits(n: number): number {
  const s = String(n);
  const dot = s.indexOf(".");
  return dot < 0 ? 0 : Math.min(6, s.length - dot - 1);
}

export function simplifyRatio(w: number, h: number): [number, number] {
  if (!(w > 0 && h > 0)) return [0, 0];
  const scale = 10 ** Math.max(fracDigits(w), fracDigits(h));
  let a = Math.abs(Math.round(w * scale));
  let b = Math.abs(Math.round(h * scale));
  while (b > 1e-9) [a, b] = [b, a % b];
  const gcd = a || 1;
  return [Math.round(w * scale) / gcd, Math.round(h * scale) / gcd];
}

const NAMED_RATIOS: [string, number][] = [
  ["1:1", 1],
  ["5:4", 1.25],
  ["4:3", 4 / 3],
  ["3:2", 1.5],
  ["16:10", 1.6],
  ["16:9", 16 / 9],
  ["2:1", 2],
  ["21:9", 64 / 27],
  ["32:9", 32 / 9],
  ["4:5", 0.8],
  ["3:4", 0.75],
  ["2:3", 2 / 3],
  ["9:16", 9 / 16],
];

export function nearestNamedRatio(w: number, h: number): string | null {
  if (!(w > 0 && h > 0)) return null;
  const r = w / h;
  let best: [string, number] | null = null;
  for (const cand of NAMED_RATIOS) {
    if (!best || Math.abs(cand[1] - r) < Math.abs(best[1] - r)) best = cand;
  }
  return best && Math.abs(best[1] - r) / r < 0.01 ? best[0] : null;
}

export function ppi(w: number, h: number, diagInches: number): number {
  return Math.sqrt(w * w + h * h) / diagInches;
}

export function printSize(px: number, dpi: number) {
  const inches = px / dpi;
  return { inches, cm: 2.54 * inches };
}

export function filesFromClipboardEvent(e: ClipboardEvent): File[] {
  const items = e.clipboardData?.items;
  if (!items) return [];
  const files: File[] = [];
  for (const item of items) {
    if (item.kind === "file") {
      const f = item.getAsFile();
      if (f) {
        const name = f.name && f.name !== "image.png" ? f.name : `pasted-${Date.now()}.${f.type.split("/")[1] || "bin"}`;
        files.push(new File([f], name, { type: f.type, lastModified: Date.now() }));
      }
    }
  }
  return files;
}
