export const ASCII_RAMPS = {
  standard: " .:-=+*#%@",
  detailed: " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$",
  blocks: " ░▒▓█",
  binary: " 01",
  dots: " ⠁⠃⠇⠏⠟⠿⡿⣿",
} as const;

export type AsciiRamp = keyof typeof ASCII_RAMPS;

export function pixelsOf(bmp: ImageBitmap, maxSide = Infinity): ImageData {
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * scale));
  const h = Math.max(1, Math.round(bmp.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h);
}

export function toAscii(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  cols: number,
  opts: { ramp: AsciiRamp; invert: boolean; color: boolean; aspect?: number },
) {
  const ramp = [...ASCII_RAMPS[opts.ramp]];
  const c = Math.max(1, Math.min(cols, w));
  const cw = w / c;
  const chh = cw / (opts.aspect ?? 0.5);
  const rows = Math.max(1, Math.round(h / chh));
  const lines: string[] = [];
  const colors: string[][] = [];
  for (let r = 0; r < rows; r++) {
    let line = "";
    const rc: string[] = [];
    const y0 = Math.floor(r * chh);
    const y1 = Math.min(h, Math.max(y0 + 1, Math.floor((r + 1) * chh)));
    for (let k = 0; k < c; k++) {
      const x0 = Math.floor(k * cw);
      const x1 = Math.min(w, Math.max(x0 + 1, Math.floor((k + 1) * cw)));
      let R = 0;
      let G = 0;
      let B = 0;
      let n = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = (y * w + x) * 4;
          const a = data[i + 3] / 255;
          R += data[i] * a + 255 * (1 - a);
          G += data[i + 1] * a + 255 * (1 - a);
          B += data[i + 2] * a + 255 * (1 - a);
          n++;
        }
      }
      const lum = (0.2126 * R + 0.7152 * G + 0.0722 * B) / n / 255;
      const v = opts.invert ? lum : 1 - lum;
      line += ramp[Math.min(ramp.length - 1, Math.floor(v * ramp.length))];
      if (opts.color) rc.push(`#${[R, G, B].map((x) => Math.round(x / n).toString(16).padStart(2, "0")).join("")}`);
    }
    lines.push(line);
    if (opts.color) colors.push(rc);
  }
  return opts.color ? { lines, colors } : { lines };
}
