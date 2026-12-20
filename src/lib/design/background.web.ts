export type BackgroundKind =
  | "solid"
  | "linear"
  | "radial"
  | "mesh"
  | "noise"
  | "dots"
  | "grid"
  | "stripes"
  | "diagonal"
  | "checker"
  | "waves"
  | "zigzag"
  | "triangles"
  | "circles";

export interface BackgroundSpec {
  kind: BackgroundKind;
  colors: string[];
  scale: number;
  angle: number;
  seed: number;
  weight: number;
}

export const BACKGROUND_KINDS: { value: BackgroundKind; label: string }[] = [
  { value: "solid", label: "Solid" },
  { value: "linear", label: "Linear gradient" },
  { value: "radial", label: "Radial gradient" },
  { value: "mesh", label: "Mesh gradient" },
  { value: "noise", label: "Noise / grain" },
  { value: "dots", label: "Dots" },
  { value: "grid", label: "Grid" },
  { value: "stripes", label: "Stripes" },
  { value: "diagonal", label: "Diagonal lines" },
  { value: "checker", label: "Checkerboard" },
  { value: "waves", label: "Waves" },
  { value: "zigzag", label: "Zigzag" },
  { value: "triangles", label: "Triangles" },
  { value: "circles", label: "Circles" },
];

export function backgroundCss(spec: BackgroundSpec): string | null {
  const [c0, c1 = c0] = spec.colors;
  const scale = Math.max(4, spec.scale);
  const band = Math.max(1, Math.round(scale * spec.weight));

  switch (spec.kind) {
    case "solid":
      return `background: ${c0};`;
    case "linear":
      return `background: linear-gradient(${spec.angle}deg, ${spec.colors.join(", ")});`;
    case "radial":
      return `background: radial-gradient(circle, ${spec.colors.join(", ")});`;
    case "dots":
      return (
        `background-color: ${c0};\n` +
        `background-image: radial-gradient(${c1} ${Math.max(1, Math.round((scale * spec.weight) / 2))}px, transparent 0);\n` +
        `background-size: ${scale}px ${scale}px;\n` +
        `background-position: ${scale / 2}px ${scale / 2}px;`
      );
    case "grid":
      return (
        `background-color: ${c0};\n` +
        `background-image: linear-gradient(${c1} ${Math.max(1, Math.round(band / 2))}px, transparent 0), linear-gradient(90deg, ${c1} ${Math.max(1, Math.round(band / 2))}px, transparent 0);\n` +
        `background-size: ${scale}px ${scale}px;`
      );
    case "stripes":
    case "diagonal":
      return `background: repeating-linear-gradient(${spec.kind === "diagonal" ? 45 : spec.angle + 90}deg, ${c1} 0 ${band}px, ${c0} ${band}px ${scale}px);`;
    case "checker":
      return (
        `background-color: ${c0};\n` +
        `background-image: conic-gradient(${c1} 25%, transparent 0 50%, ${c1} 0 75%, transparent 0);\n` +
        `background-size: ${2 * scale}px ${2 * scale}px;`
      );
    default:
      return null;
  }
}

export function paintBackground(ctx: CanvasRenderingContext2D, w: number, h: number, spec: BackgroundSpec) {
  const [c0 = "#4D6FFF", c1 = "#FFD84D", c2 = "#FF6B5E", c3 = "#111111"] = spec.colors;
  let s = spec.seed >>> 0;
  const rnd = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 0x100000000;
  };

  ctx.save();
  ctx.fillStyle = c0;
  ctx.fillRect(0, 0, w, h);

  const scale = Math.max(4, spec.scale);
  const lineWidth = Math.max(1, scale * spec.weight * 0.5);

  switch (spec.kind) {
    case "linear": {
      const rad = (spec.angle * Math.PI) / 180;
      const half = (Math.abs(w * Math.sin(rad)) + Math.abs(h * Math.cos(rad))) / 2;
      const g = ctx.createLinearGradient(
        w / 2 - Math.sin(rad) * half,
        h / 2 + Math.cos(rad) * half,
        w / 2 + Math.sin(rad) * half,
        h / 2 - Math.cos(rad) * half
      );
      spec.colors.forEach((c, idx) => g.addColorStop(idx / Math.max(1, spec.colors.length - 1), c));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      break;
    }
    case "radial": {
      const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 2);
      spec.colors.forEach((c, idx) => g.addColorStop(idx / Math.max(1, spec.colors.length - 1), c));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      break;
    }
    case "mesh": {
      ctx.filter = `blur(${Math.round(Math.min(w, h) / 7)}px)`;
      for (let i = 0; i < 7; i++) {
        ctx.fillStyle = spec.colors[(i % Math.max(1, spec.colors.length - 1)) + 1] ?? c1;
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.ellipse(
          rnd() * w,
          rnd() * h,
          (0.25 + 0.35 * rnd()) * w,
          (0.25 + 0.35 * rnd()) * h,
          rnd() * Math.PI,
          0,
          2 * Math.PI
        );
        ctx.fill();
      }
      ctx.filter = "none";
      ctx.globalAlpha = 1;
      break;
    }
    case "noise": {
      const img = ctx.getImageData(0, 0, w, h);
      const amp = 40 + 120 * spec.weight;
      for (let i = 0; i < img.data.length; i += 4) {
        const d = (rnd() - 0.5) * amp;
        img.data[i] += d;
        img.data[i + 1] += d;
        img.data[i + 2] += d;
      }
      ctx.putImageData(img, 0, 0);
      break;
    }
    case "dots": {
      ctx.fillStyle = c1;
      const r = Math.max(1, (scale * spec.weight) / 2);
      for (let y = scale / 2; y < h + scale; y += scale) {
        for (let x = scale / 2; x < w + scale; x += scale) {
          ctx.beginPath();
          ctx.arc(x, y, r, 0, 2 * Math.PI);
          ctx.fill();
        }
      }
      break;
    }
    case "grid": {
      ctx.strokeStyle = c1;
      ctx.lineWidth = lineWidth;
      ctx.beginPath();
      for (let x = 0; x <= w; x += scale) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
      }
      for (let y = 0; y <= h; y += scale) {
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
      }
      ctx.stroke();
      break;
    }
    case "stripes":
    case "diagonal": {
      ctx.translate(w / 2, h / 2);
      ctx.rotate(((spec.kind === "diagonal" ? 45 : spec.angle) * Math.PI) / 180);
      ctx.fillStyle = c1;
      const span = Math.hypot(w, h);
      const band = Math.max(1, scale * spec.weight);
      for (let x = -span; x < span; x += scale) {
        ctx.fillRect(x, -span, band, 2 * span);
      }
      break;
    }
    case "checker": {
      ctx.fillStyle = c1;
      for (let y = 0, row = 0; y < h; y += scale, row++) {
        for (let x = row % 2 ? scale : 0; x < w; x += 2 * scale) {
          ctx.fillRect(x, y, scale, scale);
        }
      }
      break;
    }
    case "waves":
    case "zigzag": {
      ctx.strokeStyle = c1;
      ctx.lineWidth = lineWidth;
      for (let y = 0; y < h + scale; y += scale) {
        ctx.beginPath();
        const step = spec.kind === "zigzag" ? scale / 2 : 4;
        for (let x = 0; x <= w; x += step) {
          const py =
            spec.kind === "zigzag"
              ? y + ((Math.round(x / (scale / 2)) % 2) * scale) / 3
              : y + Math.sin((x / scale) * Math.PI) * scale * 0.25;
          if (x === 0) ctx.moveTo(x, py);
          else ctx.lineTo(x, py);
        }
        ctx.stroke();
      }
      break;
    }
    case "triangles": {
      const palette = [c0, c1, c2, c3];
      const count = Math.min(4, spec.colors.length);
      for (let y = 0, row = 0; y < h + scale; y += scale, row++) {
        for (let x = -scale, col = 0; x < w + scale; x += scale / 2, col++) {
          ctx.fillStyle = palette[Math.floor(rnd() * count)];
          ctx.beginPath();
          const up = (col + row) % 2 === 0;
          ctx.moveTo(x, up ? y + scale : y);
          ctx.lineTo(x + scale / 2, up ? y : y + scale);
          ctx.lineTo(x + scale, up ? y + scale : y);
          ctx.closePath();
          ctx.fill();
        }
      }
      break;
    }
    case "circles": {
      ctx.strokeStyle = c1;
      ctx.lineWidth = lineWidth;
      for (let y = 0; y < h + scale; y += scale) {
        for (let x = 0; x < w + scale; x += scale) {
          ctx.beginPath();
          ctx.arc(x, y, scale / 2, 0, 2 * Math.PI);
          ctx.stroke();
        }
      }
      break;
    }
  }

  ctx.restore();
}
