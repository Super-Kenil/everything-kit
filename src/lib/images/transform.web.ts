import type { AnyCtx2D } from "./core";

export interface TransformSpec {
  rotate: number;
  flipH: boolean;
  flipV: boolean;
  aspect: number | null;
  anchor: "center" | "top" | "bottom" | "left" | "right";
  padding: number;
  border: number;
  borderColor: string;
  radius: number;
  shadow: number;
  shadowColor: string;
  background: string;
  circle: boolean;
}

export const IDENTITY: TransformSpec = {
  rotate: 0,
  flipH: false,
  flipV: false,
  aspect: null,
  anchor: "center",
  padding: 0,
  border: 0,
  borderColor: "#111111",
  radius: 0,
  shadow: 0,
  shadowColor: "#000000",
  background: "transparent",
  circle: false,
};

function traceRoundedRect(ctx: AnyCtx2D, x: number, y: number, w: number, h: number, radius: number) {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export interface TransformLayout {
  crop: { sx: number; sy: number; sw: number; sh: number };
  cw: number;
  ch: number;
  outW: number;
  outH: number;
  x: number;
  y: number;
  borderPx: number;
  radiusPx: number;
  shadowPx: number;
}

export function layout(w: number, h: number, spec: TransformSpec): TransformLayout {
  const swap = spec.rotate === 90 || spec.rotate === 270;
  const rw = swap ? h : w;
  const rh = swap ? w : h;
  let cw = rw;
  let ch = rh;
  const aspect = spec.circle ? 1 : spec.aspect;
  if (aspect && aspect > 0) {
    if (rw / rh > aspect) cw = Math.round(rh * aspect);
    else ch = Math.round(rw / aspect);
  }

  const alignPos = (total: number, span: number, start: boolean, end: boolean) =>
    start ? 0 : end ? total - span : Math.round((total - span) / 2);

  const dx = alignPos(rw, cw, spec.anchor === "left", spec.anchor === "right");
  const dy = alignPos(rh, ch, spec.anchor === "top", spec.anchor === "bottom");

  let crop = { sx: dx, sy: dy, sw: cw, sh: ch };
  if (spec.rotate === 90) crop = { sx: dy, sy: h - dx - cw, sw: ch, sh: cw };
  else if (spec.rotate === 180) crop = { sx: w - dx - cw, sy: h - dy - ch, sw: cw, sh: ch };
  else if (spec.rotate === 270) crop = { sx: w - dy - ch, sy: dx, sw: ch, sh: cw };

  if (spec.flipH && !swap) crop.sx = w - crop.sx - crop.sw;
  if (spec.flipV && !swap) crop.sy = h - crop.sy - crop.sh;
  if (spec.flipH && swap) crop.sy = h - crop.sy - crop.sh;
  if (spec.flipV && swap) crop.sx = w - crop.sx - crop.sw;

  const minSide = Math.min(cw, ch);
  const borderPx = Math.round((minSide * spec.border) / 100);
  const padPx = Math.round((minSide * spec.padding) / 100);
  const shadowPx = Math.round((minSide * spec.shadow) / 100);
  const outerMargin = padPx + 2 * shadowPx;
  const radiusPx = spec.circle ? Math.round(minSide / 2) + borderPx : Math.round((minSide * spec.radius) / 100);

  return {
    crop,
    cw,
    ch,
    outW: cw + 2 * (borderPx + outerMargin),
    outH: ch + 2 * (borderPx + outerMargin),
    x: borderPx + outerMargin,
    y: borderPx + outerMargin,
    borderPx,
    radiusPx,
    shadowPx,
  };
}

export function drawTransformed(ctx: AnyCtx2D, img: CanvasImageSource, spec: TransformSpec, lay: TransformLayout) {
  ctx.clearRect(0, 0, lay.outW, lay.outH);
  if (spec.background !== "transparent") {
    ctx.fillStyle = spec.background;
    ctx.fillRect(0, 0, lay.outW, lay.outH);
  }

  if (lay.shadowPx || lay.borderPx) {
    ctx.save();
    if (lay.shadowPx) {
      ctx.shadowColor = spec.shadowColor;
      ctx.shadowBlur = 1.5 * lay.shadowPx;
      ctx.shadowOffsetY = 0.5 * lay.shadowPx;
    }
    ctx.fillStyle = lay.borderPx ? spec.borderColor : "#000";
    traceRoundedRect(
      ctx,
      lay.x - lay.borderPx,
      lay.y - lay.borderPx,
      lay.cw + 2 * lay.borderPx,
      lay.ch + 2 * lay.borderPx,
      lay.radiusPx + lay.borderPx
    );
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  traceRoundedRect(ctx, lay.x, lay.y, lay.cw, lay.ch, lay.radiusPx);
  ctx.clip();
  ctx.translate(lay.x + lay.cw / 2, lay.y + lay.ch / 2);
  ctx.rotate((spec.rotate * Math.PI) / 180);
  ctx.scale(spec.flipH ? -1 : 1, spec.flipV ? -1 : 1);
  const swap = spec.rotate === 90 || spec.rotate === 270;
  const dw = swap ? lay.ch : lay.cw;
  const dh = swap ? lay.cw : lay.ch;
  ctx.drawImage(img, lay.crop.sx, lay.crop.sy, lay.crop.sw, lay.crop.sh, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();
}
