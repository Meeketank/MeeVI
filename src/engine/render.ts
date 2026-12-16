import { applyLut } from './lut';
import type { Clip, Project } from '../model/types';
import { clipEnd } from '../model/time';
import { propAt, sourceTime } from '../model/time';
import { ILLUSTRATIONS } from '../model/presets';
import { animMods } from './anim';
import type { MediaPool } from './media';
import { seekVideo } from './media';
import { ensureMask } from '../ai/segment';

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

function shapePath(shape: string, x: number, y: number, w: number, h: number, r: number): Path2D {
  const p = new Path2D(), cx = x + w / 2, cy = y + h / 2;
  switch (shape) {
    case 'rounded': p.roundRect(x, y, w, h, Math.min(w, h) * r); break;
    case 'circle': p.ellipse(cx, cy, w / 2, h / 2, 0, 0, Math.PI * 2); break;
    case 'diamond': p.moveTo(cx, y); p.lineTo(x + w, cy); p.lineTo(cx, y + h); p.lineTo(x, cy); p.closePath(); break;
    case 'triangle': p.moveTo(cx, y); p.lineTo(x + w, y + h); p.lineTo(x, y + h); p.closePath(); break;
    case 'hexagon': for (let i = 0; i < 6; i++) { const a = (Math.PI / 3) * i; const px = cx + (w / 2) * Math.cos(a), py = cy + (h / 2) * Math.sin(a); i ? p.lineTo(px, py) : p.moveTo(px, py); } p.closePath(); break;
    case 'star': for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (Math.PI / 5) * i, k = i % 2 ? 0.45 : 1; const px = cx + (w / 2) * k * Math.cos(a), py = cy + (h / 2) * k * Math.sin(a); i ? p.lineTo(px, py) : p.moveTo(px, py); } p.closePath(); break;
    case 'heart': { const t = h * 0.3; p.moveTo(cx, y + h); p.bezierCurveTo(x - w * 0.15, y + h * 0.6, x + w * 0.05, y - t * 0.2, cx, y + t); p.bezierCurveTo(x + w * 0.95, y - t * 0.2, x + w * 1.15, y + h * 0.6, cx, y + h); p.closePath(); break; }
    default: p.rect(x, y, w, h);
  }
  return p;
}

function drawSource(ctx: OffscreenCanvasRenderingContext2D, c: Clip, p: Project, src: Src, local: number) {
  const { w: sw, h: sh } = srcSize(src); if (!sw || !sh) return;
  const cr = c.crop, cx = cr.l * sw, cy = cr.t * sh, cw = sw * (1 - cr.l - cr.r), ch = sh * (1 - cr.t - cr.b);
  if (cw <= 0 || ch <= 0) return;
  const k = c.fit === 'cover' ? Math.max(p.w / cw, p.h / ch) : Math.min(p.w / cw, p.h / ch);
  if (c.bgFill === 'blur' && c.fit === 'contain') {
    const kk = Math.max(p.w / cw, p.h / ch);
    ctx.save(); ctx.filter = 'blur(40px) brightness(0.7)'; ctx.drawImage(src, cx, cy, cw, ch, p.w / 2 - (cw * kk) / 2, p.h / 2 - (ch * kk) / 2, cw * kk, ch * kk); ctx.restore();
  }
  const sc = propAt(c, 'scale', local);
  ctx.save();
  ctx.translate(p.w / 2 + propAt(c, 'x', local) * p.w / 2, p.h / 2 + propAt(c, 'y', local) * p.h / 2);
  ctx.rotate((propAt(c, 'rotation', local) * Math.PI) / 180);
  ctx.scale(sc * (c.flipX ? -1 : 1), sc * (c.flipY ? -1 : 1));
  const dw = cw * k, dh = ch * k, path = c.shape === 'rect' ? null : shapePath(c.shape, -dw / 2, -dh / 2, dw, dh, c.radius);
  if (c.shadow) { ctx.save(); ctx.shadowColor = c.shadow.color; ctx.shadowBlur = c.shadow.blur * p.h * 0.05; ctx.shadowOffsetX = c.shadow.x * p.w * 0.05; ctx.shadowOffsetY = c.shadow.y * p.h * 0.05; ctx.fillStyle = '#000'; ctx.fill(path ?? shapePath('rect', -dw / 2, -dh / 2, dw, dh, 0)); ctx.restore(); }
  if (path) ctx.clip(path);
  ctx.filter = filterCss(c);
  ctx.drawImage(src, cx, cy, cw, ch, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();
  if (c.border && c.border.w > 0) {
    ctx.save();
    ctx.translate(p.w / 2 + propAt(c, 'x', local) * p.w / 2, p.h / 2 + propAt(c, 'y', local) * p.h / 2);
    ctx.rotate((propAt(c, 'rotation', local) * Math.PI) / 180); ctx.scale(sc * (c.flipX ? -1 : 1), sc * (c.flipY ? -1 : 1));
    ctx.lineWidth = c.border.w * p.h * 0.02; ctx.strokeStyle = c.border.color; ctx.lineJoin = 'round';
    ctx.stroke(path ?? shapePath('rect', -dw / 2, -dh / 2, dw, dh, 0)); ctx.restore();
  }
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
  let ox = 0, oy = 0, ps = 1, alpha = 1, shown = s.upper ? s.text.toUpperCase() : s.text;
  if (a === 'fade') alpha = inP * outP;
  else if (a === 'pop') ps = easeOutBack(inP);
  else if (a === 'zoom') { ps = 0.4 + 0.6 * inP; alpha = inP; }
  else if (a === 'slide up') { oy = (1 - inP) * fs * 2; alpha = inP; }
  else if (a === 'slide down') { oy = -(1 - inP) * fs * 2; alpha = inP; }
  else if (a === 'slide left') { ox = (1 - inP) * p.w * 0.3; alpha = inP; }
  else if (a === 'bounce') oy = -Math.abs(Math.sin(Math.min(local, 1) * Math.PI * 3)) * fs * 0.6 * (1 - Math.min(local, 1));
  else if (a === 'typewriter') shown = shown.slice(0, Math.ceil(shown.length * Math.min(1, local / Math.max(0.3, Math.min(c.dur * 0.7, s.text.length * 0.06)))));
  else if (a === 'blur in') { ctx.filter = `blur(${(1 - inP) * 12}px)`; alpha = inP; }
  ctx.globalAlpha = alpha;
  ctx.translate(p.w / 2 + propAt(c, 'x', local) * p.w / 2 + ox, p.h / 2 + propAt(c, 'y', local) * p.h / 2 + oy);
  ctx.rotate((propAt(c, 'rotation', local) * Math.PI) / 180);
  ctx.scale(sc * ps, sc * ps);
  ctx.font = `${s.italic ? 'italic ' : ''}${s.bold ? '700 ' : '400 '}${fs}px ${s.font}`;
  if (s.spacing) (ctx as unknown as { letterSpacing: string }).letterSpacing = `${s.spacing * fs}px`;
  ctx.textAlign = s.align; ctx.textBaseline = 'middle';
  const maxW = p.w * 0.9, words = shown.split(/\n/).flatMap((ln) => wrap(ctx, ln, maxW));
  const lh = fs * (s.lineHeight ?? 1.25), top = (-(words.length - 1) * lh) / 2;
  const xAnchor = s.align === 'left' ? -maxW / 2 : s.align === 'right' ? maxW / 2 : 0;
  if (s.bg) {
    const mw = Math.max(...words.map((w) => ctx.measureText(w).width), 1), pad = fs * 0.3;
    const bx = s.align === 'left' ? xAnchor : s.align === 'right' ? xAnchor - mw : -mw / 2;
    ctx.fillStyle = s.bg; ctx.beginPath();
    ctx.roundRect(bx - pad, top - lh / 2 - pad / 2, mw + pad * 2, words.length * lh + pad, fs * 0.2); ctx.fill();
  }
  if (s.shadow) { ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = fs * 0.12; ctx.shadowOffsetY = fs * 0.04; }
  let cursor = 0;
  words.forEach((w, i) => {
    const y = top + i * lh;
    if (s.stroke && s.strokeW) { ctx.lineWidth = s.strokeW * p.h * 2; ctx.strokeStyle = s.stroke; ctx.lineJoin = 'round'; ctx.strokeText(w, xAnchor, y); }
    ctx.fillStyle = s.color; ctx.fillText(w, xAnchor, y);
    const at = shown.indexOf(w, cursor); const lineStart = at < 0 ? cursor : at; cursor = lineStart + w.length;
    if (s.hl && s.hl.to > lineStart && s.hl.from < lineStart + w.length) {
      const a = Math.max(0, s.hl.from - lineStart), b = Math.min(w.length, s.hl.to - lineStart), full = ctx.measureText(w).width, pre = ctx.measureText(w.slice(0, a)).width, seg = w.slice(a, b);
      const x0 = s.align === 'left' ? xAnchor : s.align === 'right' ? xAnchor - full : xAnchor - full / 2;
      ctx.save(); ctx.textAlign = 'left';
      if (s.stroke && s.strokeW) { ctx.lineWidth = s.strokeW * p.h * 2; ctx.strokeStyle = s.stroke; ctx.strokeText(seg, x0 + pre, y); }
      ctx.fillStyle = s.hl.color; ctx.fillText(seg, x0 + pre, y); ctx.restore();
    }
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
  const cv = scratch(p.w, p.h, key), ctx = cv.getContext('2d', { willReadFrequently: !!c.chroma || !!c.lut })!;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.filter = 'none'; ctx.globalCompositeOperation = 'source-over'; ctx.clearRect(0, 0, p.w, p.h);
  if (c.kind === 'text') drawText(ctx, c, p, local);
  else if (c.kind === 'sticker') drawSticker(ctx, c, p, local);
  else if (c.kind === 'image') { const im = c.mediaId ? pool.image(c.mediaId) : undefined; if (!im) return null; drawSource(ctx, c, p, c.cutout ? cutout(pool, c, im as Src) : (im as Src), local); }
  else if (c.kind === 'video') { const v = pool.video(c); if (!v || v.readyState < 2) return null; drawSource(ctx, c, p, c.cutout ? cutout(pool, c, v) : v, local); }
  else return null;
  if (c.kind === 'video' || c.kind === 'image') {
    const f = c.filter;
    if (f.temperature) { ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = f.temperature > 0 ? `rgba(255,150,40,${Math.abs(f.temperature) * 0.18})` : `rgba(60,140,255,${Math.abs(f.temperature) * 0.18})`; ctx.fillRect(0, 0, p.w, p.h); }
    if (f.tint) { ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = f.tint > 0 ? `rgba(220,60,200,${f.tint * 0.14})` : `rgba(60,200,90,${-f.tint * 0.14})`; ctx.fillRect(0, 0, p.w, p.h); }
    if (f.fade) { ctx.globalCompositeOperation = 'lighten'; ctx.fillStyle = `rgba(120,120,130,${f.fade * 0.35})`; ctx.fillRect(0, 0, p.w, p.h); }
    if (f.vignette) {
      ctx.globalCompositeOperation = 'source-atop';
      const g = ctx.createRadialGradient(p.w / 2, p.h / 2, Math.min(p.w, p.h) * 0.3, p.w / 2, p.h / 2, Math.hypot(p.w, p.h) * 0.55);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${f.vignette})`); ctx.fillStyle = g; ctx.fillRect(0, 0, p.w, p.h);
    }
    ctx.globalCompositeOperation = 'source-over';
    const lut = c.lut && p.luts?.[c.lut.id];
    if (lut && c.lut!.amount > 0) { const img = ctx.getImageData(0, 0, p.w, p.h); applyLut(img, lut, c.lut!.amount); ctx.putImageData(img, 0, 0); }
    if (c.chroma) chromaKey(ctx, p, c.chroma.color, c.chroma.tol);
    if (c.masks.length) applyMasks(ctx, c, p);
  }
  return cv;
}

/** The source with everything except the person made transparent. */
function cutout(pool: MediaPool, c: Clip, src: Src): Src {
  const m = pool.masks.get(c.id), { w, h } = srcSize(src);
  if (!m || m.width < 2) return src;
  const t = scratch(w, h, 'cutout'), g = t.getContext('2d')!;
  g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, w, h); g.drawImage(src, 0, 0, w, h);
  g.globalCompositeOperation = 'destination-in'; g.drawImage(m, 0, 0, w, h); g.globalCompositeOperation = 'source-over';
  return t as unknown as Src;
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

let noise: OffscreenCanvas | null = null;
function grainTile() {
  if (noise) return noise;
  noise = new OffscreenCanvas(256, 256); const g = noise.getContext('2d')!, d = g.createImageData(256, 256);
  for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  g.putImageData(d, 0, 0); return noise;
}

/** Pixel effects on a finished layer. Returns the canvas to composite. */
function applyFx(p: Project, c: Clip, layer: OffscreenCanvas, local: number): OffscreenCanvas {
  let cur = layer;
  for (const f of c.fx) {
    const a = f.amount, W = p.w, H = p.h, out = scratch(W, H, `fx${f.type}`), g = out.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.filter = 'none'; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H);
    if (f.type === 'RGB split' || f.type === 'Glitch') {
      const off = W * 0.012 * a * (f.type === 'Glitch' ? 1 + Math.sin(local * 40) : 1);
      const ch = (col: string, dx: number) => { const t = scratch(W, H, `fxc${col}`), tg = t.getContext('2d')!; tg.globalCompositeOperation = 'source-over'; tg.clearRect(0, 0, W, H); tg.drawImage(cur, 0, 0); tg.globalCompositeOperation = 'multiply'; tg.fillStyle = col; tg.fillRect(0, 0, W, H); tg.globalCompositeOperation = 'destination-in'; tg.drawImage(cur, 0, 0); g.drawImage(t, dx, 0); };
      g.globalCompositeOperation = 'lighter'; ch('#ff0000', -off); ch('#00ff00', 0); ch('#0000ff', off);
      if (f.type === 'Glitch') { g.globalCompositeOperation = 'source-over'; const seed = Math.floor(local * 12); for (let i = 0; i < 5; i++) { const r = Math.abs(Math.sin(seed * 12.9898 + i * 78.233)); const y = r * H, hh = H * 0.04 * (1 + r), sh = (Math.sin(seed * 7 + i) * W * 0.08) * a; g.drawImage(out, 0, y, W, hh, sh, y, W, hh); } }
    } else if (f.type === 'VHS') {
      g.filter = `blur(${1.2 * a}px) saturate(1.3)`; g.drawImage(cur, 0, 0); g.filter = 'none';
      g.globalAlpha = 0.18 * a; g.fillStyle = '#000'; for (let y = 0; y < H; y += 6) g.fillRect(0, y, W, 2); g.globalAlpha = 1;
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.3 * a; g.drawImage(cur, W * 0.004, 0); g.globalAlpha = 1;
    } else if (f.type === 'Film grain') {
      g.drawImage(cur, 0, 0); g.globalCompositeOperation = 'overlay'; g.globalAlpha = 0.35 * a; const t = grainTile(), ox = (local * 997) % 256, oy = (local * 1291) % 256;
      for (let x = -256; x < W; x += 256) for (let y = -256; y < H; y += 256) g.drawImage(t, x + ox, y + oy);
      g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in'; g.drawImage(cur, 0, 0);
    } else if (f.type === 'Glow') {
      g.drawImage(cur, 0, 0); g.globalCompositeOperation = 'screen'; g.filter = `blur(${W * 0.012}px) brightness(1.3)`; g.globalAlpha = 0.7 * a; g.drawImage(cur, 0, 0);
    } else if (f.type === 'Mirror') {
      g.drawImage(cur, 0, 0); g.save(); g.translate(W, 0); g.scale(-1, 1); g.drawImage(cur, 0, 0, W / 2, H, 0, 0, W / 2, H); g.restore();
    } else if (f.type === 'Pixelate') {
      const px = Math.max(2, Math.round(4 + a * 40)), sm = scratch(Math.ceil(W / px), Math.ceil(H / px), 'fxpix'); const sg = sm.getContext('2d')!; sg.clearRect(0, 0, sm.width, sm.height); sg.drawImage(cur, 0, 0, sm.width, sm.height);
      g.imageSmoothingEnabled = false; g.drawImage(sm, 0, 0, sm.width, sm.height, 0, 0, W, H);
    } else if (f.type === 'Flash') {
      g.drawImage(cur, 0, 0); g.globalCompositeOperation = 'source-atop'; g.globalAlpha = Math.max(0, Math.sin(local * Math.PI * 2 * 1.5)) ** 4 * a; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    } else if (f.type === 'Scanlines') {
      g.drawImage(cur, 0, 0); g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 0.3 * a; g.fillStyle = '#000'; for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 2);
    } else if (f.type === 'Duotone') {
      g.filter = 'grayscale(1) contrast(1.1)'; g.drawImage(cur, 0, 0); g.filter = 'none'; g.globalCompositeOperation = 'screen'; g.fillStyle = `rgba(255,70,170,${0.55 * a})`; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgba(80,110,255,${0.6 * a})`; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'destination-in'; g.drawImage(cur, 0, 0);
    } else continue;
    cur = out;
  }
  return cur;
}

/** Composite a layer with motion, blend mode and opacity. */
function place(ctx: OffscreenCanvasRenderingContext2D, p: Project, c: Clip, layer: CanvasImageSource, local: number, alpha: number) {
  const m = animMods(c, local);
  const cx = p.w / 2 + propAt(c, 'x', local) * p.w / 2, cy = p.h / 2 + propAt(c, 'y', local) * p.h / 2;
  ctx.save();
  ctx.globalAlpha = alpha * m.a;
  ctx.globalCompositeOperation = c.blend === 'normal' ? 'source-over' : (c.blend as GlobalCompositeOperation);
  if (m.blur > 0.1) ctx.filter = `blur(${m.blur}px)`;
  ctx.translate(cx + m.dx * p.w, cy + m.dy * p.h); ctx.rotate((m.rot * Math.PI) / 180); ctx.scale(m.s * m.sx, m.s); ctx.translate(-cx, -cy);
  ctx.drawImage(layer, 0, 0);
  ctx.restore();
}

export function renderFrame(target: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D, p: Project, pool: MediaPool, t: number) {
  const ctx = target as OffscreenCanvasRenderingContext2D;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.filter = 'none'; ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = p.bg; ctx.fillRect(0, 0, p.w, p.h);
  for (const c of activeClips(p, t)) {
    const alpha = clipAlpha(c, t); if (alpha <= 0) continue;
    const local = t - c.start;
    let layer = drawLayer(p, pool, c, t); if (!layer) continue;
    if (c.fx.length) layer = applyFx(p, c, layer, local);
    const tr = c.transitionIn;
    if (tr && tr.type !== 'None' && local < tr.dur) {
      const prev = p.clips.filter((o) => o.trackId === c.trackId && o.id !== c.id && Math.abs(clipEnd(o) - c.start) < 0.06)[0];
      const to = new OffscreenCanvas(p.w, p.h); to.getContext('2d')!.drawImage(layer, 0, 0);
      const from = prev ? drawLayer(p, pool, prev, clipEnd(prev) - 1e-3, 'layer2') : null;
      transitionBlend(ctx, p, tr.type, from, to, local / tr.dur, alpha);
    } else place(ctx, p, c, layer, local, alpha);
  }
}

/** Make video elements show the right frame for time t (also the outgoing clip of a transition). */
export async function prepareFrame(p: Project, pool: MediaPool, t: number) {
  const jobs: Promise<void>[] = [];
  const seek = (c: Clip, at: number) => { const v = pool.video(c); if (v) jobs.push(seekVideo(v, sourceTime(c, Math.min(Math.max(at - c.start, 0), c.dur - 1e-3)))); };
  for (const c of p.clips) {
    if (c.kind === 'image' && c.cutout && c.mediaId && t >= c.start && t < clipEnd(c)) { const im = pool.image(c.mediaId); if (im) jobs.push(ensureMask(pool, c, im, 0)); }
    if (c.kind !== 'video' || t < c.start - 1e-9 || t >= clipEnd(c)) continue;
    seek(c, t);
    const tr = c.transitionIn;
    if (tr && tr.type !== 'None' && t - c.start < tr.dur) {
      const prev = p.clips.find((o) => o.kind === 'video' && o.trackId === c.trackId && o.id !== c.id && Math.abs(clipEnd(o) - c.start) < 0.06);
      if (prev) seek(prev, clipEnd(prev) - 1e-3);
    }
  }
  await Promise.all(jobs);
  const cut = p.clips.filter((c) => c.kind === 'video' && c.cutout && t >= c.start && t < clipEnd(c));
  await Promise.all(cut.map((c) => { const v = pool.video(c); return v ? ensureMask(pool, c, v, Math.round(t * 1000)) : undefined; }));
}
