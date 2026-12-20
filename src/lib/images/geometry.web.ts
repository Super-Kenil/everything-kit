import type { AnyCtx2D } from "./core";

export interface Geometry {
  rotate: number;
  straighten: number;
  flipH: boolean;
  flipV: boolean;
  perspectiveX: number;
  perspectiveY: number;
  crop: { x: number; y: number; w: number; h: number } | null;
}

export const DEFAULT_GEOMETRY: Geometry = {
  rotate: 0,
  straighten: 0,
  flipH: false,
  flipV: false,
  perspectiveX: 0,
  perspectiveY: 0,
  crop: null,
};

export function transformedSize(w: number, h: number, g: Pick<Geometry, "rotate">) {
  return g.rotate === 90 || g.rotate === 270 ? { w: h, h: w } : { w, h };
}

function solveHomography(src: Array<[number, number]>, dst: Array<[number, number]>) {
  const mat: number[][] = [];
  const rhs: number[] = [];
  for (let i = 0; i < 4; i++) {
    const [sx, sy] = src[i];
    const [dx, dy] = dst[i];
    mat.push([sx, sy, 1, 0, 0, 0, -dx * sx, -dx * sy]);
    rhs.push(dx);
    mat.push([0, 0, 0, sx, sy, 1, -dy * sx, -dy * sy]);
    rhs.push(dy);
  }
  for (let col = 0; col < 8; col++) {
    let pivot = col;
    for (let r = col + 1; r < 8; r++) {
      if (Math.abs(mat[r][col]) > Math.abs(mat[pivot][col])) pivot = r;
    }
    [mat[col], mat[pivot]] = [mat[pivot], mat[col]];
    [rhs[col], rhs[pivot]] = [rhs[pivot], rhs[col]];
    for (let r = col + 1; r < 8; r++) {
      const f = mat[r][col] / mat[col][col];
      for (let c = col; c < 8; c++) mat[r][c] -= f * mat[col][c];
      rhs[r] -= f * rhs[col];
    }
  }
  const sol = Array(8).fill(0);
  for (let r = 7; r >= 0; r--) {
    let val = rhs[r];
    for (let c = r + 1; c < 8; c++) val -= mat[r][c] * sol[c];
    sol[r] = val / mat[r][r];
  }
  return [...sol, 1];
}

export function cropRect(w: number, h: number, g: Pick<Geometry, "rotate" | "crop">) {
  const size = transformedSize(w, h, g);
  return g.crop
    ? {
        x: Math.round(g.crop.x * size.w),
        y: Math.round(g.crop.y * size.h),
        w: Math.max(1, Math.round(g.crop.w * size.w)),
        h: Math.max(1, Math.round(g.crop.h * size.h)),
      }
    : { x: 0, y: 0, w: size.w, h: size.h };
}

export function drawTransformed(
  ctx: AnyCtx2D,
  img: CanvasImageSource,
  w: number,
  h: number,
  g: Geometry,
  scale = 1
) {
  const size = transformedSize(w, h, g);
  const dw = size.w * scale;
  const dh = size.h * scale;
  ctx.save();
  ctx.translate(dw / 2, dh / 2);
  if (g.straighten) {
    ctx.rotate((g.straighten * Math.PI) / 180);
    const rad = (Math.abs(g.straighten) * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const zoom = Math.max((dw * cos + dh * sin) / dw, (dw * sin + dh * cos) / dh);
    ctx.scale(zoom, zoom);
  }
  ctx.rotate((g.rotate * Math.PI) / 180);
  ctx.scale(g.flipH ? -1 : 1, g.flipV ? -1 : 1);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, (-w * scale) / 2, (-h * scale) / 2, w * scale, h * scale);
  ctx.restore();
}

export const hasPerspective = (g: Pick<Geometry, "perspectiveX" | "perspectiveY">) => g.perspectiveX !== 0 || g.perspectiveY !== 0;

export function tiltQuad(w: number, h: number, rxDeg: number, ryDeg: number, depth = 2.2) {
  const rx = (rxDeg * Math.PI) / 180;
  const ry = (ryDeg * Math.PI) / 180;
  const d = depth * Math.max(w, h);
  const pts: Array<[number, number]> = (
    [
      [-w / 2, -h / 2],
      [w / 2, -h / 2],
      [w / 2, h / 2],
      [-w / 2, h / 2],
    ] as Array<[number, number]>
  ).map(([x, y]) => {
    const py = y * Math.cos(rx);
    const pz = y * Math.sin(rx);
    const px = x * Math.cos(ry) + pz * Math.sin(ry);
    const k = d / (d + (-x * Math.sin(ry) + pz * Math.cos(ry)));
    return [px * k, py * k];
  });
  const minX = Math.min(...pts.map((p) => p[0]));
  const minY = Math.min(...pts.map((p) => p[1]));
  const maxX = Math.max(...pts.map((p) => p[0]));
  const maxY = Math.max(...pts.map((p) => p[1]));
  return { quad: pts.map(([x, y]) => [x - minX, y - minY] as [number, number]), w: Math.ceil(maxX - minX), h: Math.ceil(maxY - minY) };
}

export function warpPerspective(rgba: Uint8ClampedArray, w: number, h: number, px: number, py: number): Uint8ClampedArray<ArrayBuffer> {
  const dx = (Math.abs(py) / 100) * 0.35 * w;
  const dy = (Math.abs(px) / 100) * 0.35 * h;
  const tl: [number, number] = [0, 0];
  const tr: [number, number] = [w, 0];
  const br: [number, number] = [w, h];
  const bl: [number, number] = [0, h];
  if (py > 0) {
    tl[0] -= dx;
    tr[0] += dx;
  } else if (py < 0) {
    bl[0] -= dx;
    br[0] += dx;
  }
  if (px > 0) {
    tr[1] -= dy;
    br[1] += dy;
  } else if (px < 0) {
    tl[1] -= dy;
    bl[1] += dy;
  }
  return warpToQuad(rgba, w, h, [tl, tr, br, bl], w, h);
}

export function warpToQuad(
  src: Uint8ClampedArray,
  sw: number,
  sh: number,
  quad: Array<[number, number]>,
  dw: number,
  dh: number
): Uint8ClampedArray<ArrayBuffer> {
  const H = solveHomography(quad, [
    [0, 0],
    [sw, 0],
    [sw, sh],
    [0, sh],
  ]);
  const out = new Uint8ClampedArray(new ArrayBuffer(dw * dh * 4));
  for (let y = 0; y < dh; y++) {
    for (let x = 0; x < dw; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const denom = H[6] * px + H[7] * py + H[8];
      const u = (H[0] * px + H[1] * py + H[2]) / denom - 0.5;
      const v = (H[3] * px + H[4] * py + H[5]) / denom - 0.5;
      if (u < -0.5 || v < -0.5 || u > sw - 0.5 || v > sh - 0.5) continue;
      const x0 = Math.max(0, Math.min(sw - 1, Math.floor(u)));
      const y0 = Math.max(0, Math.min(sh - 1, Math.floor(v)));
      const x1 = Math.min(sw - 1, x0 + 1);
      const y1 = Math.min(sh - 1, y0 + 1);
      const fx = Math.min(1, Math.max(0, u - x0));
      const fy = Math.min(1, Math.max(0, v - y0));
      const dst = (y * dw + x) * 4;
      const i00 = (y0 * sw + x0) * 4;
      const i10 = (y0 * sw + x1) * 4;
      const i01 = (y1 * sw + x0) * 4;
      const i11 = (y1 * sw + x1) * 4;
      for (let c = 0; c < 4; c++) {
        const top = src[i00 + c] + (src[i10 + c] - src[i00 + c]) * fx;
        const bot = src[i01 + c] + (src[i11 + c] - src[i01 + c]) * fx;
        out[dst + c] = top + (bot - top) * fy;
      }
    }
  }
  return out;
}
