const safeColor = (value: string, fallback: string) =>
  /^#[0-9a-f]{3,8}$/i.test(value) ? value : fallback;

export const cssName = (filename: string) =>
  filename
    .replace(/\.[^.]+$/, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "sprite";

export function packSprites(
  items: { w: number; h: number }[],
  opts: { padding: number; mode: "grid" | "packed"; cols: number }
): { positions: { x: number; y: number }[]; width: number; height: number } {
  const pad = opts.padding;
  if (!items.length) return { positions: [], width: 0, height: 0 };

  if (opts.mode === "grid") {
    const cellW = Math.max(...items.map((s) => s.w));
    const cellH = Math.max(...items.map((s) => s.h));
    const cols = Math.max(1, Math.min(items.length, opts.cols || Math.ceil(Math.sqrt(items.length))));
    const rows = Math.ceil(items.length / cols);
    return {
      positions: items.map((_, idx) => ({
        x: pad + (idx % cols) * (cellW + pad),
        y: pad + Math.floor(idx / cols) * (cellH + pad),
      })),
      width: pad + cols * (cellW + pad),
      height: pad + rows * (cellH + pad),
    };
  }

  const area = items.reduce((sum, s) => sum + (s.w + pad) * (s.h + pad), 0);
  const maxRowWidth = Math.max(Math.max(...items.map((s) => s.w)) + 2 * pad, Math.ceil(1.15 * Math.sqrt(area)));
  const order = items.map((_, idx) => idx).sort((a, b) => items[b].h - items[a].h || items[b].w - items[a].w);
  const positions: { x: number; y: number }[] = Array(items.length);

  let x = pad;
  let y = pad;
  let rowHeight = 0;
  let maxWidth = 0;

  for (const idx of order) {
    const s = items[idx];
    if (x > pad && x + s.w + pad > maxRowWidth) {
      x = pad;
      y += rowHeight + pad;
      rowHeight = 0;
    }
    positions[idx] = { x, y };
    x += s.w + pad;
    rowHeight = Math.max(rowHeight, s.h);
    maxWidth = Math.max(maxWidth, x);
  }

  return { positions, width: maxWidth, height: y + rowHeight + pad };
}

export function spriteCss(
  imageUrl: string,
  prefix: string,
  sprites: { name: string; x: number; y: number; w: number; h: number }[]
): string {
  return (
    [
      `.${prefix} {\n  background-image: url("${imageUrl}");\n  background-repeat: no-repeat;\n  display: inline-block;\n}`,
      ...sprites.map(
        (s) =>
          `.${prefix}-${s.name} {\n  width: ${s.w}px;\n  height: ${s.h}px;\n  background-position: ${s.x ? `-${s.x}px` : "0"} ${s.y ? `-${s.y}px` : "0"};\n}`
      ),
    ].join("\n\n") + "\n"
  );
}

export function placeholderSvg(opts: {
  width: number;
  height: number;
  bg: string;
  fg: string;
  text: string;
  fontSize: number;
  pattern: "none" | "cross" | "grid";
}): string {
  const { width: w, height: h } = opts;
  const bg = safeColor(opts.bg, "#cccccc");
  const fg = safeColor(opts.fg, "#333333");

  const patternMarkup =
    opts.pattern === "cross"
      ? `<path d="M0 0L${w} ${h}M${w} 0L0 ${h}" stroke="${fg}" stroke-opacity="0.25" stroke-width="${Math.max(1, Math.round(Math.min(w, h) / 200))}"/>`
      : opts.pattern === "grid"
        ? `<defs><pattern id="g" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="${fg}" stroke-opacity="0.15"/></pattern></defs><rect width="100%" height="100%" fill="url(#g)"/>`
        : "";

  const lines = opts.text.split("\n");
  const lineStep = 1.2 * opts.fontSize;
  const startY = h / 2 - ((lines.length - 1) * lineStep) / 2;
  const tspans = lines
    .map(
      (line, idx) =>
        `<tspan x="50%" y="${(startY + idx * lineStep).toFixed(1)}">${line.replace(
          /[&<>"']/g,
          (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!
        )}</tspan>`
    )
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="${bg}"/>${patternMarkup}<text fill="${fg}" font-family="system-ui, -apple-system, 'Segoe UI', sans-serif" font-weight="700" font-size="${opts.fontSize}" text-anchor="middle" dominant-baseline="central">${tspans}</text></svg>`;
}
