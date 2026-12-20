/* Barcode encoders (Code 128, Code 39, EAN-13/8, UPC-A) and SVG renderer. */

export class BarcodeError extends Error {}

const CODE128_PATTERNS = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213", "221312", "231212", "112232", "122132", "122231",
  "113222", "123122", "123221", "223211", "221132", "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211",
  "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313", "231113", "231311", "112133", "112331", "132131",
  "113123", "113321", "133121", "313121", "211331", "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111",
  "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214", "112412", "122114", "122411", "142112", "142211",
  "241211", "221114", "413111", "241112", "134111", "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141",
  "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141", "114131", "311141", "411131", "211412", "211214",
  "211232", "2331112",
];

const EAN_L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const EAN_G = EAN_L.map((code) =>
  [...code]
    .reverse()
    .map((digit) => (digit === "1" ? "0" : "1"))
    .join(""),
);
const EAN_R = EAN_L.map((code) => [...code].map((digit) => (digit === "1" ? "0" : "1")).join(""));
const EAN_PARITY = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];

const checkDigit = (digits: string) =>
  (10 - [...digits].reverse().reduce((sum, digit, index) => sum + Number(digit) * (index % 2 === 0 ? 3 : 1), 0) % 10) % 10;

function normalize(digits: string, length: number, label: string) {
  const clean = digits.replace(/\s/g, "");
  if (!/^\d+$/.test(clean)) throw new BarcodeError(`${label} uses digits only.`);
  if (clean.length === length - 1) return clean + checkDigit(clean);
  if (clean.length !== length) throw new BarcodeError(`${label} needs ${length - 1} digits (the ${length}th, a check digit, is added automatically).`);
  if (checkDigit(clean.slice(0, -1)) !== Number(clean[length - 1])) throw new BarcodeError(`The check digit is wrong, it should be ${checkDigit(clean.slice(0, -1))}.`);
  return clean;
}

function encodeEan13(input: string) {
  const digits = normalize(input, 13, "EAN-13");
  const parity = EAN_PARITY[Number(digits[0])];
  let modules = "101";
  for (let index = 1; index <= 6; index++) modules += (parity[index - 1] === "L" ? EAN_L : EAN_G)[Number(digits[index])];
  modules += "01010";
  for (let index = 7; index <= 12; index++) modules += EAN_R[Number(digits[index])];
  return { modules: modules + "101", digits };
}

const CODE39_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-. $/+%*";
const CODE39_PATTERNS = [
  "nnnwwnwnn", "wnnwnnnnw", "nnwwnnnnw", "wnwwnnnnn", "nnnwwnnnw", "wnnwwnnnn", "nnwwwnnnn", "nnnwnnwnw", "wnnwnnwnn", "nnwwnnwnn", "wnnnnwnnw",
  "nnwnnwnnw", "wnwnnwnnn", "nnnnwwnnw", "wnnnwwnnn", "nnwnwwnnn", "nnnnnwwnw", "wnnnnwwnn", "nnwnnwwnn", "nnnnwwwnn", "wnnnnnnww", "nnwnnnnww",
  "wnwnnnnwn", "nnnnwnnww", "wnnnwnnwn", "nnwnwnnwn", "nnnnnnwww", "wnnnnnwwn", "nnwnnnwwn", "nnnnwnwwn", "wwnnnnnnw", "nwwnnnnnw", "wwwnnnnnn",
  "nwnnwnnnw", "wwnnwnnnn", "nwwnwnnnn", "nwnnnnwnw", "wwnnnnwnn", "nwwnnnwnn", "nwnwnwnnn", "nwnwnnnwn", "nwnnnwnwn", "nnnwnwnwn", "nwnnwnwnn",
];

const safeColor = (color: string, fallback: string) => (/^#[0-9a-f]{3,8}$/i.test(color) ? color : fallback);

export type Barcode = { modules: string; text: string; guards?: number[] };

export function encodeBarcode(format: string, value: string): Barcode {
  switch (format) {
    case "code128": {
      if (!value) throw new BarcodeError("Enter some text to encode.");
      const codes: number[] = [];
      if (/^\d+$/.test(value) && value.length % 2 === 0) {
        codes.push(105);
        for (let index = 0; index < value.length; index += 2) codes.push(Number(value.slice(index, index + 2)));
      } else {
        if (![...value].every((char) => char.charCodeAt(0) >= 32 && char.charCodeAt(0) <= 126)) throw new BarcodeError("Code 128 (set B) supports printable ASCII characters only.");
        codes.push(104);
        for (const char of value) codes.push(char.charCodeAt(0) - 32);
      }
      const checksum = codes.reduce((sum, code, index) => sum + code * (index === 0 ? 1 : index), 0) % 103;
      codes.push(checksum, 106);
      return {
        modules: codes
          .map((code) =>
            [...CODE128_PATTERNS[code]]
              .map((width, index) => (index % 2 === 0 ? "1" : "0").repeat(Number(width)))
              .join(""),
          )
          .join(""),
        text: value,
      };
    }
    case "code39": {
      const upper = value.toUpperCase();
      if (!upper || ![...upper].every((char) => CODE39_CHARS.indexOf(char) >= 0 && char !== "*")) throw new BarcodeError("Code 39 supports A–Z, 0–9, space and - . $ / + %.");
      return {
        modules: [...`*${upper}*`]
          .map((char) =>
            [...CODE39_PATTERNS[CODE39_CHARS.indexOf(char)]]
              .map((width, index) => (index % 2 === 0 ? "1" : "0").repeat(width === "w" ? 3 : 1))
              .join(""),
          )
          .join("0"),
        text: upper,
      };
    }
    case "ean13": {
      const result = encodeEan13(value);
      return { modules: result.modules, text: result.digits, guards: [0, 1, 2, 45, 46, 47, 48, 49, 92, 93, 94] };
    }
    case "ean8": {
      const digits = normalize(value, 8, "EAN-8");
      let modules = "101";
      for (let index = 0; index < 4; index++) modules += EAN_L[Number(digits[index])];
      modules += "01010";
      for (let index = 4; index < 8; index++) modules += EAN_R[Number(digits[index])];
      return { modules: modules + "101", text: digits, guards: [0, 1, 2, 31, 32, 33, 34, 35, 64, 65, 66] };
    }
    case "upca": {
      const digits = normalize(value, 12, "UPC-A");
      const result = encodeEan13("0" + digits);
      return { modules: result.modules, text: digits, guards: [0, 1, 2, 45, 46, 47, 48, 49, 92, 93, 94] };
    }
  }
  throw new BarcodeError("Unknown barcode format.");
}

export function barcodeSvg(
  barcode: Barcode,
  options: { module?: number; height?: number; showText?: boolean; fg?: string; bg?: string; quiet?: number } = {},
) {
  const opts = { ...options, fg: safeColor(options.fg ?? "", "#000000"), bg: safeColor(options.bg ?? "", "#ffffff") };
  const moduleWidth = opts.module ?? 2;
  const quiet = (opts.quiet ?? 10) * moduleWidth;
  const width = barcode.modules.length * moduleWidth + 2 * quiet;
  const textHeight = opts.showText ? Math.max(12, 9 * moduleWidth) : 0;
  const height = (opts.height ?? 100) + textHeight + 8;
  const guards = new Set(barcode.guards ?? []);
  let bars = "";
  for (let index = 0; index < barcode.modules.length; ) {
    if (barcode.modules[index] !== "1") {
      index++;
      continue;
    }
    let end = index;
    while (barcode.modules[end] === "1") end++;
    const guard = guards.has(index) && opts.showText;
    bars += `<rect x="${quiet + index * moduleWidth}" y="4" width="${(end - index) * moduleWidth}" height="${(opts.height ?? 100) + (guard ? 0.5 * textHeight : 0)}"/>`;
    index = end;
  }
  const label = opts.showText
    ? `<text x="${width / 2}" y="${(opts.height ?? 100) + 4 + 0.85 * textHeight}" font-family="ui-monospace,Menlo,monospace" font-size="${0.8 * textHeight}" text-anchor="middle" fill="${opts.fg}">${barcode.text.replace(/[<&]/g, (char) => (char === "<" ? "&lt;" : "&amp;"))}</text>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="${opts.bg}"/><g fill="${opts.fg}">${bars}</g>${label}</svg>`;
}
