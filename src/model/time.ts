import type { AnimProp, Clip, Keyframe, SpeedPoint } from './types';

const ease = (e: Keyframe['ease'], p: number) => (e === 'ease' ? p * p * (3 - 2 * p) : p);

export function interp(kfs: Keyframe[] | undefined, t: number, base: number): number {
  if (!kfs || !kfs.length) return base;
  if (t <= kfs[0].t) return kfs[0].v;
  const last = kfs[kfs.length - 1];
  if (t >= last.t) return last.v;
  for (let i = 0; i < kfs.length - 1; i++) {
    const a = kfs[i], b = kfs[i + 1];
    if (t >= a.t && t <= b.t) {
      if (a.ease === 'hold') return a.v;
      return a.v + (b.v - a.v) * ease(a.ease, (t - a.t) / (b.t - a.t || 1));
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
