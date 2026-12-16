import type { Clip } from '../model/types';

/** sy: vertical scale. wx, wy, circ: how much is revealed (1 = all). br: brightness (0 black, 1 normal, high = white). hue: degrees. sk: horizontal skew. */
export interface Mods { dx: number; dy: number; s: number; sx: number; sy: number; rot: number; a: number; blur: number; wx: number; wy: number; circ: number; br: number; hue: number; sk: number }
export const IDENTITY = (): Mods => ({ dx: 0, dy: 0, s: 1, sx: 1, sy: 1, rot: 0, a: 1, blur: 0, wx: 1, wy: 1, circ: 1, br: 1, hue: 0, sk: 0 });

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
    case 'fade from black': return { br: p, a: Math.min(1, p0 * 3) };
    case 'fade from white': return { br: 1 + (1 - p) * 6, a: Math.min(1, p0 * 3) };
    case 'fly in': return { dx: (1 - p) * 0.8, dy: (1 - p) * -0.5, s: 0.3 + 0.7 * p, rot: (1 - p) * -15, a: Math.min(1, p0 * 4) };
    case 'elastic': return { s: Math.max(0.01, 1 - Math.pow(2, -9 * p0) * Math.cos(p0 * Math.PI * 4.5)), a: Math.min(1, p0 * 8) };
    case 'flip vertical': return { sy: Math.max(0.001, p), a: p };
    case 'rotate in': return { rot: -(1 - p) * 90, s: 0.6 + 0.4 * p, a: p };
    case 'expand': return { sx: 0.2 + 0.8 * p, a: p };
    case 'stretch': return { sy: 0.2 + 0.8 * p, a: p };
    case 'wipe reveal': return { wx: p };
    case 'wipe down reveal': return { wy: p };
    case 'circle reveal': return { circ: p };
    case 'glitch reveal': return { dx: p0 < 1 ? Math.sin(p0 * 90) * (1 - p0) * 0.05 : 0, hue: (1 - p0) * 120 * Math.sin(p0 * 40), a: p0 < 0.15 ? 0.4 : Math.min(1, p0 * 2) };
    case 'light sweep': return { br: 1 + 2.5 * (1 - p) ** 2, a: Math.min(1, p0 * 4) };
    case 'skew in': return { sk: (1 - p) * 0.6, dx: (1 - p) * 0.3, a: p };
    case 'unfold': return { sy: Math.max(0.001, p), sx: 0.6 + 0.4 * p, a: p };
    case 'whip': return { dx: (1 - p) * 1.2, blur: (1 - p) * 30, a: Math.min(1, p0 * 5) };
    case 'tumble': return { rot: (1 - p) * 540, s: p, dy: (1 - p) * 0.2, a: p };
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
    case 'fade to black': return { br: 1 - q, a: 1 - q * q };
    case 'fade to white': return { br: 1 + q * 6, a: 1 - q * q };
    case 'fly out': return { dx: q * -0.8, dy: q * -0.5, s: Math.max(0.01, 1 - 0.7 * q), rot: q * 15, a: 1 - q };
    case 'collapse': return { sy: Math.max(0.001, 1 - q), a: 1 - q * 0.5 };
    case 'rotate out': return { rot: q * 90, s: Math.max(0.01, 1 - 0.4 * q), a: 1 - q };
    case 'flip vertical': return { sy: Math.max(0.001, 1 - q) };
    case 'glitch out': return { dx: Math.sin(q * 90) * q * 0.05, hue: q * 120 * Math.sin(q * 40), a: q > 0.85 ? 0.3 : 1 };
    case 'dissolve': return { blur: q * 10, a: 1 - q };
    case 'wipe out': return { wx: 1 - q };
    case 'circle close': return { circ: 1 - q };
    case 'drop down': return { dy: q * 1.1, rot: q * 8 };
    case 'scatter': return { dx: q * 0.4 * Math.sin(q * 9), dy: -q * 0.4, rot: q * 120, s: Math.max(0.01, 1 - 0.7 * q), a: 1 - q };
    case 'light flash': return { br: 1 + 3 * q, a: 1 - q };
    case 'whip': return { dx: -q * 1.2, blur: q * 30, a: 1 - q * 0.5 };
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
    case 'breathe': return { s: 1 + 0.035 * Math.sin(w * t * 0.35) };
    case 'wave': return { dx: 0.01 * Math.sin(w * t * 0.6), dy: 0.014 * Math.sin(w * t * 0.9), rot: 1.5 * Math.sin(w * t * 0.45) };
    case 'pendulum': return { rot: 14 * Math.sin(w * t * 0.5), dy: 0.006 * Math.abs(Math.sin(w * t * 0.5)) };
    case 'bounce': return { dy: -0.04 * Math.abs(Math.sin(w * t * 0.8)) };
    case 'neon flicker': return { a: Math.sin(t * 31) * Math.sin(t * 17) > 0.6 ? 0.35 : 1, br: 1 + 0.2 * Math.sin(w * t) };
    case 'glow pulse': return { br: 1 + 0.25 * (0.5 + 0.5 * Math.sin(w * t * 0.8)) };
    case 'shimmer': return { br: 1 + 0.35 * Math.max(0, Math.sin(w * t * 0.5)) ** 8 };
    case 'colour cycle': return { hue: (t * 60) % 360 };
    case 'sway 3d': return { sx: 0.82 + 0.18 * Math.cos(w * t * 0.3), sk: 0.08 * Math.sin(w * t * 0.3) };
    case 'jelly': return { sx: 1 + 0.05 * Math.sin(w * t * 1.6), sy: 1 - 0.05 * Math.sin(w * t * 1.6) };
    case 'drift': return { s: 1 + 0.02 * t, dx: 0.002 * t };
    case 'tilt': return { rot: 4 * Math.sin(w * t * 0.25) };
    case 'orbit': return { dx: 0.02 * Math.cos(w * t * 0.4), dy: 0.02 * Math.sin(w * t * 0.4) };
    default: return {};
  }
}

function merge(m: Mods, p: Partial<Mods>) {
  m.dx += p.dx ?? 0; m.dy += p.dy ?? 0; m.rot += p.rot ?? 0; m.blur += p.blur ?? 0; m.hue += p.hue ?? 0; m.sk += p.sk ?? 0;
  m.s *= p.s ?? 1; m.sx *= p.sx ?? 1; m.sy *= p.sy ?? 1; m.a *= p.a ?? 1; m.br *= p.br ?? 1;
  m.wx = Math.min(m.wx, p.wx ?? 1); m.wy = Math.min(m.wy, p.wy ?? 1); m.circ = Math.min(m.circ, p.circ ?? 1);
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
