import { store } from '../state';
import { h, fmt, download } from './dom';
import { icon } from './icons';
import { activeClips, prepareFrame, renderFrame } from '../engine/render';
import { replaceClip, duration } from '../model/ops';
import { propAt, setKeyframe } from '../model/time';
import { pickFiles } from './dom';
import type { Clip } from '../model/types';

/** Rough bounding box of a clip in project pixels (centre and half-size). */
function box(c: Clip, local: number) {
  const p = store.project, sc = propAt(c, 'scale', local);
  const cx = p.w / 2 + propAt(c, 'x', local) * p.w / 2, cy = p.h / 2 + propAt(c, 'y', local) * p.h / 2;
  if (c.kind === 'sticker' && c.draw) return { cx, cy, hw: (p.w / 2) * sc, hh: (p.h / 2) * sc };
  if (c.kind === 'sticker') { const s = p.h * 0.18 * sc; return { cx, cy, hw: s / 2, hh: s / 2 }; }
  if (c.kind === 'text' && c.text) {
    const m = new OffscreenCanvas(1, 1).getContext('2d')!; const fs = c.text.size * p.h; m.font = `${c.text.bold ? '700 ' : ''}${fs}px ${c.text.font}`;
    const lines = c.text.text.split('\n'); const w = Math.min(p.w * 0.9, Math.max(...lines.map((l) => m.measureText(l).width))) * sc;
    return { cx, cy, hw: w / 2 + fs * 0.2, hh: (lines.length * fs * 1.25 * sc) / 2 + fs * 0.1 };
  }
  const med = store.project.media.find((x) => x.id === c.mediaId); if (!med) return { cx, cy, hw: p.w / 2, hh: p.h / 2 };
  const cw = med.w * (1 - c.crop.l - c.crop.r), ch = med.h * (1 - c.crop.t - c.crop.b);
  const k = c.fit === 'cover' ? Math.max(p.w / cw, p.h / ch) : Math.min(p.w / cw, p.h / ch);
  return { cx, cy, hw: (cw * k * sc) / 2, hh: (ch * k * sc) / 2 };
}

export function buildPreview(): HTMLElement {
  const canvas = h('canvas', { class: 'screen' });
  store.canvas = canvas;
  const overlay = h('div', { class: 'overlay' });
  const guides = h('div', { class: 'guides' });
  const stage = h('div', { class: 'stage' }, canvas, guides, overlay);
  const empty = h('div', { class: 'stage-empty' }, h('b', {}, 'Start your video'), h('span', {}, 'Drop videos, photos or music here, or pick them from your device.'),
    h('button', { class: 'btn primary', onclick: async () => { const f = await pickFiles('video/*,image/*,audio/*'); if (f.length) store.importFiles(f); } }, 'Import media'));
  const wrap = h('div', { class: 'stage-wrap' }, stage, empty);
  const time = h('span', { class: 'time' });

  let pz = 1; // preview zoom, 1 to 4; the picture scrolls inside its box when bigger
  const fit = () => {
    const p = store.project, W = wrap.clientWidth - 16, H = wrap.clientHeight - 16; if (W <= 0 || H <= 0) return;
    const k = Math.min(W / p.w, H / p.h) * pz; wrap.style.overflow = pz > 1 ? 'auto' : 'hidden'; stage.style.width = `${p.w * k}px`; stage.style.height = `${p.h * k}px`;
  };
  new ResizeObserver(fit).observe(wrap);
  const zoomTo = (z: number) => { pz = Math.min(4, Math.max(1, z)); fit(); drawOverlay(); };
  wrap.addEventListener('wheel', (e) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoomTo(pz * (e.deltaY < 0 ? 1.1 : 0.91)); } }, { passive: false });
  let g0 = 1; wrap.addEventListener('gesturestart', () => { g0 = pz; }); wrap.addEventListener('gesturechange', (e) => zoomTo(g0 * (e as unknown as { scale: number }).scale));
  addEventListener('meecut-fit', () => zoomTo(1));

  const drawOverlay = () => {
    const p = store.project, c = store.clip, k = stage.clientWidth / p.w;
    overlay.replaceChildren();
    if (!c || c.kind === 'audio') return;
    const t = store.playhead, local = t - c.start;
    if (local < 0 || local > c.dur) return;
    const b = box(c, local);
    const sel = h('div', { class: 'sel-box', style: { left: `${(b.cx - b.hw) * k}px`, top: `${(b.cy - b.hh) * k}px`, width: `${b.hw * 2 * k}px`, height: `${b.hh * 2 * k}px`, transform: `rotate(${propAt(c, 'rotation', local)}deg)` } }, h('i', { class: 'corner' }));
    overlay.append(sel);
    for (const m of c.masks) {
      const el = h('div', { class: `mask-box ${m.type}`, style: { left: `${m.x * p.w * k}px`, top: `${m.y * p.h * k}px`, width: `${m.w * p.w * k}px`, height: `${m.h * p.h * k}px` } }, h('span', {}, m.type), h('i', { class: 'corner' }));
      el.onpointerdown = (e) => {
        e.stopPropagation(); el.setPointerCapture(e.pointerId); store.begin();
        const x0 = e.clientX, y0 = e.clientY, resize = (e.target as HTMLElement).classList.contains('corner'), o = { ...m };
        el.onpointermove = (ev) => {
          const dx = (ev.clientX - x0) / k / p.w, dy = (ev.clientY - y0) / k / p.h;
          const nm = resize ? { ...o, w: Math.max(0.03, o.w + dx), h: Math.max(0.03, o.h + dy) } : { ...o, x: o.x + dx, y: o.y + dy };
          const cc = store.clip!; store.live(replaceClip(store.project, { ...cc, masks: cc.masks.map((q) => (q.id === m.id ? nm : q)) })); drawOverlay();
        };
        el.onpointerup = () => { el.onpointermove = null; store.end(); };
      };
      overlay.append(el);
    }
    const corner = sel.querySelector('.corner') as HTMLElement;
    corner.style.pointerEvents = 'auto';
    corner.onpointerdown = (e) => {
      e.stopPropagation(); corner.setPointerCapture(e.pointerId); store.begin();
      const cc = store.clip!, s0 = propAt(cc, 'scale', local), d0 = Math.hypot(e.clientX - (stage.getBoundingClientRect().left + b.cx * k), e.clientY - (stage.getBoundingClientRect().top + b.cy * k));
      corner.onpointermove = (ev) => {
        const d = Math.hypot(ev.clientX - (stage.getBoundingClientRect().left + b.cx * k), ev.clientY - (stage.getBoundingClientRect().top + b.cy * k));
        const s = Math.max(0.05, s0 * (d / (d0 || 1))), x = store.clip!;
        store.live(replaceClip(store.project, x.keyframes.scale?.length ? setKeyframe(x, 'scale', local, s) : { ...x, scale: s }));
      };
      corner.onpointerup = () => { corner.onpointermove = null; store.end(); };
    };
  };

  // two fingers on the picture: pinch to resize, twist to rotate the selected clip
  const fingers = new Map<number, { x: number; y: number }>();
  let pinch: { d0: number; a0: number; s0: number; r0: number; local: number } | null = null;
  const span = () => { const [a, b] = [...fingers.values()]; return { d: Math.hypot(b.x - a.x, b.y - a.y) || 1, a: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI }; };
  stage.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return; fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const c = store.clip; if (fingers.size === 2 && c && c.kind !== 'audio') { const local = Math.max(0, Math.min(c.dur, store.playhead - c.start)), sp = span(); store.begin(); pinch = { d0: sp.d, a0: sp.a, s0: propAt(c, 'scale', local), r0: propAt(c, 'rotation', local), local }; }
  });
  stage.addEventListener('pointermove', (e) => {
    if (!fingers.has(e.pointerId)) return; fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!pinch || fingers.size < 2) return; const c = store.clip; if (!c) return; const sp = span();
    let n = c; const sc = Math.max(0.05, pinch.s0 * (sp.d / pinch.d0)), rot = pinch.r0 + (sp.a - pinch.a0);
    n = n.keyframes.scale?.length ? setKeyframe(n, 'scale', pinch.local, sc) : { ...n, scale: sc };
    n = n.keyframes.rotation?.length ? setKeyframe(n, 'rotation', pinch.local, rot) : { ...n, rotation: rot };
    store.live(replaceClip(store.project, n)); drawOverlay();
  });
  const lift = (e: PointerEvent) => { if (!fingers.delete(e.pointerId)) return; if (pinch && fingers.size < 2) { pinch = null; store.end(); } };
  stage.addEventListener('pointerup', lift); stage.addEventListener('pointercancel', lift);

  stage.onpointerdown = (e) => {
    if (pinch || fingers.size > 1) return;
    const p = store.project, r = stage.getBoundingClientRect(), k = r.width / p.w;
    const px = (e.clientX - r.left) / k, py = (e.clientY - r.top) / k, t = store.playhead;
    const hit = activeClips(p, t).filter((c) => { const b = box(c, t - c.start); return Math.abs(px - b.cx) <= b.hw && Math.abs(py - b.cy) <= b.hh; }).pop();
    if (!hit) { store.select(null); return; }
    if (store.selected !== hit.id) store.select(hit.id);
    if (store.project.tracks.find((q) => q.id === hit.trackId)?.locked) return;
    stage.setPointerCapture(e.pointerId); store.begin();
    const x0 = e.clientX, y0 = e.clientY, local = t - hit.start, ox = propAt(hit, 'x', local), oy = propAt(hit, 'y', local);
    stage.onpointermove = (ev) => {
      if (pinch) return;
      const c = store.clip!, nx = ox + ((ev.clientX - x0) / k / p.w) * 2, ny = oy + ((ev.clientY - y0) / k / p.h) * 2;
      let n = c;
      for (const [key, v] of [['x', nx], ['y', ny]] as const) n = c.keyframes[key]?.length ? setKeyframe(n, key, local, v) : { ...n, [key]: v };
      store.live(replaceClip(store.project, n)); drawOverlay();
    };
    stage.onpointerup = () => { stage.onpointermove = null; store.end(); };
  };

  const saveFrame = async () => {
    const p = store.project, cv = new OffscreenCanvas(p.w, p.h); await prepareFrame(p, store.pool, store.playhead); renderFrame(cv.getContext('2d')!, p, store.pool, store.playhead);
    download(await cv.convertToBlob({ type: 'image/png' }), `${p.name}-${store.playhead.toFixed(2)}s.png`);
  };
  const playBtn = h('button', { class: 'play', title: 'Play or pause (Space)', onclick: () => store.toggle() }, '▶');
  const transport = h('div', { class: 'transport' },
    h('button', { class: 'tbtn', title: 'Go to start', onclick: () => store.seek(0) }, '⏮'),
    h('button', { class: 'tbtn', title: 'Back one frame (←)', onclick: () => store.seek(store.playhead - 1 / store.project.fps) }, '◀|'),
    playBtn,
    h('button', { class: 'tbtn', title: 'Forward one frame (→)', onclick: () => store.seek(store.playhead + 1 / store.project.fps) }, '|▶'),
    h('button', { class: 'tbtn', title: 'Go to end', onclick: () => store.seek(duration(store.project)) }, '⏭'),
    time,
    h('button', { class: 'tbtn', title: 'Save this frame as a picture', onclick: saveFrame }, icon('photo', 16)),
    h('select', { class: 'tsel', title: 'Guides', onchange: (e: Event) => { guides.className = `guides ${(e.target as HTMLSelectElement).value}`; } }, ...[['', 'No guides'], ['thirds', 'Rule of thirds'], ['grid', 'Grid'], ['safe', 'Safe margins'], ['center', 'Centre cross'], ['all', 'All guides']].map(([v, l]) => h('option', { value: v }, l))),
    h('select', { class: 'tsel', title: 'Preview speed (export is unaffected)', onchange: (e: Event) => { const was = store.playing; if (was) store.pause(); store.rate = Number((e.target as HTMLSelectElement).value); if (was) void store.play(); } }, ...[0.25, 0.5, 1, 1.5, 2].map((v) => h('option', { value: String(v), selected: v === 1 }, `${v}x`))),
    h('button', { class: 'tbtn', title: 'Full screen preview', onclick: () => { void (stage.requestFullscreen?.() ?? Promise.resolve()); } }, '⛶'),
    h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: (e: Event) => { store.loop = (e.target as HTMLInputElement).checked; } }), 'Loop'));
  const update = () => { time.textContent = `${fmt(store.playhead)} / ${fmt(duration(store.project))}`; playBtn.textContent = store.playing ? '⏸' : '▶'; };
  store.subscribe(() => { fit(); update(); drawOverlay(); empty.style.display = store.project.clips.length ? 'none' : 'flex'; });
  store.onTick(() => { update(); if (!store.playing) drawOverlay(); else overlay.replaceChildren(); });
  update();
  return h('div', { class: 'preview' }, wrap, transport);
}
