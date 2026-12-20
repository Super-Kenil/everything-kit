export interface GradientStop {
  id: string;
  color: string;
  position: number;
}

export interface GradientSpec {
  type: "linear" | "radial" | "conic";
  angle: number;
  cx: number;
  cy: number;
  shape: "circle" | "ellipse";
  stops: GradientStop[];
}

export interface GradientPreset {
  name: string;
  stops: [string, number][];
  angle: number;
}

export const GRADIENT_PRESETS: GradientPreset[] = [
  { name: "Dusk", stops: [["#1e1b4b", 0], ["#7c3aed", 55], ["#f472b6", 100]], angle: 135 },
  { name: "Ocean", stops: [["#0f172a", 0], ["#0e7490", 60], ["#67e8f9", 100]], angle: 160 },
  { name: "Ember", stops: [["#451a03", 0], ["#ea580c", 50], ["#fde047", 100]], angle: 120 },
  { name: "Mint", stops: [["#064e3b", 0], ["#10b981", 50], ["#d1fae5", 100]], angle: 90 },
  { name: "Slate", stops: [["#0b0c0e", 0], ["#2a2d35", 100]], angle: 180 },
  { name: "Aurora", stops: [["#22d3ee", 0], ["#818cf8", 50], ["#e879f9", 100]], angle: 45 },
];

export function sortedStops(spec: GradientSpec): GradientStop[] {
  return [...spec.stops].sort((a, b) => a.position - b.position);
}

export function gradientCss(spec: GradientSpec): string {
  const stops = sortedStops(spec)
    .map((s) => `${s.color} ${Math.round(s.position)}%`)
    .join(", ");

  if (spec.type === "linear") {
    return `linear-gradient(${Math.round(spec.angle)}deg, ${stops})`;
  }
  if (spec.type === "radial") {
    return `radial-gradient(${spec.shape} at ${Math.round(spec.cx)}% ${Math.round(spec.cy)}%, ${stops})`;
  }
  return `conic-gradient(from ${Math.round(spec.angle)}deg at ${Math.round(spec.cx)}% ${Math.round(spec.cy)}%, ${stops})`;
}
