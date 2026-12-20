export {
  cn,
  downloadBlob,
  downloadText,
  presetFlag,
  presetNumber,
  presetString,
  sanitizeFilename,
  type ToolPreset,
} from "@/lib/design/helpers";

export { baseName } from "@/lib/files";

const BYTE_UNITS = ["B", "KB", "MB", "GB", "TB"];

export function formatBytes(bytes: number, decimals = 1): string {
  if (!Number.isFinite(bytes)) return "-";
  if (bytes < 1024) return `${bytes} B`;
  let unit = 0;
  let val = bytes;
  while (val >= 1024 && unit < BYTE_UNITS.length - 1) {
    val /= 1024;
    unit++;
  }
  return `${val.toFixed(val >= 100 ? 0 : decimals)} ${BYTE_UNITS[unit]}`;
}

export function formatNumber(n: number, maxDp = 2): string {
  return Number.isFinite(n) ? n.toLocaleString(undefined, { maximumFractionDigits: maxDp }) : "-";
}
