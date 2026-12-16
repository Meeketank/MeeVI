/** Colour wheels (lift, gamma, gain per channel) plus a three-point tone curve, applied as per-channel tables. */
export interface Grade { lift: [number, number, number]; gamma: [number, number, number]; gain: [number, number, number]; shadows: number; mids: number; highs: number }
export const NO_GRADE: Grade = { lift: [0, 0, 0], gamma: [0, 0, 0], gain: [0, 0, 0], shadows: 0, mids: 0, highs: 0 };
export const isGrade = (g?: Partial<Grade>) => !!g && (['lift', 'gamma', 'gain'] as const).some((k) => g[k]?.some((v) => v)) || !!(g?.shadows || g?.mids || g?.highs);

const smooth = (x: number) => x * x * (3 - 2 * x);
/** Tables of 256 entries for red, green and blue. Values -1..1 per control. */
export function gradeTables(g: Partial<Grade>): Uint8ClampedArray[] {
  const full = { ...NO_GRADE, ...g };
  return [0, 1, 2].map((ch) => {
    const t = new Uint8ClampedArray(256), lift = (full.lift[ch] ?? 0) * 0.25, gain = 1 + (full.gain[ch] ?? 0) * 0.8, gm = Math.pow(2, -(full.gamma[ch] ?? 0) * 1.2);
    for (let i = 0; i < 256; i++) {
      let v = i / 255; v = Math.min(1, Math.max(0, v * gain + lift * (1 - v))); v = Math.pow(v, gm);
      v += full.shadows * 0.15 * (1 - smooth(Math.min(1, v * 2))) + full.mids * 0.15 * Math.sin(Math.PI * v) + full.highs * 0.15 * smooth(Math.max(0, v * 2 - 1));
      t[i] = Math.round(Math.min(1, Math.max(0, v)) * 255);
    }
    return t;
  });
}
export function applyGrade(img: ImageData, g: Partial<Grade>) {
  const [r, gg, b] = gradeTables(g), d = img.data;
  for (let i = 0; i < d.length; i += 4) { d[i] = r[d[i]]; d[i + 1] = gg[d[i + 1]]; d[i + 2] = b[d[i + 2]]; }
}
/** 256-bin luma, red, green and blue histograms of an image. */
export function histogram(img: ImageData): { y: number[]; r: number[]; g: number[]; b: number[] } {
  const y = new Array(256).fill(0), r = [...y], g = [...y], b = [...y], d = img.data;
  for (let i = 0; i < d.length; i += 16) { r[d[i]]++; g[d[i + 1]]++; b[d[i + 2]]++; y[Math.round(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2])]++; }
  return { y, r, g, b };
}
