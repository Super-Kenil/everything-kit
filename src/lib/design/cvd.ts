export type CvdType = "protanopia" | "deuteranopia" | "tritanopia" | "achromatopsia";

const MATRICES: Record<Exclude<CvdType, "achromatopsia">, number[]> = {
  protanopia: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  deuteranopia: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
  tritanopia: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
};

const toSrgb = (v: number) =>
  255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.max(0, v) ** (1 / 2.4) - 0.055);

const LINEAR_LUT = Array.from({ length: 256 }, (_, i) => {
  const n = i / 255;
  return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
});

export function simulateCvdPixel(type: CvdType, r: number, g: number, b: number): [number, number, number] {
  const lr = LINEAR_LUT[Math.max(0, Math.min(255, Math.round(r)))];
  const lg = LINEAR_LUT[Math.max(0, Math.min(255, Math.round(g)))];
  const lb = LINEAR_LUT[Math.max(0, Math.min(255, Math.round(b)))];

  if (type === "achromatopsia") {
    const y = toSrgb(0.2126 * lr + 0.7152 * lg + 0.0722 * lb);
    return [y, y, y];
  }

  const m = MATRICES[type];
  return [
    toSrgb(m[0] * lr + m[1] * lg + m[2] * lb),
    toSrgb(m[3] * lr + m[4] * lg + m[5] * lb),
    toSrgb(m[6] * lr + m[7] * lg + m[8] * lb),
  ];
}

export function simulateCvd(type: CvdType, data: Uint8ClampedArray): Uint8ClampedArray {
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b] = simulateCvdPixel(type, data[i], data[i + 1], data[i + 2]);
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
  }
  return data;
}
