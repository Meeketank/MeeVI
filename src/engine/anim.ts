import type { Clip } from '../model/types';

export interface Mods { dx: number; dy: number; s: number; sx: number; rot: number; a: number; blur: number }
export const IDENTITY = (): Mods => ({ dx: 0, dy: 0, s: 1, sx: 1, rot: 0, a: 1, blur: 0 });

const easeOut = (p: number) => 1 - Math.pow(1 - p, 3);
const back = (x: number) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const bounce = (x: number) => { const n = 7.5625, d = 2.75; if (x < 1 / d) return n * x * x; if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75; if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375; return n * (x -= 2.625 / d) * x + 0.984375; };

/** dx, dy are fractions of the canvas width and height. */
export function animIn(type: string, p0: number): Partial<Mods> {
  const p = easeOut(Math.min(1, Math.max(0, p0))), t = type.toLowerCase();
  switch (t) {
    case 'fade': return { a: p };
    case 'zoom in': return { s: 0.4 + 0.6 * p, a: p };
    case 'zoom out': return { s: 1.6 - 0.6 * p, a: p };
    case 'slide left': return { dx: 1 - p };
    case 'slide right': return { dx: -(1 - p) };
    case 'slide up': return { dy: 1 - p };
    case 'slide down': return { dy: -(1 - p) };
    case 'spin': return { rot: -(1 - p) * 360, s: p, a: p };
    case 'pop': return { s: Math.max(0.01, back(p0)), a: Math.min(1, p0 * 6) };
    case 'bounce': return { dy: -(1 - bounce(p0)) * 0.6, a: Math.min(1, p0 * 5) };
    case 'flip': return { sx: Math.max(0.001, p), a: p };
    case 'rise': return { dy: (1 - p) * 0.15, a: p };
    case 'drop': return { dy: -(1 - p) * 0.2, a: p };
    case 'blur': return { blur: (1 - p) * 24, a: p };
    case 'swing': return { rot: (1 - p0) * 25 * Math.cos(p0 * Math.PI * 3), a: Math.min(1, p0 * 4) };
    case 'shake': return { dx: Math.sin(p0 * 50) * (1 - p0) * 0.03, a: Math.min(1, p0 * 4) };
    default: return {};
  }
}
export function animOut(type: string, q0: number): Partial<Mods> {
  const q = Math.min(1, Math.max(0, q0)) ** 2, t = type.toLowerCase();
  switch (t) {
    case 'fade': return { a: 1 - q };
    case 'zoom in': return { s: 1 + 0.6 * q, a: 1 - q };
    case 'zoom out': return { s: Math.max(0.01, 1 - 0.6 * q), a: 1 - q };
    case 'slide left': return { dx: -q };
    case 'slide right': return { dx: q };
    case 'slide up': return { dy: -q };
    case 'slide down': return { dy: q };
    case 'spin': return { rot: q * 360, s: Math.max(0.01, 1 - q), a: 1 - q };
    case 'shrink': return { s: Math.max(0.01, 1 - q) };
    case 'flip': return { sx: Math.max(0.001, 1 - q) };
    case 'fall': return { dy: q * 0.3, a: 1 - q };
    case 'blur': return { blur: q * 24, a: 1 - q };
    default: return {};
  }
}
export function animLoop(type: string, t: number): Partial<Mods> {
  const w = Math.PI * 2;
  switch (type.toLowerCase()) {
    case 'pulse': return { s: 1 + 0.05 * Math.sin(w * t * 1.2) };
    case 'float': return { dy: 0.015 * Math.sin(w * t * 0.5) };
    case 'wobble': return { rot: 3 * Math.sin(w * t * 0.8) };
    case 'spin': return { rot: t * 90 };
    case 'shake': return { dx: 0.006 * Math.sin(t * 60), dy: 0.004 * Math.cos(t * 47) };
    case 'heartbeat': return { s: 1 + 0.08 * Math.max(0, Math.sin(w * t * 1.3)) ** 3 };
    case 'swing': return { rot: 8 * Math.sin(w * t * 0.6) };
    case 'flicker': return { a: 0.75 + 0.25 * Math.sin(t * 53) * Math.sin(t * 7) };
    default: return {};
  }
}

function merge(m: Mods, p: Partial<Mods>) {
  m.dx += p.dx ?? 0; m.dy += p.dy ?? 0; m.rot += p.rot ?? 0; m.blur += p.blur ?? 0;
  m.s *= p.s ?? 1; m.sx *= p.sx ?? 1; m.a *= p.a ?? 1;
}

/** Combined entrance, exit, loop and effect motion for a clip at clip-local time. */
export function animMods(c: Clip, local: number): Mods {
  const m = IDENTITY();
  if (c.animIn && c.animIn.type !== 'None' && c.animIn.dur > 0 && local < c.animIn.dur) merge(m, animIn(c.animIn.type, local / c.animIn.dur));
  const od = c.animOut?.dur ?? 0;
  if (c.animOut && c.animOut.type !== 'None' && od > 0 && local > c.dur - od) merge(m, animOut(c.animOut.type, (local - (c.dur - od)) / od));
  if (c.animLoop && c.animLoop.type !== 'None') merge(m, animLoop(c.animLoop.type, local));
  for (const f of c.fx) {
    const a = f.amount;
    if (f.type === 'Shake') merge(m, { dx: 0.012 * a * Math.sin(local * 63), dy: 0.01 * a * Math.cos(local * 71), rot: 1.2 * a * Math.sin(local * 40) });
    else if (f.type === 'Pulse zoom') merge(m, { s: 1 + 0.08 * a * Math.max(0, Math.sin(local * Math.PI * 2 * 2)) });
  }
  return m;
}
