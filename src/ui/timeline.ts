import { store } from '../state';
import { h, fmt } from './dom';
import { addTrack, clipsOn, duration, moveClip, snap, snapPoints, trimClip, trackOf } from '../model/ops';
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
    bar.replaceChildren(
      h('span', { class: 'time', id: 'tl-time' }, `${fmt(store.playhead)} / ${fmt(duration(p))}`),
      btn('−', 'Zoom out (-)', () => { store.zoom = Math.max(10, z / 1.4); store.emit(); }),
      btn('+', 'Zoom in', () => { store.zoom = Math.min(600, z * 1.4); store.emit(); }),
      btn('Fit', 'Fit the whole timeline', () => { store.zoom = Math.max(10, (scroll.clientWidth - LABEL_W - 20) / Math.max(1, duration(p))); store.emit(); }),
      btn('Add track', 'Add a layer', () => { const k = prompt('Layer type: video, overlay, text, sticker, audio, music', 'overlay') as never; if (k && ['video', 'overlay', 'text', 'sticker', 'audio', 'music'].includes(k)) store.commit(addTrack(p, k)); }),
      btn('Marker', 'Add a beat marker at the playhead (M)', () => store.commit({ ...p, markers: [...p.markers, store.playhead].sort((a, b) => a - b) })),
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
      h('i', { class: `dot k-${t.kind}` }), h('span', { class: 'rn' }, t.name),
      h('button', { title: t.kind === 'audio' || t.kind === 'music' ? 'Mute track' : 'Hide track', class: t.muted || t.hidden ? 'on' : '', onclick: () => store.commit({ ...store.project, tracks: store.project.tracks.map((x) => (x.id === t.id ? (t.kind === 'audio' || t.kind === 'music' ? { ...x, muted: !x.muted } : { ...x, hidden: !x.hidden }) : x)) }) }, t.kind === 'audio' || t.kind === 'music' ? '🔇' : '👁'),
      h('button', { title: 'Lock track', class: t.locked ? 'on' : '', onclick: () => store.commit({ ...store.project, tracks: store.project.tracks.map((x) => (x.id === t.id ? { ...x, locked: !x.locked } : x)) }) }, '🔒'));
    const lane = h('div', { class: 'lane', style: { width: `${width}px` } });
    lane.onpointerdown = (e) => { if (e.target === lane) { store.select(null); } };
    for (const c of clipsOn(store.project, t.id)) lane.append(clipEl(c, t, z));
    row.append(label, lane);
    return row;
  }

  function clipEl(c: Clip, t: Track, z: number) {
    const m = store.project.media.find((x) => x.id === c.mediaId);
    const label = c.kind === 'text' ? c.text?.text ?? '' : c.kind === 'sticker' ? (c.emoji?.startsWith('svg:') ? c.emoji.slice(4) : c.emoji ?? '') : m?.name ?? c.kind;
    const el = h('div', { class: `clip ${c.kind} ${store.selected === c.id ? 'sel' : ''}`, 'data-id': c.id, style: { left: `${c.start * z}px`, width: `${Math.max(6, c.dur * z)}px`, background: COLORS[c.kind === 'audio' && t.kind === 'music' ? 'music' : c.kind] } });
    const cvs = h('canvas', { class: 'clip-art', width: Math.max(1, Math.round(c.dur * z)), height: 40 });
    el.append(cvs, h('span', { class: 'cl' }, `${c.reverse ? '⏪ ' : ''}${c.freeze ? '❄ ' : ''}${c.speed !== 1 || c.speedCurve ? '⚡ ' : ''}${label}`), h('i', { class: 'h l' }), h('i', { class: 'h r' }));
    if (c.transitionIn && c.transitionIn.type !== 'None') el.append(h('b', { class: 'tr', title: c.transitionIn.type }, '⧓'));
    paintArt(c, cvs, z);
    el.onpointerdown = (e) => {
      if (t.locked) { store.select(c.id); return; }
      const target = e.target as HTMLElement; e.stopPropagation(); el.setPointerCapture(e.pointerId);
      store.select(c.id);
      const mode = target.classList.contains('l') ? 'l' : target.classList.contains('r') ? 'r' : 'move';
      const x0 = e.clientX, start0 = c.start; let moved = false;
      store.begin();
      const pts = snapPoints(store.project, c.id);
      el.onpointermove = (ev) => {
        const dx = (ev.clientX - x0) / z; if (Math.abs(ev.clientX - x0) > 3) moved = true; if (!moved) return;
        const within = 8 / z;
        if (mode === 'move') {
          let s = start0 + dx; const a = snap(pts, s, within), b = snap(pts, s + c.dur, within) - c.dur;
          s = Math.abs(a - s) <= Math.abs(b - s) && a !== s ? a : b !== s - 0 && Math.abs(b - s) < within ? b : s;
          const under = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.row') as HTMLElement | null;
          const tr = under?.dataset.track;
          store.live(moveClip(store.project, c.id, s, tr && trackOf(store.project, tr) ? tr : undefined));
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

  const unsub = store.subscribe(render);
  store.onTick(() => {
    const ph = root.querySelector('#playhead') as HTMLElement | null, z = store.zoom;
    if (ph) ph.style.left = `${LABEL_W + store.playhead * z}px`;
    const tt = root.querySelector('#tl-time'); if (tt) tt.textContent = `${fmt(store.playhead)} / ${fmt(duration(store.project))}`;
    if (store.playing) { const x = LABEL_W + store.playhead * z; if (x > scroll.scrollLeft + scroll.clientWidth - 40 || x < scroll.scrollLeft + LABEL_W) scroll.scrollLeft = x - LABEL_W - 40; }
  });
  void unsub;
  scroll.addEventListener('wheel', (e) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); store.zoom = Math.min(600, Math.max(10, store.zoom * (e.deltaY < 0 ? 1.15 : 0.87))); store.emit(); } }, { passive: false });
  render();
  return root;
}
const btn = (t: string, title: string, f: () => void) => h('button', { class: 'tbtn', title, onclick: f }, t);
