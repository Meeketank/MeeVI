/** 3D colour lookup tables from .cube files (the format colourists and CapCut/Premiere/DaVinci share). */
export interface Lut { name: string; size: number; data: number[] } // data: size^3 RGB triplets, red changes fastest

export function parseCube(text: string, fallbackName = 'LUT'): Lut {
  let size = 0, name = fallbackName; const data: number[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const l = raw.trim(); if (!l) continue;
    if (l.startsWith('#')) continue;
    if (l.startsWith('TITLE')) { name = l.replace(/^TITLE\s*/, '').replace(/"/g, '') || name; continue; }
    if (l.startsWith('LUT_3D_SIZE')) { size = parseInt(l.split(/\s+/)[1], 10); continue; }
    if (l.startsWith('LUT_1D_SIZE')) throw new Error('This is a 1D LUT. Use a 3D .cube file.');
    if (/^[A-Z_]+\b/.test(l) && !/^[-\d.]/.test(l)) continue; // DOMAIN_MIN etc, assumed 0..1
    const v = l.split(/\s+/).map(Number); if (v.length === 3 && v.every(Number.isFinite)) data.push(...v);
  }
  if (size < 2 || size > 65) throw new Error('Not a valid 3D .cube file.');
  if (data.length !== size ** 3 * 3) throw new Error(`The file says size ${size} but has ${data.length / 3} colours.`);
  return { name, size, data };
}

/** Trilinear lookup applied in place. amount 0..1 mixes with the original. */
export function applyLut(img: ImageData, lut: Lut, amount: number) {
  const { size: n, data: d } = lut, px = img.data, m = n - 1, at = (r: number, g: number, b: number, k: number) => d[((b * n + g) * n + r) * 3 + k];
  for (let i = 0; i < px.length; i += 4) {
    if (!px[i + 3]) continue;
    const r = (px[i] / 255) * m, g = (px[i + 1] / 255) * m, b = (px[i + 2] / 255) * m;
    const r0 = Math.min(m - 1, r | 0), g0 = Math.min(m - 1, g | 0), b0 = Math.min(m - 1, b | 0), fr = r - r0, fg = g - g0, fb = b - b0;
    for (let k = 0; k < 3; k++) {
      const c00 = at(r0, g0, b0, k) * (1 - fr) + at(r0 + 1, g0, b0, k) * fr, c10 = at(r0, g0 + 1, b0, k) * (1 - fr) + at(r0 + 1, g0 + 1, b0, k) * fr;
      const c01 = at(r0, g0, b0 + 1, k) * (1 - fr) + at(r0 + 1, g0, b0 + 1, k) * fr, c11 = at(r0, g0 + 1, b0 + 1, k) * (1 - fr) + at(r0 + 1, g0 + 1, b0 + 1, k) * fr;
      const out = ((c00 * (1 - fg) + c10 * fg) * (1 - fb) + (c01 * (1 - fg) + c11 * fg) * fb) * 255;
      px[i + k] = Math.max(0, Math.min(255, px[i + k] + (out - px[i + k]) * amount));
    }
  }
}
