import type { Clip, Project } from '../model/types';
import { clipEnd } from '../model/time';
import { propAt, sourceTime } from '../model/time';
import { ILLUSTRATIONS } from '../model/presets';
import type { MediaPool } from './media';
import { seekVideo } from './media';

export const ILLU_PREFIX = 'svg:';

/** Clips visible at time t, drawn bottom to top. */
export function activeClips(p: Project, t: number): Clip[] {
  const order = [...p.tracks].reverse();
  const out: Clip[] = [];
  for (const tr of order) {
    if (tr.hidden || tr.kind === 'audio' || tr.kind === 'music') continue;
    for (const c of p.clips) if (c.trackId === tr.id && t >= c.start - 1e-9 && t < clipEnd(c)) out.push(c);
  }
  return out;
}

export function filterCss(c: Clip): string {
  const f = c.filter, parts: string[] = [];
  if (f.brightness !== 1) parts.push(`brightness(${f.brightness})`);
  if (f.contrast !== 1) parts.push(`contrast(${f.contrast})`);
  if (f.saturation !== 1) parts.push(`saturate(${f.saturation})`);
  if (f.hue) parts.push(`hue-rotate(${f.hue}deg)`);
  if (f.sepia) parts.push(`sepia(${f.sepia})`);
  if (f.gray) parts.push(`grayscale(${f.gray})`);
  if (f.blur) parts.push(`blur(${f.blur}px)`);
  return parts.join(' ') || 'none';
}

function scratch(w: number, h: number, key: string): OffscreenCanvas {
  const m = ((scratch as unknown as { m?: Map<string, OffscreenCanvas> }).m ??= new Map());
  let c = m.get(key);
  if (!c || c.width !== w || c.height !== h) { c = new OffscreenCanvas(w, h); m.set(key, c); }
  return c;
}

type Src = CanvasImageSource & { videoWidth?: number; videoHeight?: number; width?: number; height?: number };
const srcSize = (s: Src) => ({ w: (s.videoWidth ?? s.width) as number, h: (s.videoHeight ?? s.height) as number });

function drawSource(ctx: OffscreenCanvasRenderingContext2D, c: Clip, p: Project, src: Src, local: number) {
  const { w: sw, h: sh } = srcSize(src); if (!sw || !sh) return;
  const cr = c.crop, cx = cr.l * sw, cy = cr.t * sh, cw = sw * (1 - cr.l - cr.r), ch = sh * (1 - cr.t - cr.b);
  if (cw <= 0 || ch <= 0) return;
  const k = c.fit === 'cover' ? Math.max(p.w / cw, p.h / ch) : Math.min(p.w / cw, p.h / ch);
  const sc = propAt(c, 'scale', local);
  ctx.save();
  ctx.translate(p.w / 2 + propAt(c, 'x', local) * p.w / 2, p.h / 2 + propAt(c, 'y', local) * p.h / 2);
  ctx.rotate((propAt(c, 'rotation', local) * Math.PI) / 180);
  ctx.scale(sc * (c.flipX ? -1 : 1), sc * (c.flipY ? -1 : 1));
  ctx.filter = filterCss(c);
  ctx.drawImage(src, cx, cy, cw, ch, (-cw * k) / 2, (-ch * k) / 2, cw * k, ch * k);
  ctx.restore();
}

function animProgress(c: Clip, local: number) {
  const a = c.text?.anim ?? 'none';
  const inP = Math.min(1, local / 0.45), outP = Math.min(1, (c.dur - local) / 0.3);
  return { a, inP, outP: Math.max(0, outP) };
}
const easeOutBack = (x: number) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };

function drawText(ctx: OffscreenCanvasRenderingContext2D, c: Clip, p: Project, local: number) {
  const s = c.text!; const { a, inP, outP } = animProgress(c, local);
  const fs = s.size * p.h;
  ctx.save();
  const sc = propAt(c, 'scale', local);
  let ox = 0, oy = 0, ps = 1, alpha = 1, shown = s.text;
  if (a === 'fade') alpha = inP * outP;
  else if (a === 'pop') ps = easeOutBack(inP);
  else if (a === 'zoom') { ps = 0.4 + 0.6 * inP; alpha = inP; }
  else if (a === 'slide up') { oy = (1 - inP) * fs * 2; alpha = inP; }
  else if (a === 'slide down') { oy = -(1 - inP) * fs * 2; alpha = inP; }
  else if (a === 'slide left') { ox = (1 - inP) * p.w * 0.3; alpha = inP; }
  else if (a === 'bounce') oy = -Math.abs(Math.sin(Math.min(local, 1) * Math.PI * 3)) * fs * 0.6 * (1 - Math.min(local, 1));
  else if (a === 'typewriter') shown = s.text.slice(0, Math.ceil(s.text.length * Math.min(1, local / Math.max(0.3, Math.min(c.dur * 0.7, s.text.length * 0.06)))));
  else if (a === 'blur in') { ctx.filter = `blur(${(1 - inP) * 12}px)`; alpha = inP; }
  ctx.globalAlpha = alpha;
  ctx.translate(p.w / 2 + propAt(c, 'x', local) * p.w / 2 + ox, p.h / 2 + propAt(c, 'y', local) * p.h / 2 + oy);
  ctx.rotate((propAt(c, 'rotation', local) * Math.PI) / 180);
  ctx.scale(sc * ps, sc * ps);
  ctx.font = `${s.italic ? 'italic ' : ''}${s.bold ? '700 ' : '400 '}${fs}px ${s.font}`;
  ctx.textAlign = s.align; ctx.textBaseline = 'middle';
  const maxW = p.w * 0.9, words = shown.split(/\n/).flatMap((ln) => wrap(ctx, ln, maxW));
  const lh = fs * 1.25, top = (-(words.length - 1) * lh) / 2;
  const xAnchor = s.align === 'left' ? -maxW / 2 : s.align === 'right' ? maxW / 2 : 0;
  if (s.bg) {
    const mw = Math.max(...words.map((w) => ctx.measureText(w).width), 1), pad = fs * 0.3;
    const bx = s.align === 'left' ? xAnchor : s.align === 'right' ? xAnchor - mw : -mw / 2;
    ctx.fillStyle = s.bg; ctx.beginPath();
    ctx.roundRect(bx - pad, top - lh / 2 - pad / 2, mw + pad * 2, words.length * lh + pad, fs * 0.2); ctx.fill();
  }
  if (s.shadow) { ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = fs * 0.12; ctx.shadowOffsetY = fs * 0.04; }
  words.forEach((w, i) => {
    const y = top + i * lh;
    if (s.stroke && s.strokeW) { ctx.lineWidth = s.strokeW * p.h * 2; ctx.strokeStyle = s.stroke; ctx.lineJoin = 'round'; ctx.strokeText(w, xAnchor, y); }
    ctx.fillStyle = s.color; ctx.fillText(w, xAnchor, y);
  });
  ctx.restore();
}
function wrap(ctx: OffscreenCanvasRenderingContext2D, line: string, maxW: number): string[] {
  if (!line) return [''];
  const out: string[] = []; let cur = '';
  for (const w of line.split(' ')) {
    const next = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(next).width > maxW && cur) { out.push(cur); cur = w; } else cur = next;
  }
  out.push(cur); return out;
}

function drawSticker(ctx: OffscreenCanvasRenderingContext2D, c: Clip, p: Project, local: number) {
  const size = p.h * 0.18 * propAt(c, 'scale', local);
  ctx.save();
  ctx.translate(p.w / 2 + propAt(c, 'x', local) * p.w / 2, p.h / 2 + propAt(c, 'y', local) * p.h / 2);
  ctx.rotate((propAt(c, 'rotation', local) * Math.PI) / 180);
  ctx.scale(c.flipX ? -1 : 1, c.flipY ? -1 : 1);
  const pop = Math.min(1, local / 0.3); const k = 0.5 + 0.5 * easeOutBack(pop); ctx.scale(k, k);
  const e = c.emoji ?? '';
  if (e.startsWith(ILLU_PREFIX)) {
    const il = ILLUSTRATIONS[e.slice(ILLU_PREFIX.length)];
    if (il) {
      const u = size / 24; ctx.scale(u, u); ctx.translate(-12, -12);
      const path = new Path2D(il.d); ctx.fillStyle = il.fill; ctx.fill(path);
      if (il.stroke) { ctx.strokeStyle = il.stroke; ctx.lineWidth = 1.2; ctx.stroke(path); }
    }
  } else { ctx.font = `${size}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(e, 0, 0); }
  ctx.restore();
}

function applyMasks(ctx: OffscreenCanvasRenderingContext2D, c: Clip, p: Project) {
  for (const m of c.masks) {
    const x = m.x * p.w, y = m.y * p.h, w = m.w * p.w, h = m.h * p.h;
    if (w < 2 || h < 2) continue;
    const t = new OffscreenCanvas(Math.ceil(w), Math.ceil(h)); const tc = t.getContext('2d')!;
    tc.drawImage(ctx.canvas, x, y, w, h, 0, 0, w, h);
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    if (m.type === 'blur') { ctx.clearRect(x, y, w, h); ctx.filter = `blur(${m.amount * p.h * 0.02}px)`; ctx.drawImage(t, x, y); }
    else {
      const px = Math.max(4, m.amount * p.h * 0.03), sm = new OffscreenCanvas(Math.max(1, Math.ceil(w / px)), Math.max(1, Math.ceil(h / px)));
      const sc = sm.getContext('2d')!; sc.drawImage(t, 0, 0, sm.width, sm.height);
      ctx.clearRect(x, y, w, h); ctx.imageSmoothingEnabled = false; ctx.drawImage(sm, 0, 0, sm.width, sm.height, x, y, w, h);
    }
    ctx.restore();
  }
}

function chromaKey(ctx: OffscreenCanvasRenderingContext2D, p: Project, hex: string, tol: number) {
  const img = ctx.getImageData(0, 0, p.w, p.h), d = img.data;
  const kr = parseInt(hex.slice(1, 3), 16), kg = parseInt(hex.slice(3, 5), 16), kb = parseInt(hex.slice(5, 7), 16), lim = tol * 441;
  for (let i = 0; i < d.length; i += 4) {
    const dist = Math.hypot(d[i] - kr, d[i + 1] - kg, d[i + 2] - kb);
    if (dist < lim) d[i + 3] = 0; else if (dist < lim * 1.3) d[i + 3] = ((dist - lim) / (lim * 0.3)) * 255;
  }
  ctx.putImageData(img, 0, 0);
}

/** Draw one clip to its own layer (full project size), or return null if nothing to draw. */
export function drawLayer(p: Project, pool: MediaPool, c: Clip, t: number, key = 'layer'): OffscreenCanvas | null {
  const local = t - c.start;
  const cv = scratch(p.w, p.h, key), ctx = cv.getContext('2d', { willReadFrequently: !!c.chroma })!;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.filter = 'none'; ctx.globalCompositeOperation = 'source-over'; ctx.clearRect(0, 0, p.w, p.h);
  if (c.kind === 'text') drawText(ctx, c, p, local);
  else if (c.kind === 'sticker') drawSticker(ctx, c, p, local);
  else if (c.kind === 'image') { const im = c.mediaId ? pool.image(c.mediaId) : undefined; if (!im) return null; drawSource(ctx, c, p, im as Src, local); }
  else if (c.kind === 'video') { const v = pool.video(c); if (!v || v.readyState < 2) return null; drawSource(ctx, c, p, v, local); }
  else return null;
  if (c.kind === 'video' || c.kind === 'image') {
    const f = c.filter;
    if (f.temperature) { ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = f.temperature > 0 ? `rgba(255,150,40,${Math.abs(f.temperature) * 0.18})` : `rgba(60,140,255,${Math.abs(f.temperature) * 0.18})`; ctx.fillRect(0, 0, p.w, p.h); }
    if (f.vignette) {
      ctx.globalCompositeOperation = 'source-atop';
      const g = ctx.createRadialGradient(p.w / 2, p.h / 2, Math.min(p.w, p.h) * 0.3, p.w / 2, p.h / 2, Math.hypot(p.w, p.h) * 0.55);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${f.vignette})`); ctx.fillStyle = g; ctx.fillRect(0, 0, p.w, p.h);
    }
    ctx.globalCompositeOperation = 'source-over';
    if (c.chroma) chromaKey(ctx, p, c.chroma.color, c.chroma.tol);
    if (c.masks.length) applyMasks(ctx, c, p);
  }
  return cv;
}

export function clipAlpha(c: Clip, t: number): number {
  const local = t - c.start;
  let a = propAt(c, 'opacity', local);
  if (c.fadeIn > 0) a *= Math.min(1, local / c.fadeIn);
  if (c.fadeOut > 0) a *= Math.min(1, (c.dur - local) / c.fadeOut);
  return Math.max(0, Math.min(1, a));
}

function transitionBlend(ctx: OffscreenCanvasRenderingContext2D, p: Project, type: string, from: CanvasImageSource | null, to: CanvasImageSource, pr: number, alpha: number) {
  const W = p.w, H = p.h, ty = type.toLowerCase();
  ctx.save(); ctx.globalAlpha = alpha;
  const draw = (img: CanvasImageSource, dx = 0, dy = 0, s = 1, a = 1) => { ctx.save(); ctx.globalAlpha = alpha * a; ctx.translate(W / 2 + dx, H / 2 + dy); ctx.scale(s, s); ctx.drawImage(img, -W / 2, -H / 2); ctx.restore(); };
  const e = pr * pr * (3 - 2 * pr);
  if (ty.startsWith('slide')) {
    const dir = ty.split(' ')[1];
    const [vx, vy] = dir === 'left' ? [-1, 0] : dir === 'right' ? [1, 0] : dir === 'up' ? [0, -1] : [0, 1];
    if (from) draw(from);
    draw(to, -vx * W * (1 - e), -vy * H * (1 - e));
  } else if (ty.startsWith('push')) {
    const vx = ty.endsWith('left') ? -1 : 1;
    if (from) draw(from, vx * W * e);
    draw(to, -vx * W * (1 - e));
  } else if (ty.startsWith('wipe') || ty === 'circle open') {
    if (from) draw(from);
    ctx.save(); ctx.beginPath();
    if (ty === 'wipe left') ctx.rect(W * (1 - e), 0, W * e, H);
    else if (ty === 'wipe right') ctx.rect(0, 0, W * e, H);
    else if (ty === 'wipe up') ctx.rect(0, H * (1 - e), W, H * e);
    else if (ty === 'wipe down') ctx.rect(0, 0, W, H * e);
    else ctx.arc(W / 2, H / 2, Math.hypot(W, H) / 2 * e, 0, Math.PI * 2);
    ctx.clip(); draw(to); ctx.restore();
  } else if (ty === 'zoom in') { if (from) draw(from, 0, 0, 1 + e * 0.6, 1 - e); draw(to, 0, 0, 0.7 + 0.3 * e, e); }
  else if (ty === 'zoom out') { if (from) draw(from, 0, 0, 1 - e * 0.3, 1 - e); draw(to, 0, 0, 1.4 - 0.4 * e, e); }
  else if (ty === 'spin') { if (from) draw(from, 0, 0, 1, 1 - e); ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate((1 - e) * Math.PI); ctx.scale(0.5 + 0.5 * e, 0.5 + 0.5 * e); ctx.globalAlpha = alpha * e; ctx.drawImage(to, -W / 2, -H / 2); ctx.restore(); }
  else if (ty === 'blur') { if (from) { ctx.filter = `blur(${e * 20}px)`; draw(from, 0, 0, 1, 1 - e); } ctx.filter = `blur(${(1 - e) * 20}px)`; draw(to, 0, 0, 1, e); ctx.filter = 'none'; }
  else if (ty === 'pixelate') {
    const src = pr < 0.5 && from ? from : to, lvl = Math.max(2, Math.round((1 - Math.abs(pr - 0.5) * 2) * 60));
    const sm = new OffscreenCanvas(Math.max(1, Math.floor(W / lvl)), Math.max(1, Math.floor(H / lvl))); sm.getContext('2d')!.drawImage(src, 0, 0, sm.width, sm.height);
    ctx.imageSmoothingEnabled = false; ctx.drawImage(sm, 0, 0, W, H);
  } else if (ty === 'dip to black' || ty === 'dip to white' || ty === 'flash') {
    const col = ty === 'dip to black' ? '#000' : '#fff';
    const src = pr < 0.5 && from ? from : to; draw(src);
    const a = ty === 'flash' ? 1 - Math.abs(pr - 0.5) * 2 : 1 - Math.abs(pr - 0.5) * 2; ctx.globalAlpha = alpha * a * (ty === 'flash' ? 0.9 : 1); ctx.fillStyle = col; ctx.fillRect(0, 0, W, H);
  } else if (ty === 'glitch') {
    if (from && pr < 0.5) draw(from); else draw(to);
    for (let i = 0; i < 6; i++) { const y = ((Math.sin(pr * 40 + i * 7) + 1) / 2) * H, h = H * 0.05, off = (Math.sin(pr * 90 + i) * W) * 0.05 * (1 - Math.abs(pr - 0.5) * 2); ctx.drawImage(pr < 0.5 && from ? from : to, 0, y, W, h, off, y, W, h); }
  } else { if (from) draw(from, 0, 0, 1, 1 - pr); draw(to, 0, 0, 1, pr); } // fade
  ctx.restore();
}

export function renderFrame(target: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D, p: Project, pool: MediaPool, t: number) {
  const ctx = target as OffscreenCanvasRenderingContext2D;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.filter = 'none'; ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = p.bg; ctx.fillRect(0, 0, p.w, p.h);
  for (const c of activeClips(p, t)) {
    const alpha = clipAlpha(c, t); if (alpha <= 0) continue;
    const layer = drawLayer(p, pool, c, t); if (!layer) continue;
    const tr = c.transitionIn, local = t - c.start;
    if (tr && tr.type !== 'None' && local < tr.dur) {
      const prev = p.clips.filter((o) => o.trackId === c.trackId && o.id !== c.id && Math.abs(clipEnd(o) - c.start) < 0.06)[0];
      const to = new OffscreenCanvas(p.w, p.h); to.getContext('2d')!.drawImage(layer, 0, 0);
      const from = prev ? drawLayer(p, pool, prev, clipEnd(prev) - 1e-3, 'layer2') : null;
      transitionBlend(ctx, p, tr.type, from, to, local / tr.dur, alpha);
    } else { ctx.globalAlpha = alpha; ctx.drawImage(layer, 0, 0); ctx.globalAlpha = 1; }
  }
}

/** Make video elements show the right frame for time t (also the outgoing clip of a transition). */
export async function prepareFrame(p: Project, pool: MediaPool, t: number) {
  const jobs: Promise<void>[] = [];
  const seek = (c: Clip, at: number) => { const v = pool.video(c); if (v) jobs.push(seekVideo(v, sourceTime(c, Math.min(Math.max(at - c.start, 0), c.dur - 1e-3)))); };
  for (const c of p.clips) {
    if (c.kind !== 'video' || t < c.start - 1e-9 || t >= clipEnd(c)) continue;
    seek(c, t);
    const tr = c.transitionIn;
    if (tr && tr.type !== 'None' && t - c.start < tr.dur) {
      const prev = p.clips.find((o) => o.kind === 'video' && o.trackId === c.trackId && o.id !== c.id && Math.abs(clipEnd(o) - c.start) < 0.06);
      if (prev) seek(prev, clipEnd(prev) - 1e-3);
    }
  }
  await Promise.all(jobs);
}
