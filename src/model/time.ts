import type { AnimProp, Clip, Keyframe, SpeedPoint } from './types';

/** Cubic-bezier easing like CSS: control points (x1,y1) and (x2,y2). */
export function bezier(x1: number, y1: number, x2: number, y2: number, x: number): number {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  let t = x;
  for (let i = 0; i < 8; i++) { const e = ((ax * t + bx) * t + cx) * t - x, d = (3 * ax * t + 2 * bx) * t + cx; if (Math.abs(e) < 1e-5 || Math.abs(d) < 1e-6) break; t -= e / d; }
  t = Math.min(1, Math.max(0, t));
  return ((ay * t + by) * t + cy) * t;
}
const bounceOut = (x: number) => { const n = 7.5625, d = 2.75; if (x < 1 / d) return n * x * x; if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75; if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375; return n * (x -= 2.625 / d) * x + 0.984375; };
export function ease(e: Keyframe['ease'], p: number, bz?: Keyframe['bz']): number {
  switch (e) {
    case 'ease': return p * p * (3 - 2 * p);
    case 'in': return p * p * p;
    case 'out': return 1 - (1 - p) ** 3;
    case 'inout': return p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2;
    case 'bounce': return bounceOut(p);
    case 'elastic': return p === 0 || p === 1 ? p : 2 ** (-10 * p) * Math.sin((p * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
    case 'back': return 1 + 2.70158 * (p - 1) ** 3 + 1.70158 * (p - 1) ** 2;
    case 'bezier': return bz ? bezier(bz[0], bz[1], bz[2], bz[3], p) : p;
    default: return p;
  }
}

export function interp(kfs: Keyframe[] | undefined, t: number, base: number): number {
  if (!kfs || !kfs.length) return base;
  if (t <= kfs[0].t) return kfs[0].v;
  const last = kfs[kfs.length - 1];
  if (t >= last.t) return last.v;
  for (let i = 0; i < kfs.length - 1; i++) {
    const a = kfs[i], b = kfs[i + 1];
    if (t >= a.t && t <= b.t) {
      if (a.ease === 'hold') return a.v;
      return a.v + (b.v - a.v) * ease(a.ease, (t - a.t) / (b.t - a.t || 1), a.bz);
    }
  }
  return base;
}

export function propAt(c: Clip, p: AnimProp, local: number): number {
  return interp(c.keyframes[p], local, c[p as keyof Clip] as number);
}

export function setKeyframe(c: Clip, p: AnimProp, t: number, v: number): Clip {
  const list = [...(c.keyframes[p] ?? [])].filter((k) => Math.abs(k.t - t) > 1e-3);
  list.push({ t, v, ease: 'ease' });
  list.sort((a, b) => a.t - b.t);
  return { ...c, keyframes: { ...c.keyframes, [p]: list } };
}

export function removeKeyframe(c: Clip, p: AnimProp, t: number): Clip {
  const list = (c.keyframes[p] ?? []).filter((k) => Math.abs(k.t - t) > 1e-3);
  const kf = { ...c.keyframes };
  if (list.length) kf[p] = list; else delete kf[p];
  return { ...c, keyframes: kf };
}

/** Speed multiplier at normalised position u (0..1). */
export function speedAt(c: Clip, u: number): number {
  const pts = c.speedCurve;
  if (!pts || !pts.length) return c.speed;
  return Math.max(0.05, curveAt(pts, u));
}
function curveAt(pts: SpeedPoint[], u: number): number {
  if (u <= pts[0].t) return pts[0].v;
  const l = pts[pts.length - 1];
  if (u >= l.t) return l.v;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    if (u >= a.t && u <= b.t) return a.v + ((b.v - a.v) * (u - a.t)) / (b.t - a.t || 1);
  }
  return l.v;
}

/** Source seconds consumed by `local` timeline seconds of the clip. */
export function sourceSpan(c: Clip, local: number): number {
  if (c.freeze) return 0;
  if (!c.speedCurve?.length) return local * c.speed;
  const n = 64, end = Math.min(local, c.dur);
  let s = 0;
  for (let i = 0; i < n; i++) s += speedAt(c, ((i + 0.5) / n) * (end / c.dur)) * (end / n);
  return s;
}

/** Source time to show at timeline-local time. */
export function sourceTime(c: Clip, local: number): number {
  const l = Math.min(Math.max(local, 0), c.dur);
  if (c.freeze) return c.in;
  if (!c.reverse) return c.in + sourceSpan(c, l);
  return c.in + sourceSpan(c, c.dur) - sourceSpan(c, l);
}

/** Total source seconds the clip plays. */
export const clipSourceLen = (c: Clip) => sourceSpan(c, c.dur);

export const clipEnd = (c: Clip) => c.start + c.dur;
