import { store } from '../state';
import { h, pickFiles } from './dom';
import { addStickerClip, addTextClip, applyLayout, blendClips, joinClips, getClip, LAYOUTS, replaceClip, setClipProps } from '../model/ops';
import { EMOJI, ILLUSTRATIONS, BLENDS, LOOKS, TEXT_PRESETS, TRANSITIONS } from '../model/presets';
import type { Blend, Clip, TextStyle } from '../model/types';
import { filterCss } from '../engine/render';

import { drawTab } from './draw';
export interface Tab { id: string; icon: string; label: string; build: () => HTMLElement }

function mediaTab(): HTMLElement {
  const grid = h('div', { class: 'media-grid' });
  const draw = () => {
    const p = store.project;
    grid.replaceChildren(...(p.media.length ? p.media.map((m) => {
      const th = h('canvas', { width: 96, height: 64 });
      store.pool.thumbnails(m.id, 1).then((t) => { if (t[0]) { const g = th.getContext('2d')!; g.fillStyle = '#111'; g.fillRect(0, 0, 96, 64); const k = Math.min(96 / t[0].width, 64 / t[0].height); g.drawImage(t[0], (96 - t[0].width * k) / 2, (64 - t[0].height * k) / 2, t[0].width * k, t[0].height * k); } }).catch(() => undefined);
      const card = h('div', { class: 'media', title: 'Click to add at the playhead', onclick: () => store.addToTimeline(m) }, m.kind === 'audio' ? h('div', { class: 'aud' }, '♪') : th, h('span', {}, m.name), h('small', {}, m.kind === 'image' ? 'photo' : `${m.dur.toFixed(1)}s`));
      return card;
    }) : [h('p', { class: 'hint' }, 'Nothing here yet. Import videos, photos or audio, or drop files anywhere.')]));
  };
  draw(); store.subscribe(draw);
  return h('div', { class: 'panel' },
    h('button', { class: 'btn primary big', onclick: async () => { const f = await pickFiles('video/*,image/*,audio/*'); if (f.length) store.importFiles(f); } }, '+ Import media'),
    h('p', { class: 'hint' }, 'Everything stays on your device. Click an item to place it at the playhead.'), grid);
}

function textTab(): HTMLElement {
  const add = (patch: Record<string, unknown> = {}, text = 'Your text') => {
    const r = addTextClip(store.project, text, store.playhead);
    const clip = { ...r.clip, text: { ...r.clip.text!, ...patch } as TextStyle };
    store.commit(replaceClip(r.project, clip)); store.select(clip.id);
  };
  return h('div', { class: 'panel' }, h('button', { class: 'btn primary big', onclick: () => add() }, '+ Add text'),
    h('p', { class: 'hint' }, 'Styles'), h('div', { class: 'grid2' }, ...TEXT_PRESETS.map((t) => h('button', { class: 'tile text-tile', onclick: () => add(t.patch, t.name) }, h('span', { style: { color: String(t.patch.color ?? '#fff'), fontWeight: t.patch.bold ? '800' : '400', fontFamily: String(t.patch.font ?? 'inherit'), textShadow: t.patch.stroke ? `0 0 2px ${t.patch.stroke}, 0 0 2px ${t.patch.stroke}` : 'none', background: String(t.patch.bg ?? '') } }, t.name)))));
}

function stickerTab(): HTMLElement {
  const root = h('div', { class: 'panel' });
  const put = (e: string) => { const r = addStickerClip(store.project, e, store.playhead); store.commit(r.project); store.select(r.clip.id); };
  const search = h('input', { placeholder: 'Filter by category, for example Hearts', class: 'search' });
  const body = h('div', {});
  const draw = () => {
    const q = search.value.toLowerCase();
    body.replaceChildren(
      !q || 'illustrations'.includes(q) ? h('div', {}, h('h4', {}, 'Illustrations'), h('div', { class: 'emoji-grid' }, ...Object.entries(ILLUSTRATIONS).map(([n, il]) => h('button', { class: 'em', title: n, onclick: () => put(`svg:${n}`) }, svg(il))))) : null as never,
      ...Object.entries(EMOJI).filter(([c]) => !q || c.toLowerCase().includes(q) || 'illustrations'.includes(q) === false && false).map(([c, list]) => h('div', {}, h('h4', {}, c), h('div', { class: 'emoji-grid' }, ...list.map((e) => h('button', { class: 'em', onclick: () => put(e) }, e))))));
  };
  search.oninput = draw; draw();
  root.append(search, body); return root;
}
const svg = (il: { d: string; fill: string; stroke?: string }) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', il.d); p.setAttribute('fill', il.fill); if (il.stroke) { p.setAttribute('stroke', il.stroke); p.setAttribute('stroke-width', '1.2'); } s.append(p); return s as unknown as HTMLElement; };

function filterTab(): HTMLElement {
  const apply = (name: string, all: boolean) => {
    const base = { brightness: 1, contrast: 1, saturation: 1, hue: 0, blur: 0, sepia: 0, gray: 0, temperature: 0, vignette: 0 };
    const targets = all ? store.project.clips.filter((c) => c.kind === 'video' || c.kind === 'image') : store.clip ? [store.clip] : [];
    if (!targets.length) { store.say(all ? 'Add a video or photo first.' : 'Select a clip first, or use Apply to all.'); return; }
    let p = store.project;
    for (const c of targets) p = replaceClip(p, { ...c, filter: { ...base, ...LOOKS[name], preset: name === 'Original' ? '' : name } });
    store.commit(p);
  };
  const all = h('input', { type: 'checkbox' });
  return h('div', { class: 'panel' }, h('label', { class: 'check' }, all, 'Apply to every clip'),
    h('div', { class: 'grid3' }, ...Object.keys(LOOKS).map((n) => {
      const fake = { filter: { brightness: 1, contrast: 1, saturation: 1, hue: 0, blur: 0, sepia: 0, gray: 0, temperature: 0, vignette: 0, ...LOOKS[n] } } as unknown as Clip;
      return h('button', { class: 'tile look', onclick: () => apply(n, all.checked) }, h('div', { class: 'swatch', style: { filter: filterCss(fake) } }), n);
    })));
}

function transitionTab(): HTMLElement {
  const apply = (type: string, all: boolean) => {
    const vids = store.project.clips.filter((c) => c.kind === 'video' || c.kind === 'image');
    const t = (c: Clip) => ({ ...c, transitionIn: type === 'None' ? undefined : { type, dur: c.transitionIn?.dur ?? 0.6 } });
    if (all) { let p = store.project; for (const c of vids) p = replaceClip(p, t(c)); store.commit(p); return; }
    const c = store.clip; if (!c || !(c.kind === 'video' || c.kind === 'image')) { store.say('Select a video or photo clip. The transition plays at its start.'); return; }
    store.commit(replaceClip(store.project, t(c)));
  };
  const all = h('input', { type: 'checkbox' });
  return h('div', { class: 'panel' }, h('p', { class: 'hint' }, 'Select a clip, then pick how it comes in. Clips should touch the one before it.'), h('label', { class: 'check' }, all, 'Apply to every clip'),
    h('div', { class: 'grid3' }, ...TRANSITIONS.map((t) => h('button', { class: 'tile', onclick: () => apply(t, all.checked) }, t))));
}

function layoutTab(): HTMLElement {
  const go = (name: string) => {
    const t = store.playhead, p = store.project;
    const vis = p.clips.filter((c) => (c.kind === 'video' || c.kind === 'image') && t >= c.start && t < c.start + c.dur);
    if (vis.length < 2) { store.say('Put two or more videos or photos on different layers at the playhead first. Drop one above the other with the Add track button.'); return; }
    // base-most track first so the first cell gets the main video
    const order = [...p.tracks].reverse().flatMap((tr) => vis.filter((c) => c.trackId === tr.id));
    store.commit(applyLayout(p, order.map((c) => c.id), name));
  };
  return h('div', { class: 'panel' }, h('p', { class: 'hint' }, 'Stack two or more clips on separate layers at the same time, then choose how they share the screen.'),
    h('div', { class: 'grid2' }, ...Object.entries(LAYOUTS).map(([n, l]) => h('button', { class: 'tile layout', onclick: () => go(n) }, h('div', { class: 'lay' }, ...l.cells.map((c) => h('i', { style: { left: `${c.x * 100}%`, top: `${c.y * 100}%`, width: `${c.w * 100}%`, height: `${c.h * 100}%` } }))), n))));
}

function mergeTab(): HTMLElement {
  const pair = () => {
    const a = store.clip; if (!a || (a.kind !== 'video' && a.kind !== 'image')) { store.say('Select the first video on the timeline.'); return null; }
    const b = store.project.clips.filter((c) => (c.kind === 'video' || c.kind === 'image') && c.id !== a.id && c.start >= a.start).sort((x, y) => x.start - y.start)[0];
    if (!b) { store.say('Add a second video after the selected one first.'); return null; }
    return { a, b };
  };
  const tr = h('select', {}, ...TRANSITIONS.filter((t) => t !== 'None').map((t) => h('option', { value: t }, t))), dur = h('input', { type: 'range', min: 0.2, max: 3, step: 0.1, value: 1 });
  const bl = h('select', {}, ...BLENDS.map(([v, l]) => h('option', { value: v }, l))), op = h('input', { type: 'range', min: 0.1, max: 1, step: 0.05, value: 1 });
  bl.value = 'screen';
  return h('div', { class: 'panel' }, h('p', { class: 'hint' }, 'Select the first video. The next video after it on the timeline is the second one.'),
    h('h4', {}, 'Join with an animation'), h('label', { class: 'field wide' }, h('span', {}, 'Animation'), tr), h('label', { class: 'field wide' }, h('span', {}, 'Length'), dur),
    h('button', { class: 'btn primary', onclick: () => { const q = pair(); if (q) store.commit(joinClips(store.project, q.a.id, q.b.id, tr.value, Number(dur.value))); } }, 'Play one, then the other'),
    h('h4', {}, 'Mix both pictures together'), h('label', { class: 'field wide' }, h('span', {}, 'Blend'), bl), h('label', { class: 'field wide' }, h('span', {}, 'Strength of the second'), op),
    h('button', { class: 'btn primary', onclick: () => { const q = pair(); if (q) store.commit(blendClips(store.project, q.a.id, q.b.id, bl.value as Blend, Number(op.value))); } }, 'Layer the second over the first'),
    h('p', { class: 'hint' }, 'For side by side, picture in picture and split screens, use the Layouts tab. Blend Screen or Lighten suits light effects, Multiply suits textures, Normal at half strength gives a double exposure.'));
}

export const baseTabs: Tab[] = [
  { id: 'media', icon: '🎞', label: 'Media', build: mediaTab },
  { id: 'text', icon: 'T', label: 'Text', build: textTab },
  { id: 'draw', icon: '✏', label: 'Draw', build: drawTab },
  { id: 'stickers', icon: '😊', label: 'Stickers', build: stickerTab },
  { id: 'filters', icon: '🎨', label: 'Filters', build: filterTab },
  { id: 'transitions', icon: '⧓', label: 'Transitions', build: transitionTab },
  { id: 'layouts', icon: '▦', label: 'Layouts', build: layoutTab },
  { id: 'merge', icon: '🔗', label: 'Merge', build: mergeTab },
];
void getClip; void setClipProps;
