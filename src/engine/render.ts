import { applyLut } from './lut';
import type { Clip, Project, TextStyle } from '../model/types';
import { clipEnd } from '../model/time';
import { propAt, sourceTime } from '../model/time';
import { ILLUSTRATIONS } from '../model/presets';
import { animMods } from './anim';
import { applyGrade, isGrade } from './grade';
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
    default: {
      const poly = (pts: number[][]) => pts.forEach(([a, b], i) => (i ? p.lineTo(x + a * w, y + b * h) : p.moveTo(x + a * w, y + b * h)));
      const reg = (n: number, rot = -Math.PI / 2) => Array.from({ length: n }, (_, i) => [0.5 + 0.5 * Math.cos(rot + (2 * Math.PI * i) / n), 0.5 + 0.5 * Math.sin(rot + (2 * Math.PI * i) / n)]);
      const star = (n: number, k: number) => Array.from({ length: n * 2 }, (_, i) => { const a = -Math.PI / 2 + (Math.PI * i) / n, r = i % 2 ? k : 1; return [0.5 + 0.5 * r * Math.cos(a), 0.5 + 0.5 * r * Math.sin(a)]; });
      switch (shape) {
        case 'oval': p.ellipse(cx, cy, w / 2, h * 0.35, 0, 0, Math.PI * 2); return p;
        case 'right triangle': poly([[0, 0], [1, 1], [0, 1]]); break;
        case 'pentagon': poly(reg(5)); break;
        case 'octagon': poly(reg(8, Math.PI / 8)); break;
        case 'star 6': poly(star(6, 0.55)); break;
        case 'burst': poly(star(12, 0.78)); break;
        case 'crescent': p.arc(cx, cy, Math.min(w, h) / 2, 0.5, Math.PI * 2 - 0.5); p.arc(cx + w * 0.18, cy, Math.min(w, h) * 0.4, Math.PI * 2 - 0.9, 0.9, true); break;
        case 'cross': poly([[0.35, 0], [0.65, 0], [0.65, 0.35], [1, 0.35], [1, 0.65], [0.65, 0.65], [0.65, 1], [0.35, 1], [0.35, 0.65], [0, 0.65], [0, 0.35], [0.35, 0.35]]); break;
        case 'plus': poly([[0.4, 0], [0.6, 0], [0.6, 0.4], [1, 0.4], [1, 0.6], [0.6, 0.6], [0.6, 1], [0.4, 1], [0.4, 0.6], [0, 0.6], [0, 0.4], [0.4, 0.4]]); break;
        case 'arrow right': poly([[0, 0.3], [0.6, 0.3], [0.6, 0], [1, 0.5], [0.6, 1], [0.6, 0.7], [0, 0.7]]); break;
        case 'arrow up': poly([[0.3, 1], [0.3, 0.4], [0, 0.4], [0.5, 0], [1, 0.4], [0.7, 0.4], [0.7, 1]]); break;
        case 'chevron': poly([[0, 0], [0.6, 0], [1, 0.5], [0.6, 1], [0, 1], [0.4, 0.5]]); break;
        case 'parallelogram': poly([[0.2, 0], [1, 0], [0.8, 1], [0, 1]]); break;
        case 'trapezoid': poly([[0.2, 0], [0.8, 0], [1, 1], [0, 1]]); break;
        case 'speech bubble': p.roundRect(x, y, w, h * 0.78, Math.min(w, h) * 0.15); poly([[0.2, 0.76], [0.3, 1], [0.45, 0.76]]); break;
        case 'badge': poly(star(16, 0.88)); break;
        case 'ribbon': poly([[0, 0.15], [1, 0.15], [0.9, 0.5], [1, 0.85], [0, 0.85], [0.1, 0.5]]); break;
        case 'ticket': poly([[0, 0.05], [1, 0.05], [1, 0.4], [0.94, 0.5], [1, 0.6], [1, 0.95], [0, 0.95], [0, 0.6], [0.06, 0.5], [0, 0.4]]); break;
        case 'frame': p.rect(x, y, w, h); p.rect(x + w * 0.08, y + h * 0.08, w * 0.84, h * 0.84); return p;
        default: p.rect(x, y, w, h); return p;
      }
      p.closePath();
    }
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
  const sc = propAt(c, 'scale', local) * (c.stab ? 1.1 : 1);
  let sdx = 0, sdy = 0;
  if (c.stab) { const f = Math.max(0, Math.min(c.stab.dx.length - 1, (sourceTime(c, local) - c.stab.t0) * c.stab.fps)), i = Math.floor(f), j = Math.min(c.stab.dx.length - 1, i + 1), k = f - i; sdx = (c.stab.dx[i] + (c.stab.dx[j] - c.stab.dx[i]) * k) * p.w; sdy = (c.stab.dy[i] + (c.stab.dy[j] - c.stab.dy[i]) * k) * p.h; }
  ctx.save();
  ctx.translate(p.w / 2 + propAt(c, 'x', local) * p.w / 2 + sdx, p.h / 2 + propAt(c, 'y', local) * p.h / 2 + sdy);
  ctx.rotate((propAt(c, 'rotation', local) * Math.PI) / 180);
  ctx.scale(sc * (c.flipX ? -1 : 1), sc * (c.flipY ? -1 : 1));
  const dw = cw * k, dh = ch * k, path = c.shape === 'rect' ? null : shapePath(c.shape, -dw / 2, -dh / 2, dw, dh, c.radius);
  if (c.shadow) { ctx.save(); ctx.shadowColor = c.shadow.color; ctx.shadowBlur = c.shadow.blur * p.h * 0.05; ctx.shadowOffsetX = c.shadow.x * p.w * 0.05; ctx.shadowOffsetY = c.shadow.y * p.h * 0.05; ctx.fillStyle = '#000'; ctx.fill(path ?? shapePath('rect', -dw / 2, -dh / 2, dw, dh, 0)); ctx.restore(); }
  if (path) ctx.clip(path, c.shape === 'frame' ? 'evenodd' : 'nonzero');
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
  let ox = 0, oy = 0, ps = 1, alpha = 1, wipe = 1, spacingBoost = 0, rotAdd = 0, flipY = 1, shown = s.upper ? s.text.toUpperCase() : s.text;
  if (a === 'fade') alpha = inP * outP;
  else if (a === 'pop') ps = easeOutBack(inP);
  else if (a === 'zoom') { ps = 0.4 + 0.6 * inP; alpha = inP; }
  else if (a === 'slide up') { oy = (1 - inP) * fs * 2; alpha = inP; }
  else if (a === 'slide down') { oy = -(1 - inP) * fs * 2; alpha = inP; }
  else if (a === 'slide left') { ox = (1 - inP) * p.w * 0.3; alpha = inP; }
  else if (a === 'bounce') oy = -Math.abs(Math.sin(Math.min(local, 1) * Math.PI * 3)) * fs * 0.6 * (1 - Math.min(local, 1));
  else if (a === 'typewriter') shown = shown.slice(0, Math.ceil(shown.length * Math.min(1, local / Math.max(0.3, Math.min(c.dur * 0.7, s.text.length * 0.06)))));
  else if (a === 'blur in') { ctx.filter = `blur(${(1 - inP) * 12}px)`; alpha = inP; }
  else if (a === 'letter by letter') shown = shown.slice(0, Math.ceil(shown.length * Math.min(1, local / Math.max(0.4, Math.min(c.dur * 0.7, shown.length * 0.07)))));
  else if (a === 'word by word') { const ws = shown.split(/(\s+)/), nW = ws.filter((q) => q.trim()).length, k = Math.ceil(nW * Math.min(1, local / Math.max(0.4, Math.min(c.dur * 0.7, nW * 0.35)))); let n = 0; shown = ws.filter((q) => (q.trim() ? ++n <= k : n <= k)).join('').trimEnd(); }
  else if (a === 'line by line') { const ls = shown.split('\n'), k = Math.ceil(ls.length * Math.min(1, local / Math.max(0.4, Math.min(c.dur * 0.7, ls.length * 0.6)))); shown = ls.slice(0, k).join('\n'); }
  else if (a === 'wipe reveal') wipe = Math.min(1, local / 0.7);
  else if (a === 'expand') { alpha = inP; spacingBoost = (1 - inP) * 0.5; }
  else if (a === 'rotate in') { rotAdd = -(1 - inP) * 90; alpha = inP; }
  else if (a === 'elastic') { ps = Math.max(0.01, 1 - Math.pow(2, -9 * Math.min(1, local / 0.9)) * Math.cos(Math.min(1, local / 0.9) * Math.PI * 4.5)); alpha = Math.min(1, local * 8); }
  else if (a === 'glitch') { ox = local < 0.6 ? Math.sin(local * 90) * fs * 0.25 * (1 - local / 0.6) : 0; alpha = local < 0.12 ? 0.4 : 1; }
  else if (a === 'flip') flipY = Math.max(0.001, inP);
  ctx.globalAlpha = alpha;
  ctx.translate(p.w / 2 + propAt(c, 'x', local) * p.w / 2 + ox, p.h / 2 + propAt(c, 'y', local) * p.h / 2 + oy);
  ctx.rotate(((propAt(c, 'rotation', local) + rotAdd) * Math.PI) / 180);
  ctx.scale(sc * ps, sc * ps * flipY);
  ctx.font = `${s.italic ? 'italic ' : ''}${s.bold ? '700 ' : '400 '}${fs}px ${s.font}`;
  if (s.spacing || spacingBoost) (ctx as unknown as { letterSpacing: string }).letterSpacing = `${((s.spacing ?? 0) + spacingBoost) * fs}px`;
  if (wipe < 1) { ctx.beginPath(); ctx.rect(-p.w * 0.5, -p.h, p.w * (wipe), p.h * 2); ctx.clip(); }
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
    if (s.curve) { drawArc(ctx, w, y, s); return; }
    if (s.stroke && s.strokeW) { ctx.lineWidth = s.strokeW * p.h * 2; ctx.strokeStyle = s.stroke; ctx.lineJoin = 'round'; ctx.strokeText(w, xAnchor, y); }
    if (s.color2) { const gr = ctx.createLinearGradient(0, y - lh / 2, 0, y + lh / 2); gr.addColorStop(0, s.color); gr.addColorStop(1, s.color2); ctx.fillStyle = gr; } else ctx.fillStyle = s.color;
    ctx.fillText(w, xAnchor, y);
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
/** Draws one line of text bent along an arc: |curve| 1 is a half circle, positive arches up. */
function drawArc(ctx: OffscreenCanvasRenderingContext2D, line: string, y: number, s: TextStyle) {
  const k = Math.max(-1, Math.min(1, s.curve ?? 0)), total = ctx.measureText(line).width; if (!total) return;
  const R = total / (Math.PI * Math.abs(k)), dir = k > 0 ? 1 : -1; let at = 0;
  ctx.textAlign = 'center';
  for (const ch of line) {
    const w = ctx.measureText(ch).width, mid = at + w / 2 - total / 2, ang = mid / R; at += w;
    ctx.save(); ctx.translate(Math.sin(ang) * R, y + dir * (R - Math.cos(ang) * R)); ctx.rotate(dir * ang);
    if (s.stroke && s.strokeW) { ctx.lineWidth = s.strokeW * ctx.canvas.height * 2; ctx.strokeStyle = s.stroke; ctx.lineJoin = 'round'; ctx.strokeText(ch, 0, 0); }
    ctx.fillStyle = s.color; ctx.fillText(ch, 0, 0); ctx.restore();
  }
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

export function drawStrokes(ctx: OffscreenCanvasRenderingContext2D, d: import('../model/types').Drawing, W: number, H: number, local: number) {
  const total = d.strokes.reduce((n, s) => n + s.pts.length / 2, 0) || 1, shown = d.reveal ? Math.min(1, local / d.reveal) * total : total;
  let used = 0;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const s of d.strokes) {
    const n = s.pts.length / 2, take = Math.min(n, Math.max(0, Math.ceil(shown - used))); used += n; if (take < 1) continue;
    ctx.save(); ctx.strokeStyle = s.color; ctx.fillStyle = s.color; ctx.lineWidth = s.w * H * (s.kind === 'marker' ? 1.6 : s.kind === 'highlighter' ? 3 : 1);
    if (s.kind === 'highlighter') { ctx.globalAlpha = 0.35; ctx.lineCap = 'butt'; } else if (s.kind === 'brush') { ctx.shadowColor = s.color; ctx.shadowBlur = s.w * H * 0.8; }
    ctx.beginPath(); ctx.moveTo(s.pts[0] * W, s.pts[1] * H);
    if (take === 1) ctx.lineTo(s.pts[0] * W + 0.1, s.pts[1] * H);
    for (let i = 1; i < take - 1; i++) { const x = s.pts[i * 2] * W, y = s.pts[i * 2 + 1] * H, nx = (s.pts[i * 2] + s.pts[i * 2 + 2]) / 2 * W, ny = (s.pts[i * 2 + 1] + s.pts[i * 2 + 3]) / 2 * H; ctx.quadraticCurveTo(x, y, nx, ny); }
    if (take > 1) ctx.lineTo(s.pts[(take - 1) * 2] * W, s.pts[(take - 1) * 2 + 1] * H);
    ctx.stroke(); ctx.restore();
  }
}

function drawSticker(ctx: OffscreenCanvasRenderingContext2D, c: Clip, p: Project, local: number) {
  if (c.draw) {
    ctx.save(); ctx.translate(p.w / 2 + propAt(c, 'x', local) * p.w / 2, p.h / 2 + propAt(c, 'y', local) * p.h / 2); ctx.rotate((propAt(c, 'rotation', local) * Math.PI) / 180);
    const k = propAt(c, 'scale', local); ctx.scale(k * (c.flipX ? -1 : 1), k * (c.flipY ? -1 : 1)); ctx.translate(-p.w / 2, -p.h / 2);
    drawStrokes(ctx, c.draw, p.w, p.h, local); ctx.restore(); return;
  }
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
    if (isGrade(c.grade)) { const img = ctx.getImageData(0, 0, p.w, p.h); applyGrade(img, c.grade!); ctx.putImageData(img, 0, 0); }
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

function transitionBlend(ctx: OffscreenCanvasRenderingContext2D, p: Project, type: string, from: CanvasImageSource | null, to: CanvasImageSource, pr: number, alpha: number, color?: string) {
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
  } else if (ty === 'dip to black' || ty === 'dip to white' || ty === 'dip to colour' || ty === 'flash') {
    const col = ty === 'dip to colour' ? color || '#7c3aed' : ty === 'dip to black' ? '#000' : color || '#fff';
    const src = pr < 0.5 && from ? from : to; draw(src);
    const a = ty === 'flash' ? 1 - Math.abs(pr - 0.5) * 2 : 1 - Math.abs(pr - 0.5) * 2; ctx.globalAlpha = alpha * a * (ty === 'flash' ? 0.9 : 1); ctx.fillStyle = col; ctx.fillRect(0, 0, W, H);
  } else if (ty === 'glitch') {
    if (from && pr < 0.5) draw(from); else draw(to);
    for (let i = 0; i < 6; i++) { const y = ((Math.sin(pr * 40 + i * 7) + 1) / 2) * H, h = H * 0.05, off = (Math.sin(pr * 90 + i) * W) * 0.05 * (1 - Math.abs(pr - 0.5) * 2); ctx.drawImage(pr < 0.5 && from ? from : to, 0, y, W, h, off, y, W, h); }
  } else if (ty === 'cross zoom') { if (from) { ctx.filter = `blur(${e * 14}px)`; draw(from, 0, 0, 1 + e * 0.8, 1 - e); } ctx.filter = `blur(${(1 - e) * 14}px)`; draw(to, 0, 0, 1.8 - 0.8 * e, e); ctx.filter = 'none';
  } else if (ty === 'whip pan') { if (from) { ctx.filter = `blur(${Math.sin(pr * Math.PI) * 30}px)`; draw(from, -W * e * 1.2, 0, 1, 1 - e); } ctx.filter = `blur(${Math.sin(pr * Math.PI) * 30}px)`; draw(to, W * (1 - e) * 1.2, 0, 1, e); ctx.filter = 'none';
  } else if (ty === 'flip') { const src = pr < 0.5 && from ? from : to, k = Math.abs(Math.cos(pr * Math.PI)); ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(Math.max(0.001, k), 1); ctx.drawImage(src, -W / 2, -H / 2); ctx.restore();
  } else if (ty === 'cube') { if (from) { ctx.save(); ctx.translate(W / 2 - W * e, H / 2); ctx.scale(Math.max(0.01, 1 - e * 0.5), 1 - e * 0.15); ctx.drawImage(from, -W / 2, -H / 2); ctx.restore(); } ctx.save(); ctx.translate(W / 2 + W * (1 - e), H / 2); ctx.scale(Math.max(0.01, 0.5 + e * 0.5), 0.85 + e * 0.15); ctx.drawImage(to, -W / 2, -H / 2); ctx.restore();
  } else if (ty === 'page turn') { if (from) draw(from); ctx.save(); ctx.beginPath(); ctx.rect(W * (1 - e), 0, W * e + 1, H); ctx.clip(); draw(to); ctx.restore(); const gr = ctx.createLinearGradient(W * (1 - e) - 40, 0, W * (1 - e) + 20, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.35)'); ctx.fillStyle = gr; ctx.fillRect(W * (1 - e) - 40, 0, 60, H);
  } else if (ty === 'film burn' || ty === 'light leak') { const src = pr < 0.5 && from ? from : to; draw(src); const a = Math.sin(pr * Math.PI), gr = ctx.createRadialGradient(W * (0.2 + 0.6 * pr), H * 0.3, 0, W * (0.2 + 0.6 * pr), H * 0.3, W); gr.addColorStop(0, `rgba(255,200,80,${a})`); gr.addColorStop(0.5, `rgba(255,70,40,${a * 0.7})`); gr.addColorStop(1, 'rgba(255,70,40,0)'); ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
  } else if (ty === 'ripple') { const src = pr < 0.5 && from ? from : to; for (let y = 0; y < H; y += 4) ctx.drawImage(src, 0, y, W, 4, Math.sin(y * 0.06 + pr * 20) * W * 0.04 * Math.sin(pr * Math.PI), y, W, 4);
  } else if (ty === 'shake') { const src = pr < 0.5 && from ? from : to; draw(src, Math.sin(pr * 80) * W * 0.04 * Math.sin(pr * Math.PI), Math.cos(pr * 70) * H * 0.02 * Math.sin(pr * Math.PI));
  } else if (ty === 'luma fade') { if (from) draw(from); ctx.filter = `contrast(${1 + (1 - pr) * 2}) brightness(${0.6 + pr * 0.4})`; draw(to, 0, 0, 1, e); ctx.filter = 'none';
  } else if (ty === 'mosaic' || ty === 'radial blur') { const src = pr < 0.5 && from ? from : to, lvl = Math.max(2, Math.round((1 - Math.abs(pr - 0.5) * 2) * 40)); if (ty === 'mosaic') { const sm = new OffscreenCanvas(Math.max(1, Math.floor(W / lvl)), Math.max(1, Math.floor(H / lvl))); sm.getContext('2d')!.drawImage(src, 0, 0, sm.width, sm.height); ctx.imageSmoothingEnabled = true; ctx.drawImage(sm, 0, 0, W, H); } else { draw(src); ctx.globalAlpha = alpha * 0.2; for (let i = 1; i <= 6; i++) draw(src, 0, 0, 1 + i * 0.03 * Math.sin(pr * Math.PI)); }
  } else if (['barn doors', 'iris', 'diagonal wipe', 'clock wipe', 'checkerboard', 'blinds', 'heart'].includes(ty)) {
    if (from) draw(from);
    ctx.save(); ctx.beginPath();
    if (ty === 'barn doors') { ctx.rect(W / 2 - (W / 2) * e, 0, W * e, H); }
    else if (ty === 'iris') { const r = (Math.hypot(W, H) / 2) * e; ctx.moveTo(W / 2, H / 2 - r); ctx.lineTo(W / 2 + r, H / 2); ctx.lineTo(W / 2, H / 2 + r); ctx.lineTo(W / 2 - r, H / 2); ctx.closePath(); }
    else if (ty === 'diagonal wipe') { const k = (W + H) * e; ctx.moveTo(0, 0); ctx.lineTo(Math.min(W, k), 0); ctx.lineTo(Math.min(W, k), Math.max(0, k - W)); ctx.lineTo(0, Math.min(H, k)); ctx.lineTo(0, 0); ctx.moveTo(0, 0); ctx.lineTo(k, 0); ctx.lineTo(0, k); }
    else if (ty === 'clock wipe') { ctx.moveTo(W / 2, H / 2); ctx.arc(W / 2, H / 2, Math.hypot(W, H), -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * e); ctx.closePath(); }
    else if (ty === 'checkerboard') { const n = 8, cw = W / n, ch = H / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const d = ((i + j) % 2 ? 0.5 : 0) + (i / n) * 0.25, k = Math.min(1, Math.max(0, (e - d * 0.5) / 0.5)); ctx.rect(i * cw + (cw * (1 - k)) / 2, j * ch + (ch * (1 - k)) / 2, cw * k, ch * k); } }
    else if (ty === 'blinds') { const n = 10, bh = H / n; for (let i = 0; i < n; i++) ctx.rect(0, i * bh, W, bh * e); }
    else { const r = (Math.hypot(W, H) / 2) * e * 0.6; ctx.moveTo(W / 2, H / 2 + r); ctx.bezierCurveTo(W / 2 - r * 1.6, H / 2 - r * 0.2, W / 2 - r * 0.6, H / 2 - r * 1.4, W / 2, H / 2 - r * 0.5); ctx.bezierCurveTo(W / 2 + r * 0.6, H / 2 - r * 1.4, W / 2 + r * 1.6, H / 2 - r * 0.2, W / 2, H / 2 + r); }
    ctx.clip('nonzero'); draw(to); ctx.restore();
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
    } else if (f.type === 'Blur') { g.filter = `blur(${a * W * 0.012}px)`; g.drawImage(cur, 0, 0);
    } else if (f.type === 'Sharpen') { g.drawImage(cur, 0, 0); g.globalCompositeOperation = 'overlay'; g.globalAlpha = 0.6 * a; g.filter = 'contrast(1.6) saturate(0)'; g.drawImage(cur, 0, 0);
    } else if (f.type === 'Vignette') { g.drawImage(cur, 0, 0); g.globalCompositeOperation = 'source-atop'; const gr = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.hypot(W, H) * 0.55); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, `rgba(0,0,0,${0.9 * a})`); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    } else if (f.type === 'Invert') { g.filter = `invert(${a})`; g.drawImage(cur, 0, 0);
    } else if (f.type === 'Posterize') { g.drawImage(cur, 0, 0); const im = g.getImageData(0, 0, W, H), d = im.data, lv = Math.max(2, Math.round(10 - a * 7)), st = 255 / (lv - 1); for (let i = 0; i < d.length; i += 4) { d[i] = Math.round(d[i] / st) * st; d[i + 1] = Math.round(d[i + 1] / st) * st; d[i + 2] = Math.round(d[i + 2] / st) * st; } g.putImageData(im, 0, 0);
    } else if (f.type === 'Halftone') { const cell = Math.max(6, Math.round(W / (60 - a * 30))), sm = scratch(Math.ceil(W / cell), Math.ceil(H / cell), 'fxht'), sg = sm.getContext('2d')!; sg.clearRect(0, 0, sm.width, sm.height); sg.drawImage(cur, 0, 0, sm.width, sm.height); const d = sg.getImageData(0, 0, sm.width, sm.height).data; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over'; for (let y = 0; y < sm.height; y++) for (let x = 0; x < sm.width; x++) { const i = (y * sm.width + x) * 4, l = (d[i] + d[i + 1] + d[i + 2]) / 765, r = (1 - l) * cell * 0.7; g.fillStyle = `rgb(${d[i]},${d[i + 1]},${d[i + 2]})`; g.beginPath(); g.arc((x + 0.5) * cell, (y + 0.5) * cell, Math.max(0.5, cell * 0.2 + r * 0.5), 0, Math.PI * 2); g.fill(); } g.globalCompositeOperation = 'destination-in'; g.drawImage(cur, 0, 0);
    } else if (f.type === 'Chromatic edge') { const o = W * 0.006 * a; g.globalCompositeOperation = 'lighter'; g.filter = 'url(#none)'; g.filter = 'none'; g.globalAlpha = 0.5; g.drawImage(cur, -o, 0); g.drawImage(cur, o, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.globalAlpha = 0.6; g.drawImage(cur, 0, 0);
    } else if (f.type === 'Light leak') { g.drawImage(cur, 0, 0); g.globalCompositeOperation = 'screen'; const x = W * (0.5 + 0.5 * Math.sin(local * 0.7)), gr = g.createRadialGradient(x, H * 0.2, 0, x, H * 0.2, W * 0.7); gr.addColorStop(0, `rgba(255,150,60,${0.8 * a})`); gr.addColorStop(0.5, `rgba(255,60,120,${0.35 * a})`); gr.addColorStop(1, 'rgba(255,60,120,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    } else if (f.type === 'Bloom') { g.drawImage(cur, 0, 0); g.globalCompositeOperation = 'screen'; g.filter = `blur(${W * 0.03}px) brightness(1.5) contrast(1.2)`; g.globalAlpha = 0.8 * a; g.drawImage(cur, 0, 0);
    } else if (f.type === 'Lens flare') { g.drawImage(cur, 0, 0); g.globalCompositeOperation = 'screen'; const x = W * (0.3 + 0.4 * Math.sin(local * 0.5)), y = H * 0.25; for (const [k, r, al] of [[0, 0.25, 0.9], [0.4, 0.08, 0.5], [0.8, 0.12, 0.35], [-0.3, 0.05, 0.4]] as number[][]) { const px = x + (W / 2 - x) * k, py = y + (H / 2 - y) * k, gr = g.createRadialGradient(px, py, 0, px, py, W * r); gr.addColorStop(0, `rgba(255,240,200,${al * a})`); gr.addColorStop(1, 'rgba(255,200,120,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
    } else if (f.type === 'Zoom blur') { g.drawImage(cur, 0, 0); g.globalAlpha = 0.18; for (let i = 1; i <= 6; i++) { const k = 1 + i * 0.012 * a * 3; g.drawImage(cur, (W - W * k) / 2, (H - H * k) / 2, W * k, H * k); } 
    } else if (f.type === 'Wave' || f.type === 'Ripple') { const sl = 4, amp = W * 0.012 * a; for (let y = 0; y < H; y += sl) g.drawImage(cur, 0, y, W, sl, Math.sin(y * (f.type === 'Wave' ? 0.02 : 0.05) + local * 4) * amp, y, W, sl);
    } else if (f.type === 'Kaleidoscope') { for (let i = 0; i < 4; i++) { g.save(); g.translate(W / 2, H / 2); g.rotate((i * Math.PI) / 2); g.beginPath(); g.moveTo(0, 0); g.lineTo(W, -H); g.lineTo(W, H); g.closePath(); g.clip(); g.scale(i % 2 ? -1 : 1, 1); g.translate(-W / 2, -H / 2); g.drawImage(cur, 0, 0); g.restore(); } if (a < 0.99) { g.globalAlpha = 1 - a; g.drawImage(cur, 0, 0); }
    } else if (f.type === 'Mirror vertical') { g.drawImage(cur, 0, 0); g.save(); g.translate(0, H); g.scale(1, -1); g.drawImage(cur, 0, 0, W, H / 2, 0, 0, W, H / 2); g.restore();
    } else if (f.type === 'Tilt shift') { g.drawImage(cur, 0, 0); const bl = scratch(W, H, 'fxts'), bg = bl.getContext('2d')!; bg.clearRect(0, 0, W, H); bg.filter = `blur(${W * 0.01 * (0.5 + a)}px)`; bg.drawImage(cur, 0, 0); bg.filter = 'none'; bg.globalCompositeOperation = 'destination-in'; const gr = bg.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.3, 'rgba(0,0,0,0)'); gr.addColorStop(0.7, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,1)'); bg.fillStyle = gr; bg.fillRect(0, 0, W, H); bg.globalCompositeOperation = 'source-over'; g.drawImage(bl, 0, 0);
    } else if (f.type === 'Old film') { g.filter = `sepia(${0.7 * a}) contrast(1.1)`; g.drawImage(cur, 0, 0); g.filter = 'none'; g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 0.25 * a; g.fillStyle = '#fff'; if (Math.sin(local * 31) > 0.5) g.fillRect(((local * 913) % 1) * W, 0, 2, H); g.globalAlpha = 0.12 * a * (0.5 + Math.random()); g.fillRect(0, 0, W, H); g.globalAlpha = 1; const gr = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.hypot(W, H) * 0.55); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.6)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    } else if (f.type === 'Edge glow') { g.filter = 'grayscale(1) contrast(4) invert(1)'; g.drawImage(cur, 0, 0); g.filter = 'none'; g.globalCompositeOperation = 'multiply'; g.fillStyle = '#18f0ff'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'screen'; g.globalAlpha = 1 - 0.5 * a; g.drawImage(cur, 0, 0);
    } else if (f.type === 'Emboss') { g.filter = 'grayscale(1)'; g.drawImage(cur, 0, 0); g.filter = 'none'; g.globalCompositeOperation = 'difference'; g.globalAlpha = a; g.drawImage(cur, W * 0.003, H * 0.003); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 0.25; g.filter = 'brightness(3)'; g.drawImage(out, 0, 0);
    } else if (f.type === 'Sketch') { g.filter = 'grayscale(1) contrast(2.2) brightness(1.1)'; g.drawImage(cur, 0, 0); g.filter = 'none'; g.globalCompositeOperation = 'color-dodge'; g.filter = `invert(1) blur(${W * 0.004}px)`; g.drawImage(cur, 0, 0);
    } else if (f.type === 'Cartoon') { g.filter = `saturate(${1 + a}) contrast(1.3)`; g.drawImage(cur, 0, 0); g.filter = 'none'; const im = g.getImageData(0, 0, W, H), d = im.data, st = 255 / 5; for (let i = 0; i < d.length; i += 4) { d[i] = Math.round(d[i] / st) * st; d[i + 1] = Math.round(d[i + 1] / st) * st; d[i + 2] = Math.round(d[i + 2] / st) * st; } g.putImageData(im, 0, 0);
    } else if (f.type === 'Snow' || f.type === 'Rain' || f.type === 'Dust') { g.drawImage(cur, 0, 0); g.globalCompositeOperation = 'source-over'; const n = Math.round(60 + 200 * a); for (let i = 0; i < n; i++) { const sd = i * 91.7, x = ((Math.sin(sd) * 0.5 + 0.5) * W + (f.type === 'Rain' ? local * 40 : Math.sin(local + sd) * 20)) % W, sp = f.type === 'Rain' ? 1.6 : f.type === 'Snow' ? 0.18 : 0.04, y = (((Math.cos(sd * 1.3) * 0.5 + 0.5) + local * sp) % 1) * H; if (f.type === 'Rain') { g.strokeStyle = 'rgba(200,220,255,0.55)'; g.lineWidth = Math.max(1, W * 0.0015); g.beginPath(); g.moveTo(x, y); g.lineTo(x - 6, y + H * 0.03); g.stroke(); } else { g.fillStyle = f.type === 'Snow' ? 'rgba(255,255,255,0.85)' : 'rgba(255,240,200,0.4)'; g.beginPath(); g.arc(x, y, W * (f.type === 'Snow' ? 0.004 : 0.0022) * (0.5 + (i % 3) * 0.4), 0, Math.PI * 2); g.fill(); } }
    } else if (f.type === 'Stutter') { const fr = Math.floor(local * 8) / 8, off = Math.sin(fr * 40) * W * 0.03 * a; g.drawImage(cur, off, 0);
    } else continue;
    cur = out;
  }
  return cur;
}

/** Draw `img` (size w x h) into the four-corner quad q (8 numbers) using a triangle mesh. */
function drawQuad(ctx: OffscreenCanvasRenderingContext2D, img: CanvasImageSource, w: number, h: number, q: number[], n = 10) {
  const pt = (u: number, v: number) => [(1 - v) * ((1 - u) * q[0] + u * q[2]) + v * ((1 - u) * q[6] + u * q[4]), (1 - v) * ((1 - u) * q[1] + u * q[3]) + v * ((1 - u) * q[7] + u * q[5])];
  const tri = (s: number[][], d: number[][]) => {
    const [[x0, y0], [x1, y1], [x2, y2]] = s, [[u0, v0], [u1, v1], [u2, v2]] = d, den = x0 * (y1 - y2) + x1 * (y2 - y0) + x2 * (y0 - y1); if (!den) return;
    const a = (u0 * (y1 - y2) + u1 * (y2 - y0) + u2 * (y0 - y1)) / den, b = (v0 * (y1 - y2) + v1 * (y2 - y0) + v2 * (y0 - y1)) / den, c = (u0 * (x2 - x1) + u1 * (x0 - x2) + u2 * (x1 - x0)) / den, dd = (v0 * (x2 - x1) + v1 * (x0 - x2) + v2 * (x1 - x0)) / den;
    const e = (u0 * (x1 * y2 - x2 * y1) + u1 * (x2 * y0 - x0 * y2) + u2 * (x0 * y1 - x1 * y0)) / den, f = (v0 * (x1 * y2 - x2 * y1) + v1 * (x2 * y0 - x0 * y2) + v2 * (x0 * y1 - x1 * y0)) / den;
    ctx.save(); ctx.beginPath(); ctx.moveTo(u0, v0); ctx.lineTo(u1, v1); ctx.lineTo(u2, v2); ctx.closePath(); ctx.clip(); ctx.transform(a, b, c, dd, e, f); ctx.drawImage(img, 0, 0); ctx.restore();
  };
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const s = [[i / n * w, j / n * h], [(i + 1) / n * w, j / n * h], [(i + 1) / n * w, (j + 1) / n * h], [i / n * w, (j + 1) / n * h]];
    const d = [pt(i / n, j / n), pt((i + 1) / n, j / n), pt((i + 1) / n, (j + 1) / n), pt(i / n, (j + 1) / n)];
    // expand each destination triangle slightly to hide seams
    tri([s[0], s[1], s[2]], [d[0], d[1], d[2]]); tri([s[0], s[2], s[3]], [d[0], d[2], d[3]]);
  }
}

/** Composite a layer with motion, blend mode and opacity. */
function place(ctx: OffscreenCanvasRenderingContext2D, p: Project, c: Clip, layer: CanvasImageSource, local: number, alpha: number) {
  const m = animMods(c, local);
  const cx = p.w / 2 + propAt(c, 'x', local) * p.w / 2, cy = p.h / 2 + propAt(c, 'y', local) * p.h / 2;
  ctx.save();
  ctx.globalAlpha = alpha * m.a;
  ctx.globalCompositeOperation = c.blend === 'normal' ? 'source-over' : (c.blend as GlobalCompositeOperation);
  const fl = [m.blur > 0.1 ? `blur(${m.blur}px)` : '', Math.abs(m.br - 1) > 0.01 ? `brightness(${Math.max(0, m.br)})` : '', Math.abs(m.hue) > 0.5 ? `hue-rotate(${m.hue}deg)` : ''].filter(Boolean).join(' ');
  if (fl) ctx.filter = fl;
  ctx.translate(cx + m.dx * p.w, cy + m.dy * p.h); const ax = (c.anchorX ?? 0) * p.w / 2, ay = (c.anchorY ?? 0) * p.h / 2; ctx.translate(ax, ay); ctx.rotate((m.rot * Math.PI) / 180); ctx.transform(1, c.skewY ?? 0, m.sk + (c.skewX ?? 0), 1, 0, 0); ctx.scale(m.s * m.sx, m.s * m.sy); ctx.translate(-ax, -ay); ctx.translate(-cx, -cy);
  if (c.glow && c.glow.amount > 0) { ctx.shadowColor = c.glow.color; ctx.shadowBlur = c.glow.amount * p.h * 0.03; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0; }
  if (m.wx < 1 || m.wy < 1 || m.circ < 1) { ctx.beginPath(); if (m.circ < 1) ctx.arc(cx, cy, Math.hypot(p.w, p.h) / 2 * m.circ, 0, Math.PI * 2); else ctx.rect(0, 0, p.w * m.wx, p.h * m.wy); ctx.clip(); }
  if (c.corners?.some((v) => v) || c.tiltX || c.tiltY) {
    const W = p.w, H = p.h, k = c.corners ?? [], tx = (c.tiltX ?? 0) * 0.3, ty = (c.tiltY ?? 0) * 0.3;
    const q = [tx * W + (k[0] ?? 0) * W, ty * H + (k[1] ?? 0) * H, W - tx * W + (k[2] ?? 0) * W, -ty * H + (k[3] ?? 0) * H, W - tx * W + (k[4] ?? 0) * W, H + ty * H + (k[5] ?? 0) * H, tx * W + (k[6] ?? 0) * W, H - ty * H + (k[7] ?? 0) * H];
    // positive tiltX narrows the top edge, positive tiltY narrows the left edge
    q[0] = Math.max(0, tx) * W + (k[0] ?? 0) * W; q[2] = W - Math.max(0, tx) * W + (k[2] ?? 0) * W; q[4] = W + Math.min(0, tx) * W + (k[4] ?? 0) * W; q[6] = -Math.min(0, tx) * W + (k[6] ?? 0) * W;
    q[1] = Math.max(0, ty) * H + (k[1] ?? 0) * H; q[7] = H - Math.max(0, ty) * H + (k[7] ?? 0) * H; q[3] = -Math.min(0, ty) * H + (k[3] ?? 0) * H; q[5] = H + Math.min(0, ty) * H + (k[5] ?? 0) * H;
    drawQuad(ctx, layer, W, H, q);
  } else ctx.drawImage(layer, 0, 0);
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
      transitionBlend(ctx, p, tr.type, from, to, tr.soft ? (() => { const x = local / tr.dur; return x + (x * x * (3 - 2 * x) - x) * tr.soft; })() : local / tr.dur, alpha, tr.color);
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
