import { store } from '../state';
import { h } from './dom';
import { addDrawClip, replaceClip } from '../model/ops';
import { drawStrokes } from '../engine/render';
import type { Stroke } from '../model/types';

const TOOLS: [Stroke['kind'] | 'eraser', string, number][] = [['pen', 'Pencil', 0.004], ['brush', 'Brush', 0.012], ['marker', 'Marker', 0.01], ['highlighter', 'Highlighter', 0.014], ['eraser', 'Eraser', 0.02]];

export function drawTab(): HTMLElement {
  const strokes: Stroke[] = [];
  let tool = 0, color = '#ff3b6b', size = 1;
  const pad = h('canvas', { class: 'padc' }) as HTMLCanvasElement;
  const sizeSel = () => { const p = store.project, w = 300; pad.width = w; pad.height = Math.round((w * p.h) / p.w); pad.style.aspectRatio = `${p.w} / ${p.h}`; };
  const repaint = () => {
    const g = pad.getContext('2d')!; g.clearRect(0, 0, pad.width, pad.height); g.fillStyle = '#1e293b'; g.fillRect(0, 0, pad.width, pad.height);
    drawStrokes(g as unknown as OffscreenCanvasRenderingContext2D, { strokes }, pad.width, pad.height, 0);
  };
  sizeSel(); repaint();
  let cur: Stroke | null = null;
  const pt = (e: PointerEvent) => { const r = pad.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  const erase = (x: number, y: number) => { const r = TOOLS[4][2] * size * 2; for (let i = strokes.length - 1; i >= 0; i--) { const s = strokes[i]; for (let k = 0; k < s.pts.length; k += 2) if (Math.hypot((s.pts[k] - x) * pad.width, (s.pts[k + 1] - y) * pad.height) < r * pad.height + 3) { strokes.splice(i, 1); return; } } };
  pad.onpointerdown = (e) => { pad.setPointerCapture(e.pointerId); const [x, y] = pt(e); if (tool === 4) { erase(x, y); repaint(); return; } cur = { pts: [x, y], color, w: TOOLS[tool][2] * size, kind: TOOLS[tool][0] as Stroke['kind'] }; strokes.push(cur); repaint(); };
  pad.onpointermove = (e) => { const [x, y] = pt(e); if (tool === 4) { if (e.buttons) { erase(x, y); repaint(); } return; } if (!cur) return; cur.pts.push(x, y); repaint(); };
  pad.onpointerup = () => { cur = null; };
  const col = h('input', { type: 'color', value: color, oninput: (e: Event) => { color = (e.target as HTMLInputElement).value; } });
  const sz = h('input', { type: 'range', min: 0.4, max: 4, step: 0.1, value: 1, oninput: (e: Event) => { size = Number((e.target as HTMLInputElement).value); } });
  const rev = h('input', { type: 'checkbox' }) as HTMLInputElement, secs = h('input', { type: 'number', min: 1, max: 20, step: 0.5, value: 3 }) as HTMLInputElement;
  const tools = h('div', { class: 'chips' }, ...TOOLS.map(([, name], i) => h('button', { class: `chip ${i === tool ? 'on' : ''}`, onclick: (e: Event) => { tool = i; tools.querySelectorAll('.chip').forEach((q) => q.classList.remove('on')); (e.target as HTMLElement).classList.add('on'); } }, name)));
  const add = () => {
    if (!strokes.length) { store.say('Draw something first.'); return; }
    const dur = Math.max(2, (rev.checked ? Number(secs.value) : 0) + 2);
    const r = addDrawClip(store.project, { strokes: strokes.map((s) => ({ ...s })), reveal: rev.checked ? Number(secs.value) : 0 }, store.playhead, dur);
    store.commit(r.project); store.select(r.clip.id); strokes.length = 0; repaint();
  };
  void replaceClip;
  store.subscribe(() => { sizeSel(); repaint(); });
  return h('div', { class: 'panel' }, h('h4', {}, 'Draw on your video'), tools, h('label', { class: 'field' }, h('span', {}, 'Colour'), col), h('label', { class: 'field' }, h('span', {}, 'Size'), sz), pad,
    h('div', { class: 'row2' }, h('button', { class: 'btn', onclick: () => { strokes.pop(); repaint(); } }, 'Undo stroke'), h('button', { class: 'btn', onclick: () => { strokes.length = 0; repaint(); } }, 'Clear')),
    h('label', { class: 'check' }, rev, 'Draw it on over time'), h('label', { class: 'field' }, h('span', {}, 'Seconds'), secs),
    h('button', { class: 'btn primary big', onclick: add }, 'Add drawing to timeline'),
    h('p', { class: 'hint' }, 'The drawing becomes a layer you can move, scale, rotate, animate and keyframe like a sticker.'));
}
