import { icon } from './icons';
import { store } from '../state';
import { h, fmt } from './dom';
import { addTrack, clipsOn, deleteClips, duplicateClip, duration, moveClip, setStarts, snap, snapPoints, splitClip, trimClip, trackOf } from '../model/ops';
import { clipEnd } from '../model/time';
import type { Clip, Track } from '../model/types';

const LABEL_W = 112;
const ROW_H = (t: Track) => (t.kind === "video" || t.kind === "overlay" ? 54 : 34);
const COLORS: Record<string, string> = { video: 'var(--c-video)', image: 'var(--c-image)', audio: 'var(--c-audio)', music: 'var(--c-music)', text: 'var(--c-text)', sticker: 'var(--c-sticker)' };

export function buildTimeline(): HTMLElement {
  const root = h('div', { class: 'tl' });
  const bar = h('div', { class: 'tl-bar' });
  const scroll = h('div', { class: 'tl-scroll' });
  root.append(bar, scroll);

  const render = () => {
    const p = store.project, z = store.zoom, total = Math.max(duration(p) + 5, 20);
    const width = total * z;
    const ids = () => [...new Set([...(store.selected ? [store.selected] : []), ...store.multi])];
    const addLayer = h('select', { class: 'mini', title: 'Add a layer', onchange: (e: Event) => { const v = (e.target as HTMLSelectElement).value; (e.target as HTMLSelectElement).value = ''; if (v) store.commit(addTrack(store.project, v as never)); } },
      h('option', { value: '' }, 'Add layer'), ...(['overlay', 'video', 'text', 'sticker', 'audio', 'music'] as const).map((k) => h('option', { value: k }, k[0].toUpperCase() + k.slice(1))));
    const zoom = h('input', { type: 'range', class: 'zoom', min: 10, max: 600, step: 1, value: z, title: 'Zoom', oninput: (e: Event) => { store.zoom = Number((e.target as HTMLInputElement).value); store.emit(); } });
    bar.replaceChildren(
      h('span', { class: 'time', id: 'tl-time' }, `${fmt(store.playhead)} / ${fmt(duration(p))}`),
      tool('split', 'Split at playhead (S)', () => { const c = store.clip; if (c) store.commit(splitClip(store.project, c.id, store.playhead)); }),
      tool('copy', 'Duplicate (Ctrl+D)', () => { const c = store.clip; if (c) store.commit(duplicateClip(store.project, c.id)); }),
      tool('trash', 'Delete selected (Delete)', () => { const l = ids(); if (l.length) { store.multi.clear(); store.commit(deleteClips(store.project, l)); } }),
      h('span', { class: 'sep' }),
      h('button', { class: `tbtn tog ${store.snapOn ? 'on' : ''}`, title: 'Snap clips to edges, the playhead and markers', onclick: () => { store.snapOn = !store.snapOn; store.emit(); } }, 'Snap'),
      btn('Marker', 'Add a marker at the playhead (M)', () => store.commit({ ...p, markers: [...p.markers, store.playhead].sort((a, b) => a - b) })),
      addLayer, h('span', { class: 'sp' }),
      btn('Fit', 'Fit the whole timeline', () => { store.zoom = Math.max(10, (scroll.clientWidth - LABEL_W - 20) / Math.max(1, duration(p))); store.emit(); }),
      btn('−', 'Zoom out (-)', () => { store.zoom = Math.max(10, z / 1.4); store.emit(); }), zoom,
      btn('+', 'Zoom in', () => { store.zoom = Math.min(600, z * 1.4); store.emit(); }),
    );
    const ruler = h('div', { class: 'ruler', style: { width: `${width}px`, marginLeft: `${LABEL_W}px` } });
    const step = z > 200 ? 0.5 : z > 90 ? 1 : z > 40 ? 2 : z > 20 ? 5 : 10;
    for (let s = 0; s < total; s += step) ruler.append(h('div', { class: 'tick', style: { left: `${s * z}px` } }, h('span', {}, fmt(s).slice(0, 5))));
    for (const m of p.markers) ruler.append(h('div', { class: 'marker', style: { left: `${m * z}px` }, title: 'Marker' }));
    const scrub = (e: PointerEvent) => { const r = ruler.getBoundingClientRect(); store.seek((e.clientX - r.left) / z); };
    ruler.onpointerdown = (e) => { ruler.setPointerCapture(e.pointerId); scrub(e); ruler.onpointermove = scrub; };
    ruler.onpointerup = () => { ruler.onpointermove = null; };
    const rows = h('div', { class: 'rows' });
    for (const t of p.tracks) rows.append(trackRow(t, z, width));
    const head = h('div', { class: 'playhead', id: 'playhead', style: { left: `${LABEL_W + store.playhead * z}px` } });
    const old = scroll.scrollLeft, oldTop = scroll.scrollTop;
    scroll.replaceChildren(h('div', { class: 'tl-inner', style: { width: `${width + LABEL_W}px` } }, ruler, rows, head));
    scroll.scrollLeft = old; scroll.scrollTop = oldTop;
  };

  function trackRow(t: Track, z: number, width: number) {
    const row = h('div', { class: `row ${t.hidden ? 'off' : ''}`, 'data-track': t.id, style: { height: `${ROW_H(t)}px` } });
    const label = h('div', { class: 'row-label' },
      h('i', { class: `dot k-${t.kind}` }), h('span', { class: 'rn', title: 'Double-click to rename', ondblclick: (e: Event) => { const el = e.target as HTMLElement; el.contentEditable = 'true'; el.focus(); const done = () => { el.contentEditable = 'false'; const nm = (el.textContent ?? '').trim() || t.name; store.commit({ ...store.project, tracks: store.project.tracks.map((x) => (x.id === t.id ? { ...x, name: nm } : x)) }); }; el.onblur = done; el.onkeydown = (k) => { if (k.key === 'Enter') { k.preventDefault(); el.blur(); } }; } }, t.name),
      h('button', { title: 'Solo: hear only this track', class: t.solo ? 'on' : '', onclick: () => store.commit({ ...store.project, tracks: store.project.tracks.map((x) => (x.id === t.id ? { ...x, solo: !x.solo } : x)) }) }, 'S'),
      h('button', { title: t.kind === 'audio' || t.kind === 'music' ? 'Mute track' : 'Hide track', class: t.muted || t.hidden ? 'on' : '', onclick: () => store.commit({ ...store.project, tracks: store.project.tracks.map((x) => (x.id === t.id ? (t.kind === 'audio' || t.kind === 'music' ? { ...x, muted: !x.muted } : { ...x, hidden: !x.hidden }) : x)) }) }, t.kind === 'audio' || t.kind === 'music' ? icon('mute', 13) : icon('eye', 13)),
      h('button', { title: 'Lock track', class: t.locked ? 'on' : '', onclick: () => store.commit({ ...store.project, tracks: store.project.tracks.map((x) => (x.id === t.id ? { ...x, locked: !x.locked } : x)) }) }, icon('lock', 13)));
    const lane = h('div', { class: 'lane', style: { width: `${width}px` } });
    lane.onpointerdown = (e) => { if (e.target === lane) { store.select(null); } };
    for (const c of clipsOn(store.project, t.id)) lane.append(clipEl(c, t, z));
    row.append(label, lane);
    return row;
  }

  function clipEl(c: Clip, t: Track, z: number) {
    const m = store.project.media.find((x) => x.id === c.mediaId);
    const label = c.kind === 'text' ? c.text?.text ?? '' : c.kind === 'sticker' ? (c.emoji?.startsWith('svg:') ? c.emoji.slice(4) : c.emoji ?? '') : m?.name ?? c.kind;
    const el = h('div', { class: `clip ${c.kind} ${store.selected === c.id || store.multi.has(c.id) ? 'sel' : ''}`, 'data-id': c.id, style: { left: `${c.start * z}px`, width: `${Math.max(6, c.dur * z)}px`, background: COLORS[c.kind === 'audio' && t.kind === 'music' ? 'music' : c.kind] } });
    const cvs = h('canvas', { class: 'clip-art', width: Math.max(1, Math.round(c.dur * z)), height: 40 });
    el.append(cvs, h('span', { class: 'cl' }, `${c.reverse ? '◂◂ ' : ''}${c.freeze ? 'II ' : ''}${c.speed !== 1 || c.speedCurve ? '» ' : ''}${label}`), h('i', { class: 'h l' }), h('i', { class: 'h r' }));
    if (c.transitionIn && c.transitionIn.type !== 'None') el.append(h('b', { class: 'tr', title: c.transitionIn.type }, '⧓'));
    paintArt(c, cvs, z);
    el.onpointerdown = (e) => {
      if (t.locked) { store.select(c.id); return; }
      const target = e.target as HTMLElement; e.stopPropagation();
      if (e.shiftKey || e.ctrlKey || e.metaKey) { if (store.multi.has(c.id)) store.multi.delete(c.id); else { if (store.selected && store.selected !== c.id) store.multi.add(store.selected); store.multi.add(c.id); } store.select(c.id); return; }
      el.setPointerCapture(e.pointerId);
      if (!store.multi.has(c.id)) store.multi.clear();
      store.select(c.id);
      const mode = target.classList.contains('l') ? 'l' : target.classList.contains('r') ? 'r' : 'move';
      const x0 = e.clientX, start0 = c.start; let moved = false;
      store.begin();
      const group = store.multi.size > 1 && store.multi.has(c.id) ? Object.fromEntries([...store.multi].map((id) => [id, store.project.clips.find((q) => q.id === id)?.start ?? 0])) : null;
      const pts = store.snapOn ? snapPoints(store.project, c.id) : [];
      el.onpointermove = (ev) => {
        const dx = (ev.clientX - x0) / z; if (Math.abs(ev.clientX - x0) > 3) moved = true; if (!moved) return;
        const within = 8 / z;
        if (mode === 'move') {
          let s = start0 + dx; const a = snap(pts, s, within), b = snap(pts, s + c.dur, within) - c.dur;
          s = Math.abs(a - s) <= Math.abs(b - s) && a !== s ? a : b !== s - 0 && Math.abs(b - s) < within ? b : s;
          const under = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.row') as HTMLElement | null;
          const tr = under?.dataset.track;
          if (group) store.live(setStarts(store.project, Object.fromEntries(Object.entries(group).map(([id, v]) => [id, v + (s - start0)]))));
          else store.live(moveClip(store.project, c.id, s, tr && trackOf(store.project, tr) ? tr : undefined));
        } else if (mode === 'l') store.live(trimClip(store.project, c.id, 'start', snap(pts, start0 + dx, within)));
        else store.live(trimClip(store.project, c.id, 'end', snap(pts, start0 + c.dur + dx, within)));
        render();
      };
      el.onpointerup = () => { el.onpointermove = null; store.end(); if (!moved) store.seek(Math.max(c.start, Math.min(store.playhead, clipEnd(c)))); };
    };
    return el;
  }

  function paintArt(c: Clip, cvs: HTMLCanvasElement, z: number) {
    const g = cvs.getContext('2d')!;
    if ((c.kind === 'audio' || c.kind === 'video') && c.mediaId) {
      const pk = store.pool.waveform(c.mediaId);
      if (pk) {
        g.fillStyle = 'rgba(255,255,255,.55)'; const w = cvs.width, hh = c.kind === 'audio' ? 40 : 14, base = 40;
        for (let x = 0; x < w; x += 2) { const i = Math.floor(((c.in + (x / z) * c.speed) / (store.pool.cachedAudio(c.mediaId)?.duration || 1)) * pk.length); const v = pk[Math.min(pk.length - 1, Math.max(0, i))] ?? 0; const bh = Math.max(1, v * hh * 1.6); g.fillRect(x, c.kind === 'audio' ? (40 - bh) / 2 : base - bh, 1.5, bh); }
      }
    }
    if ((c.kind === 'video' || c.kind === 'image') && c.mediaId) {
      store.pool.thumbnails(c.mediaId).then((th) => {
        if (!th.length || !cvs.isConnected) return;
        g.globalAlpha = 0.55; const w = cvs.width, tw = 64 * (th[0].width / th[0].height);
        for (let x = 0, i = 0; x < w; x += tw, i++) g.drawImage(th[Math.min(th.length - 1, Math.floor((x / w) * th.length))], x, 0, tw, 40);
        g.globalAlpha = 1;
      }).catch(() => undefined);
    }
  }

  // pinch with two fingers to zoom
  let z0 = 0, d0 = 0;
  const fingersXY = new Map<number, { x: number; y: number }>();
  const dist = () => { const v = [...fingersXY.values()]; return Math.hypot(v[1].x - v[0].x, v[1].y - v[0].y) || 1; };
  scroll.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch') return; fingersXY.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (fingersXY.size === 2) { z0 = store.zoom; d0 = dist(); } });
  scroll.addEventListener('pointermove', (e) => { if (!fingersXY.has(e.pointerId)) return; fingersXY.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (fingersXY.size === 2) { store.zoom = Math.min(600, Math.max(10, z0 * (dist() / d0))); store.emit(); } });
  const up = (e: PointerEvent) => { fingersXY.delete(e.pointerId); };
  scroll.addEventListener('pointerup', up); scroll.addEventListener('pointercancel', up);
  const unsub = store.subscribe(render);
  store.onTick(() => {
    const ph = root.querySelector('#playhead') as HTMLElement | null, z = store.zoom;
    if (ph) ph.style.left = `${LABEL_W + store.playhead * z}px`;
    const tt = root.querySelector('#tl-time'); if (tt) tt.textContent = `${fmt(store.playhead)} / ${fmt(duration(store.project))}`;
    if (store.playing) { const x = LABEL_W + store.playhead * z; if (x > scroll.scrollLeft + scroll.clientWidth - 40 || x < scroll.scrollLeft + LABEL_W) scroll.scrollLeft = x - LABEL_W - 40; }
  });
  void unsub;
  scroll.addEventListener('wheel', (e) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); store.zoom = Math.min(600, Math.max(10, store.zoom * (e.deltaY < 0 ? 1.15 : 0.87))); store.emit(); } }, { passive: false });
  let gz0 = 1; scroll.addEventListener('gesturestart', () => { gz0 = store.zoom; }); scroll.addEventListener('gesturechange', (e) => { store.zoom = Math.min(600, Math.max(10, gz0 * (e as unknown as { scale: number }).scale)); store.emit(); });
  render();
  return root;
}
const tool = (ic: string, title: string, f: () => void) => h('button', { class: 'tbtn', title, onclick: f }, icon(ic, 16));
const btn = (t: string, title: string, f: () => void) => h('button', { class: 'tbtn', title, onclick: f }, t);
