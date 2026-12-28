import { store } from '../state';
import { h } from './dom';
import { icon } from './icons';
import { extractAudio, slipClip, rollEdit, slideEdit, deleteClip, duplicateClip, freezeFrame, replaceClip, setSpeed, splitClip, toggleReverse, uid } from '../model/ops';
import { propAt, removeKeyframe, setKeyframe, clipEnd } from '../model/time';
import type { AnimProp, Clip, Filter } from '../model/types';
import { parseCube } from '../engine/lut';
import { histogram, isGrade } from '../engine/grade';
import { ease as easeFn } from '../model/time';
import { pickFiles } from './dom';
import { SPATIAL_LIST, VOICES, VOICE_ENHANCE, type AudioFx, type Spatial } from '../engine/afx';
import { ANIMS_IN, ANIMS_LOOP, ANIMS_OUT, BLENDS, FONTS, FX_LIST, LOOKS, SHAPES, TEXT_ANIMS, TRANSITIONS } from '../model/presets';

const edit = (f: (c: Clip) => Clip) => { const c = store.clip; if (!c) return; store.begin(); store.live(replaceClip(store.project, f(c))); };
const done = () => store.end();

function slider(label: string, get: () => number, set: (v: number) => void, min: number, max: number, step: number, key?: AnimProp, unit = '') {
  const c = store.clip!, local = Math.max(0, Math.min(c.dur, store.playhead - c.start));
  const val = get();
  const out = h('output', {}, `${round(val)}${unit}`);
  const inp = h('input', { type: 'range', min, max, step, value: val });
  const fill = () => inp.style.setProperty('--p', `${((Number(inp.value) - min) / (max - min)) * 100}%`); fill();
  inp.oninput = () => { const v = Number(inp.value); out.textContent = `${round(v)}${unit}`; fill(); set(v); };
  inp.onchange = done;
  const kfs = key ? c.keyframes[key] : undefined;
  const has = !!kfs?.some((k) => Math.abs(k.t - local) < 0.03);
  const dia = key ? h('button', { class: `kf ${has ? 'on' : kfs?.length ? 'some' : ''}`, title: has ? 'Remove keyframe here' : 'Add a keyframe at the playhead', onclick: () => {
    store.begin();
    const cc = store.clip!; const v = propAt(cc, key, local);
    store.live(replaceClip(store.project, has ? removeKeyframe(cc, key, local) : setKeyframe(cc, key, local, v))); store.end();
  } }, '◆') : null;
  return h('label', { class: 'field' }, h('span', {}, label), inp, out, dia);
}
const round = (n: number) => (Math.abs(n) >= 100 ? Math.round(n) : Math.round(n * 100) / 100);

function anim(label: string, key: AnimProp, min: number, max: number, step: number, unit = '') {
  const c = store.clip!; const local = Math.max(0, Math.min(c.dur, store.playhead - c.start));
  return slider(label, () => propAt(store.clip!, key, local), (v) => edit((x) => (x.keyframes[key]?.length ? setKeyframe(x, key, local, v) : { ...x, [key]: v })), min, max, step, key, unit);
}
function plain(label: string, get: (c: Clip) => number, set: (c: Clip, v: number) => Clip, min: number, max: number, step: number, unit = '') {
  return slider(label, () => get(store.clip!), (v) => edit((c) => set(c, v)), min, max, step, undefined, unit);
}
function check(label: string, get: (c: Clip) => boolean, set: (c: Clip, v: boolean) => Clip) {
  const i = h('input', { type: 'checkbox', checked: get(store.clip!) }); i.onchange = () => { store.begin(); edit((c) => set(c, i.checked)); done(); };
  return h('label', { class: 'check' }, i, label);
}
const act = (t: string, f: () => void, cls = '', ic = '') => h('button', { class: `btn ${cls}`, onclick: f }, ic ? icon(ic, 14) : null, t);
const section = (title: string, ...kids: (Node | null)[]) => h('details', { class: 'sec', open: true }, h('summary', {}, title), ...kids.filter(Boolean) as Node[]);

const EASES: [string, string][] = [['linear', 'Linear'], ['ease', 'Smooth'], ['in', 'Ease in'], ['out', 'Ease out'], ['inout', 'Ease in and out'], ['back', 'Overshoot'], ['bounce', 'Bounce'], ['elastic', 'Elastic'], ['hold', 'Hold (step)'], ['bezier', 'Custom curve']];
function easingSection(c: Clip) {
  const n = Object.values(c.keyframes).reduce((a, l) => a + (l?.length ?? 0), 0); if (!n) return null;
  const bz = (c.keyframes.x ?? Object.values(c.keyframes)[0])?.find((k) => k.bz)?.bz ?? [0.42, 0, 0.58, 1];
  const apply = (ease: string, b = bz) => store.commit(replaceClip(store.project, { ...c, keyframes: Object.fromEntries(Object.entries(c.keyframes).map(([k, l]) => [k, l!.map((q) => ({ ...q, ease: ease as typeof q.ease, bz: ease === 'bezier' ? b : undefined }))])) }));
  const cur = Object.values(c.keyframes)[0]?.[0]?.ease ?? 'ease';
  const cv = h('canvas', { width: 160, height: 100, class: 'histo' }) as HTMLCanvasElement, g = cv.getContext('2d')!;
  g.fillStyle = '#0b1220'; g.fillRect(0, 0, 160, 100); g.strokeStyle = '#3b82f6'; g.lineWidth = 2; g.beginPath();
  for (let i = 0; i <= 60; i++) { const x = i / 60, y = easeFn(cur as 'ease', x, bz as [number, number, number, number]); g[i ? 'lineTo' : 'moveTo'](10 + x * 140, 90 - y * 80); } g.stroke();
  const sel = h('select', { onchange: (e: Event) => apply((e.target as HTMLSelectElement).value) }, ...EASES.map(([v, l]) => h('option', { value: v, selected: v === cur }, l)));
  const num = (i: number) => h('input', { type: 'number', step: 0.05, min: i % 2 ? -1 : 0, max: i % 2 ? 2 : 1, value: bz[i], onchange: (e: Event) => { const nb = [...bz] as [number, number, number, number]; nb[i] = Number((e.target as HTMLInputElement).value); apply('bezier', nb); } });
  return section('Keyframe easing (graph)', field('Curve for all keyframes', sel), cv, cur === 'bezier' ? h('div', { class: 'row2' }, num(0), num(1), num(2), num(3)) : null, h('p', { class: 'hint' }, 'Applies to every keyframe on this clip. Custom curve uses CSS cubic-bezier points.'));
}
function gradeSection(c: Clip) {
  const g = c.grade ?? {};
  const wheel = (label: string, k: 'lift' | 'gamma' | 'gain') => [0, 1, 2].map((i) => plain(`${label} ${'RGB'[i]}`, (x) => x.grade?.[k]?.[i] ?? 0, (x, v) => { const a = [...(x.grade?.[k] ?? [0, 0, 0])] as [number, number, number]; a[i] = v; return { ...x, grade: { ...x.grade, [k]: a } }; }, -1, 1, 0.01));
  const tone = (label: string, k: 'shadows' | 'mids' | 'highs') => plain(label, (x) => x.grade?.[k] ?? 0, (x, v) => ({ ...x, grade: { ...x.grade, [k]: v } }), -1, 1, 0.01);
  const cv = h('canvas', { width: 256, height: 60, class: 'histo' }) as HTMLCanvasElement;
  const paint = () => {
    const src = store.canvas; if (!src || !src.width) return; const t = new OffscreenCanvas(128, 72), tg = t.getContext('2d', { willReadFrequently: true })!; tg.drawImage(src, 0, 0, 128, 72);
    const hs = histogram(tg.getImageData(0, 0, 128, 72)), g2 = cv.getContext('2d')!, mx = Math.max(1, ...hs.y.slice(2, 254)); g2.clearRect(0, 0, 256, 60); g2.fillStyle = '#0b1220'; g2.fillRect(0, 0, 256, 60);
    for (const [k, col] of [['r', 'rgba(239,68,68,.55)'], ['g', 'rgba(34,197,94,.55)'], ['b', 'rgba(59,130,246,.55)']] as const) { g2.fillStyle = col; hs[k].forEach((v, i) => g2.fillRect(i, 60 - (Math.min(v, mx) / mx) * 58, 1, (Math.min(v, mx) / mx) * 58)); }
  };
  paint(); setTimeout(paint, 300);
  return section('Colour grading', field('Histogram (frame at playhead)', cv), ...wheel('Shadows (lift)', 'lift'), ...wheel('Midtones (gamma)', 'gamma'), ...wheel('Highlights (gain)', 'gain'), tone('Curve: shadows', 'shadows'), tone('Curve: midtones', 'mids'), tone('Curve: highlights', 'highs'),
    isGrade(g) ? act('Reset grading', () => store.commit(replaceClip(store.project, { ...c, grade: undefined })), 'wide') : null);
}
function lutSection(c: Clip) {
  const luts = Object.entries(store.project.luts ?? {});
  const pick = h('select', { onchange: (e: Event) => { const id = (e.target as HTMLSelectElement).value; store.commit(replaceClip(store.project, { ...c, lut: id ? { id, amount: c.lut?.amount ?? 1 } : undefined })); } },
    h('option', { value: '' }, 'None'), ...luts.map(([id, l]) => h('option', { value: id, selected: c.lut?.id === id }, l.name)));
  const imp = act('Import .cube file', async () => {
    const [f] = await pickFiles('.cube', false); if (!f) return;
    try { const l = parseCube(await f.text(), f.name.replace(/\.cube$/i, '')), id = uid('lut'); store.commit(replaceClip({ ...store.project, luts: { ...store.project.luts, [id]: l } }, { ...c, lut: { id, amount: 1 } })); } catch (e) { store.say((e as Error).message); }
  });
  return section('Colour table (LUT)', field('Look', pick), c.lut ? plain('Strength', (x) => x.lut?.amount ?? 1, (x, v) => ({ ...x, lut: { id: x.lut!.id, amount: v } }), 0, 1, 0.01) : null, imp,
    h('p', { class: 'hint' }, 'Film and colour-grade looks in the .cube format. Heavy on long 4K clips.'));
}

function afxSection(c: Clip) {
  const set = (patch: Partial<AudioFx>) => store.commit(replaceClip(store.project, { ...c, afx: { ...c.afx, ...patch } }));
  const num = (label: string, k: 'bass' | 'mid' | 'treble' | 'reverb' | 'comp' | 'echo' | 'chorus' | 'flanger' | 'pitch' | 'gate' | 'limit' | 'deess' | 'lowcut', min: number, max: number, step: number, unit = '') => plain(label, (x) => x.afx?.[k] ?? 0, (x, v) => ({ ...x, afx: { ...x.afx, [k]: v } }), min, max, step, unit);
  const mode = h('select', { onchange: (e: Event) => set({ spatial: (e.target as HTMLSelectElement).value as Spatial }) }, ...SPATIAL_LIST.map(([v, l]) => h('option', { value: v, selected: v === (c.afx?.spatial ?? 'off') }, l)));
  return section('Audio effects', field('Spatial', mode), c.afx?.spatial && c.afx.spatial !== 'off' ? plain('Seconds per circle', (x) => x.afx?.period || 0, (x, v) => ({ ...x, afx: { ...x.afx, period: v } }), 0, 20, 0.5, 's') : null,
    num('Bass', 'bass', -12, 18, 1, ' dB'), num('Voice clarity', 'mid', -9, 9, 1, ' dB'), num('Treble', 'treble', -12, 12, 1, ' dB'), num('Room reverb', 'reverb', 0, 0.8, 0.02), num('Even out loudness', 'comp', 0, 1, 0.05), num('Echo', 'echo', 0, 1, 0.05), num('Chorus', 'chorus', 0, 1, 0.05), num('Flanger', 'flanger', 0, 1, 0.05), num('Pitch', 'pitch', -12, 12, 1, ' semitones'), num('Noise gate', 'gate', 0, 1, 0.05), field('Vocals', h('select', { onchange: (e: Event) => set({ vocal: (e.target as HTMLSelectElement).value as AudioFx['vocal'] }) }, ...([['off', 'Off'], ['isolate', 'Keep voice, reduce music'], ['remove', 'Remove voice (karaoke)']] as const).map(([v, l]) => h('option', { value: v, selected: v === (c.afx?.vocal ?? 'off') }, l)))), num('Limiter', 'limit', 0, 1, 0.05), num('De-esser', 'deess', 0, 1, 0.05), num('Cut low rumble', 'lowcut', 0, 1, 0.05), field('Voice style', h('select', { onchange: (e: Event) => set({ voice: (e.target as HTMLSelectElement).value as AudioFx['voice'] }) }, ...VOICES.map((v) => h('option', { value: v, selected: v === (c.afx?.voice ?? 'none') }, v)))), act('Enhance voice (one tap)', () => set(VOICE_ENHANCE), 'wide'),
    h('p', { class: 'hint' }, '8D and 16D need headphones. 0 seconds per circle uses the default speed. Plays in the preview and in the export.'));
}

export function buildInspector(): HTMLElement {
  const root = h('div', { class: 'inspector' });
  const render = () => {
    const c = store.clip, p = store.project;
    if (!c) {
      root.replaceChildren(h('div', { class: 'empty' }, h('h3', {}, 'Nothing selected'), h('p', {}, 'Click a clip on the timeline or on the preview to edit it. Drag on the preview to move it.')),
        section('Project', field('Name', h('input', { value: p.name, oninput: (e: Event) => store.live({ ...store.project, name: (e.target as HTMLInputElement).value }), onchange: () => store.end() })),
          field('Background', h('input', { type: 'color', value: p.bg, oninput: (e: Event) => { store.begin(); store.live({ ...store.project, bg: (e.target as HTMLInputElement).value }); }, onchange: done }))));
      return;
    }
    const local = Math.max(0, Math.min(c.dur, store.playhead - c.start));
    const visual = c.kind === 'video' || c.kind === 'image';
    const audible = c.kind === 'video' || c.kind === 'audio';
    const kids: (Node | null)[] = [];
    kids.push(h('div', { class: 'actions' },
      act('Split', () => store.commit(splitClip(store.project, c.id, store.playhead)), ''),
      act('Duplicate', () => store.commit(duplicateClip(store.project, c.id)), '', 'copy'),
      act('Delete', () => store.commit(deleteClip(store.project, c.id)), 'danger', 'trash'),
      act('Ripple delete', () => store.commit(deleteClip(store.project, c.id, true)), 'danger')));
    kids.push(h('div', { class: 'meta' }, `Start ${c.start.toFixed(2)}s, length ${c.dur.toFixed(2)}s, ends ${clipEnd(c).toFixed(2)}s`));
    if (c.kind === 'text' && c.text) kids.push(textSection(c));
    if (c.kind !== 'audio') kids.push(section('Position and size', anim('X', 'x', -1.5, 1.5, 0.005), anim('Y', 'y', -1.5, 1.5, 0.005), anim('Scale', 'scale', 0.05, 5, 0.01), anim('Rotate', 'rotation', -360, 360, 1, '°'), anim('Opacity', 'opacity', 0, 1, 0.01),
      h('div', { class: 'row2' }, check('Flip H', (x) => x.flipX, (x, v) => ({ ...x, flipX: v })), check('Flip V', (x) => x.flipY, (x, v) => ({ ...x, flipY: v })), visual ? check('Fill frame', (x) => x.fit === 'cover', (x, v) => ({ ...x, fit: v ? 'cover' : 'contain' })) : null),
      h('div', { class: 'row2' }, act('Center', () => { edit((x) => { const k = { ...x.keyframes }; delete k.x; delete k.y; return { ...x, x: 0, y: 0, keyframes: k }; }); done(); }), act('Reset', () => { edit((x) => ({ ...x, x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, keyframes: {} })); done(); }))));
    if (c.kind !== 'audio') kids.push(layerSection(c), animSection(c), fxSection(c), easingSection(c));
    if (visual) {
      kids.push(section('Crop', plain('Left', (x) => x.crop.l, (x, v) => ({ ...x, crop: { ...x.crop, l: v } }), 0, 0.9, 0.01), plain('Right', (x) => x.crop.r, (x, v) => ({ ...x, crop: { ...x.crop, r: v } }), 0, 0.9, 0.01), plain('Top', (x) => x.crop.t, (x, v) => ({ ...x, crop: { ...x.crop, t: v } }), 0, 0.9, 0.01), plain('Bottom', (x) => x.crop.b, (x, v) => ({ ...x, crop: { ...x.crop, b: v } }), 0, 0.9, 0.01)));
      kids.push(filterSection(c), gradeSection(c), lutSection(c));
      kids.push(maskSection(c));
      kids.push(section('Green screen', check('Remove a colour', (x) => !!x.chroma, (x, v) => ({ ...x, chroma: v ? { color: '#00ff00', tol: 0.35 } : null })), c.chroma ? h('label', { class: 'field' }, h('span', {}, 'Colour'), h('input', { type: 'color', value: c.chroma.color, oninput: (e: Event) => edit((x) => ({ ...x, chroma: { ...x.chroma!, color: (e.target as HTMLInputElement).value } })), onchange: done })) : null, c.chroma ? plain('Strength', (x) => x.chroma!.tol, (x, v) => ({ ...x, chroma: { ...x.chroma!, tol: v } }), 0.05, 0.9, 0.01) : null));
      kids.push(section('Transition in', h('div', { class: 'chips' }, ...TRANSITIONS.map((t) => h('button', { class: `chip ${(c.transitionIn?.type ?? 'None') === t ? 'on' : ''}`, onclick: () => store.commit(replaceClip(store.project, { ...c, transitionIn: t === 'None' ? undefined : { type: t, dur: c.transitionIn?.dur ?? 0.6 } })) }, t))), c.transitionIn ? plain('Length', (x) => x.transitionIn?.dur ?? 0.6, (x, v) => ({ ...x, transitionIn: { ...x.transitionIn!, dur: Math.min(v, x.dur) } }), 0.1, 2, 0.05, 's') : null, c.transitionIn ? plain('Smoothness', (x) => x.transitionIn?.soft ?? 0, (x, v) => ({ ...x, transitionIn: { ...x.transitionIn!, soft: v } }), 0, 1, 0.05) : null, c.transitionIn && /dip|flash/i.test(c.transitionIn.type) ? field('Colour', h('input', { type: 'color', value: c.transitionIn.color ?? '#7c3aed', oninput: (e: Event) => edit((x) => ({ ...x, transitionIn: { ...x.transitionIn!, color: (e.target as HTMLInputElement).value } })), onchange: done })) : null));
    }
    if (c.kind === 'video') kids.push(act('Detach audio to its own track', () => store.commit(extractAudio(store.project, c.id)), 'wide'));
    if (audible) kids.push(afxSection(c));
    if (c.kind === 'video' || c.kind === 'audio') kids.push(speedSection(c));
    if (c.kind === 'video' || c.kind === 'audio') kids.push(section('Slip and roll', h('div', { class: 'row2' }, ...[-1, -0.1, 0.1, 1].map((d) => h('button', { class: 'btn small', title: 'Slip: change which part of the source plays, keeping position and length', onclick: () => store.commit(slipClip(store.project, c.id, d)) }, `Slip ${d > 0 ? '+' : ''}${d}s`))), h('div', { class: 'row2' }, ...[-1, -0.1, 0.1, 1].map((d) => h('button', { class: 'btn small', title: 'Roll: move the cut between this clip and the next', onclick: () => store.commit(rollEdit(store.project, c.id, d)) }, `Roll ${d > 0 ? '+' : ''}${d}s`))), h('div', { class: 'row2' }, ...[-1, -0.1, 0.1, 1].map((d) => h('button', { class: 'btn small', title: 'Slide: move this clip while its neighbours fill the gap', onclick: () => store.commit(slideEdit(store.project, c.id, d)) }, `Slide ${d > 0 ? '+' : ''}${d}s`))), h('p', { class: 'hint' }, 'Slide moves the clip between its neighbours. Slip changes the picture inside the clip. Roll moves the cut to the next clip without changing the total length.')));
    if (audible) kids.push(section('Audio', plain('Volume', (x) => x.volume, (x, v) => ({ ...x, volume: v }), 0, 3, 0.01), plain('Fade in', (x) => x.fadeIn, (x, v) => ({ ...x, fadeIn: v }), 0, 5, 0.1, 's'), plain('Fade out', (x) => x.fadeOut, (x, v) => ({ ...x, fadeOut: v }), 0, 5, 0.1, 's'), check('Mute', (x) => x.muted, (x, v) => ({ ...x, muted: v })), check('Reduce noise (hum and hiss filter)', (x) => x.denoise, (x, v) => ({ ...x, denoise: v }))));
    if (c.kind === 'image' || c.kind === 'text' || c.kind === 'sticker') kids.push(section('Duration', plain('Seconds', (x) => x.dur, (x, v) => ({ ...x, dur: v }), 0.2, 30, 0.1, 's')));
    void local;
    root.replaceChildren(...kids.filter(Boolean) as Node[]);
  };

  function textSection(c: Clip) {
    const s = c.text!;
    const upd = (patch: Partial<typeof s>, commit = false) => { store.begin(); edit((x) => ({ ...x, text: { ...x.text!, ...patch } })); if (commit) done(); };
    const ta = h('textarea', { rows: 3, value: s.text }); ta.oninput = () => upd({ text: ta.value }); ta.onchange = done;
    const font = h('select', {}, ...FONTS.map((f) => h('option', { value: f, selected: f === s.font }, f.split(',')[0].replace(/"/g, ''))));
    font.onchange = () => upd({ font: font.value }, true);
    const anims = h('select', {}, ...TEXT_ANIMS.map((a) => h('option', { value: a, selected: a === s.anim }, a)));
    anims.onchange = () => upd({ anim: anims.value }, true);
    const col = (label: string, k: 'color' | 'stroke', v: string) => field(label, h('input', { type: 'color', value: /^#/.test(v) ? v : '#000000', oninput: (e: Event) => upd({ [k]: (e.target as HTMLInputElement).value }), onchange: done }));
    return section('Text', ta, field('Font', font), plain('Size', (x) => x.text!.size, (x, v) => ({ ...x, text: { ...x.text!, size: v } }), 0.02, 0.3, 0.005),
      h('div', { class: 'row2' }, col('Colour', 'color', s.color), col('Outline', 'stroke', s.stroke)), plain('Outline width', (x) => x.text!.strokeW, (x, v) => ({ ...x, text: { ...x.text!, strokeW: v } }), 0, 0.03, 0.001),
      field('Gradient to', h('input', { type: 'color', value: /^#/.test(s.color2 ?? '') ? s.color2 : '#ff3b6b', oninput: (e: Event) => upd({ color2: (e.target as HTMLInputElement).value }), onchange: done }), h('button', { class: 'btn small', onclick: () => upd({ color2: undefined }, true) }, 'None')),
      field('Box', h('input', { type: 'color', value: /^#/.test(s.bg) ? s.bg : '#000000', oninput: (e: Event) => upd({ bg: (e.target as HTMLInputElement).value }), onchange: done }), h('button', { class: 'btn small', onclick: () => upd({ bg: '' }, true) }, 'None')),
      h('div', { class: 'row2' }, check('Bold', (x) => x.text!.bold, (x, v) => ({ ...x, text: { ...x.text!, bold: v } })), check('Italic', (x) => x.text!.italic, (x, v) => ({ ...x, text: { ...x.text!, italic: v } })), check('Shadow', (x) => x.text!.shadow, (x, v) => ({ ...x, text: { ...x.text!, shadow: v } }))),
      plain('Curve', (x) => x.text!.curve ?? 0, (x, v) => ({ ...x, text: { ...x.text!, curve: v } }), -1, 1, 0.05), plain('Letter spacing', (x) => x.text!.spacing ?? 0, (x, v) => ({ ...x, text: { ...x.text!, spacing: v } }), -0.1, 0.6, 0.01), plain('Line height', (x) => x.text!.lineHeight ?? 1.25, (x, v) => ({ ...x, text: { ...x.text!, lineHeight: v } }), 0.8, 2, 0.05),
      check('ALL CAPS', (x) => !!x.text!.upper, (x, v) => ({ ...x, text: { ...x.text!, upper: v } })),
      h('div', { class: 'chips' }, ...(['left', 'center', 'right'] as const).map((a) => h('button', { class: `chip ${s.align === a ? 'on' : ''}`, onclick: () => upd({ align: a }, true) }, a))),
      field('Animation', anims));
  }

  function select<T extends string>(label: string, opts: readonly (T | [T, string])[], cur: T, set: (c: Clip, v: T) => Clip) {
    const sel = h('select', {}, ...opts.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return h('option', { value: v, selected: v === cur }, String(l)); }));
    sel.onchange = () => { store.begin(); edit((x) => set(x, sel.value as T)); done(); };
    return field(label, sel);
  }
  function layerSection(c: Clip) {
    return section('Layer, blend and shape',
      select('Blend', BLENDS as unknown as [string, string][], c.blend, (x, v) => ({ ...x, blend: v as Clip['blend'] })),
      plain('Skew horizontal', (x) => x.skewX ?? 0, (x, v) => ({ ...x, skewX: v }), -1, 1, 0.01), plain('Skew vertical', (x) => x.skewY ?? 0, (x, v) => ({ ...x, skewY: v }), -1, 1, 0.01),
      plain('Perspective tilt (up and down)', (x) => x.tiltX ?? 0, (x, v) => ({ ...x, tiltX: v }), -1, 1, 0.01), plain('Perspective tilt (left and right)', (x) => x.tiltY ?? 0, (x, v) => ({ ...x, tiltY: v }), -1, 1, 0.01),
      ...(['top left', 'top right', 'bottom right', 'bottom left'] as const).flatMap((nm, ci) => ['x', 'y'].map((ax, ai) => plain(`Corner pin ${nm} ${ax}`, (x) => x.corners?.[ci * 2 + ai] ?? 0, (x, v) => { const k = [...(x.corners ?? [0, 0, 0, 0, 0, 0, 0, 0])]; k[ci * 2 + ai] = v; return { ...x, corners: k }; }, -0.5, 0.5, 0.005))),
      plain('Pivot X', (x) => x.anchorX ?? 0, (x, v) => ({ ...x, anchorX: v }), -1, 1, 0.01), plain('Pivot Y', (x) => x.anchorY ?? 0, (x, v) => ({ ...x, anchorY: v }), -1, 1, 0.01),
      select('Shape', SHAPES, c.shape, (x, v) => ({ ...x, shape: v })),
      c.shape === 'rounded' ? plain('Corner radius', (x) => x.radius, (x, v) => ({ ...x, radius: v }), 0, 0.5, 0.01) : null,
      check('Border', (x) => !!x.border, (x, v) => ({ ...x, border: v ? { w: 1, color: '#ffffff' } : null })),
      c.border ? plain('Border width', (x) => x.border!.w, (x, v) => ({ ...x, border: { ...x.border!, w: v } }), 0.1, 6, 0.1) : null,
      c.border ? field('Border colour', h('input', { type: 'color', value: c.border.color, oninput: (e: Event) => edit((x) => ({ ...x, border: { ...x.border!, color: (e.target as HTMLInputElement).value } })), onchange: done })) : null,
      check('Glow', (x) => !!x.glow, (x, v) => ({ ...x, glow: v ? { color: '#60a5fa', amount: 1 } : null })),
      c.glow ? plain('Glow strength', (x) => x.glow!.amount, (x, v) => ({ ...x, glow: { ...x.glow!, amount: v } }), 0.1, 2, 0.05) : null,
      c.glow ? field('Glow colour', h('input', { type: 'color', value: c.glow.color, oninput: (e: Event) => edit((x) => ({ ...x, glow: { ...x.glow!, color: (e.target as HTMLInputElement).value } })), onchange: done })) : null,
      h('div', { class: 'chips' }, ...([['Left', 'x', -0.9], ['Centre', 'x', 0], ['Right', 'x', 0.9], ['Top', 'y', -0.9], ['Middle', 'y', 0], ['Bottom', 'y', 0.9]] as const).map(([l, k, v]) => h('button', { class: 'chip', title: `Align ${l.toLowerCase()}`, onclick: () => store.commit(replaceClip(store.project, { ...c, [k]: v })) }, l))),
      check('Shadow', (x) => !!x.shadow, (x, v) => ({ ...x, shadow: v ? { blur: 1, x: 0, y: 0.4, color: 'rgba(0,0,0,0.55)' } : null })),
      c.shadow ? plain('Shadow softness', (x) => x.shadow!.blur, (x, v) => ({ ...x, shadow: { ...x.shadow!, blur: v } }), 0, 4, 0.1) : null,
      c.kind === 'video' || c.kind === 'image' ? check('Blurred background fill', (x) => x.bgFill === 'blur', (x, v) => ({ ...x, bgFill: v ? 'blur' : 'none' })) : null);
  }
  function animSection(c: Clip) {
    const row = (label: string, opts: readonly string[], cur: { type: string; dur: number } | null, key: 'animIn' | 'animOut' | 'animLoop', max: number) => h('div', {},
      select(label, opts, cur?.type ?? 'None', (x, v) => ({ ...x, [key]: v === 'None' ? null : { type: v, dur: x[key]?.dur ?? (key === 'animLoop' ? 0 : 0.6) } })),
      cur && key !== 'animLoop' ? plain('Length', (x) => x[key]?.dur ?? 0.6, (x, v) => ({ ...x, [key]: { type: x[key]!.type, dur: Math.min(v, x.dur) } }), 0.1, max, 0.05, 's') : null);
    return section('Animation', row('In', ANIMS_IN, c.animIn, 'animIn', 3), row('Out', ANIMS_OUT, c.animOut, 'animOut', 3), row('Loop', ANIMS_LOOP, c.animLoop, 'animLoop', 0),
      h('p', { class: 'hint' }, 'Entrance and exit play at the start and end of the clip. Loop runs the whole time. For custom motion use the diamond keyframe buttons above.'));
  }
  function fxSection(c: Clip) {
    return section('Effects', h('div', { class: 'chips' }, ...FX_LIST.map((f) => h('button', { class: 'chip', onclick: () => store.commit(replaceClip(store.project, { ...c, fx: [...c.fx, { id: uid('f'), type: f, amount: 0.6 }] })) }, `+ ${f}`))),
      ...c.fx.map((f) => h('div', { class: 'mask' }, h('b', {}, f.type), slider('Amount', () => f.amount, (v) => edit((x) => ({ ...x, fx: x.fx.map((q) => (q.id === f.id ? { ...q, amount: v } : q)) })), 0, 1, 0.01),
        act('Remove', () => store.commit(replaceClip(store.project, { ...c, fx: c.fx.filter((q) => q.id !== f.id) })), 'danger'))));
  }

  function filterSection(c: Clip) {
    const f = (k: keyof Filter, label: string, min: number, max: number, step: number) => plain(label, (x) => (x.filter[k] as number) ?? 0, (x, v) => ({ ...x, filter: { ...x.filter, [k]: v, preset: '' } }), min, max, step);
    return section('Colour and effects', h('div', { class: 'chips' }, ...Object.keys(LOOKS).map((n) => h('button', { class: `chip ${c.filter.preset === n ? 'on' : ''}`, onclick: () => applyLook(n) }, n))),
      f('brightness', 'Brightness', 0, 2, 0.01), f('contrast', 'Contrast', 0, 2.5, 0.01), f('saturation', 'Saturation', 0, 3, 0.01), f('hue', 'Hue', -180, 180, 1), f('temperature', 'Temperature', -1, 1, 0.01), f('tint', 'Tint', -1, 1, 0.01), f('fade', 'Fade (lift blacks)', 0, 1, 0.01), f('vignette', 'Vignette', 0, 1, 0.01), f('blur', 'Blur', 0, 20, 0.5), f('sepia', 'Sepia', 0, 1, 0.01), f('gray', 'Black and white', 0, 1, 0.01));
  }
  function maskSection(c: Clip) {
    const add = (type: 'blur' | 'mosaic') => store.commit(replaceClip(store.project, { ...c, masks: [...c.masks, { id: uid('k'), type, x: 0.35, y: 0.35, w: 0.3, h: 0.2, amount: 0.6 }] }));
    return section('Blur and mosaic', h('div', { class: 'row2' }, act('Add blur box', () => add('blur')), act('Add mosaic box', () => add('mosaic'))),
      ...c.masks.map((m, i) => h('div', { class: 'mask' }, h('b', {}, `${m.type} ${i + 1}`),
        slider('X', () => m.x, (v) => editMask(m.id, { x: v }), 0, 1, 0.005), slider('Y', () => m.y, (v) => editMask(m.id, { y: v }), 0, 1, 0.005), slider('Width', () => m.w, (v) => editMask(m.id, { w: v }), 0.02, 1, 0.005), slider('Height', () => m.h, (v) => editMask(m.id, { h: v }), 0.02, 1, 0.005), slider('Strength', () => m.amount, (v) => editMask(m.id, { amount: v }), 0.05, 1, 0.01),
        act('Remove', () => store.commit(replaceClip(store.project, { ...c, masks: c.masks.filter((q) => q.id !== m.id) })), 'danger'))),
      c.masks.length ? h('p', { class: 'hint' }, 'Tip: drag the box on the preview to place it.') : null);
  }
  function editMask(id: string, patch: Partial<Clip['masks'][number]>) { edit((x) => ({ ...x, masks: x.masks.map((m) => (m.id === id ? { ...m, ...patch } : m)) })); }

  function speedSection(c: Clip) {
    const keep = check('Keep voice pitch when speed changes', (x) => !!x.keepPitch, (x, v) => ({ ...x, keepPitch: v }));
    const presets: Record<string, [number, number][]> = {
      'Normal': [], 'Montage': [[0, 1], [0.3, 0.4], [0.7, 2.5], [1, 1]], 'Hero time': [[0, 1.5], [0.4, 0.25], [0.6, 0.25], [1, 1.5]], 'Bullet': [[0, 1], [0.35, 0.1], [0.65, 0.1], [1, 1]],
      'Jump cut': [[0, 0.5], [0.5, 3], [1, 0.5]], 'Flash in': [[0, 4], [0.3, 1], [1, 1]], 'Flash out': [[0, 1], [0.7, 1], [1, 4]], 'Ramp up': [[0, 0.3], [1, 3]], 'Ramp down': [[0, 3], [1, 0.3]],
    };
    const curve = c.speedCurve ?? [];
    const canvas = h('canvas', { class: 'curve', width: 260, height: 90 });
    const draw = () => {
      const g = canvas.getContext('2d')!, W = 260, H = 90; g.clearRect(0, 0, W, H); g.strokeStyle = '#334'; g.strokeRect(0, 0, W, H);
      g.strokeStyle = '#555'; g.beginPath(); const y1 = H - (1 / 4) * H; g.moveTo(0, y1); g.lineTo(W, y1); g.stroke();
      const pts = c.speedCurve?.length ? c.speedCurve : [{ t: 0, v: c.speed }, { t: 1, v: c.speed }];
      g.strokeStyle = '#7cf'; g.lineWidth = 2; g.beginPath(); pts.forEach((q, i) => { const x = q.t * W, y = H - Math.min(1, q.v / 4) * H; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
      g.fillStyle = '#fff'; if (c.speedCurve) for (const q of pts) { g.beginPath(); g.arc(q.t * W, H - Math.min(1, q.v / 4) * H, 4, 0, 7); g.fill(); }
    };
    draw();
    canvas.onpointerdown = (e) => {
      const r = canvas.getBoundingClientRect(); const mk = (ev: PointerEvent) => ({ t: Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)), v: Math.max(0.1, (1 - (ev.clientY - r.top) / r.height) * 4) });
      let pts = (store.clip!.speedCurve?.length ? [...store.clip!.speedCurve] : [{ t: 0, v: store.clip!.speed }, { t: 1, v: store.clip!.speed }]);
      const m = mk(e); let idx = pts.findIndex((q) => Math.hypot((q.t - m.t) * r.width, (q.v - m.v) / 4 * r.height) < 9);
      store.begin(); canvas.setPointerCapture(e.pointerId);
      if (idx < 0) { pts.push(m); pts.sort((a, b) => a.t - b.t); idx = pts.indexOf(m); }
      const apply = () => { const x = store.clip!; const ratio = (x.speedCurve?.length ? 1 : 1); void ratio; store.live(replaceClip(store.project, { ...x, speedCurve: pts.map((q) => ({ ...q })) })); };
      apply();
      canvas.onpointermove = (ev) => { const n = mk(ev); const lo = pts[idx - 1]?.t ?? 0, hi = pts[idx + 1]?.t ?? 1; pts[idx] = { t: idx === 0 ? 0 : idx === pts.length - 1 ? 1 : Math.min(hi, Math.max(lo, n.t)), v: n.v }; apply(); render(); };
      canvas.onpointerup = () => { canvas.onpointermove = null; pts = []; store.end(); };
    };
    const ch = h('div', { class: 'chips' }, ...Object.entries(presets).map(([n, pts]) => h('button', { class: 'chip', onclick: () => {
      const x = store.clip!; const src = x.speedCurve?.length ? 0 : 0; void src;
      store.commit(replaceClip(store.project, { ...x, speedCurve: pts.length ? pts.map(([t, v]) => ({ t, v })) : undefined, speed: 1 }));
    } }, n)));
    return section('Speed', keep, plain('Speed', (x) => x.speed, (x, v) => (x.speedCurve ? { ...x, speed: v } : setSpeed(store.project, x.id, v).clips.find((q) => q.id === x.id)!), 0.1, 8, 0.05, 'x'),
      h('div', { class: 'row2' }, check('Reverse', (x) => x.reverse, (x) => toggleReverse(store.project, x.id).clips.find((q) => q.id === x.id)!), act('Freeze frame (2s)', () => store.commit(freezeFrame(store.project, c.id, store.playhead, 2)))),
      h('p', { class: 'hint' }, 'Speed curve: pick a preset or click the graph to add and drag points. Line at the bottom quarter is normal speed.'), ch, canvas, curve.length ? act('Remove curve', () => store.commit(replaceClip(store.project, { ...c, speedCurve: undefined })), 'small') : null);
  }

  function applyLook(n: string) {
    const c = store.clip; if (!c) return;
    const base = { brightness: 1, contrast: 1, saturation: 1, hue: 0, blur: 0, sepia: 0, gray: 0, temperature: 0, vignette: 0 };
    store.commit(replaceClip(store.project, { ...c, filter: { ...base, ...LOOKS[n], preset: n === 'Original' ? '' : n } }));
  }

  store.subscribe(render);
  render();
  return root;
}
const field = (label: string, ...kids: Node[]) => h('label', { class: 'field' }, h('span', {}, label), ...kids);
