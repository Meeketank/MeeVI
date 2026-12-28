import { describe, expect, it } from 'vitest';
import { addMedia, addMediaClip, blendClips, getClip, joinClips, newProject } from './ops';
import { orbit } from '../engine/afx';
import type { MediaItem } from './types';

const vid: MediaItem = { id: 'm1', name: 'a.mp4', kind: 'video', dur: 10, w: 1920, h: 1080, hasAudio: true };
function two() {
  const p = addMedia(newProject(), vid), a = addMediaClip(p, vid), b = addMediaClip(a.project, vid);
  return { p: b.project, a: a.clip.id, b: b.clip.id };
}

describe('merging two videos', () => {
  it('join keeps the second clip right after the first with a transition', () => {
    const { p, a, b } = two(), q = joinClips(p, a, b, 'Fade', 1);
    expect(getClip(q, b)!.start).toBe(10); expect(getClip(q, b)!.transitionIn).toEqual({ type: 'Fade', dur: 1 });
  });
  it('blend moves the second clip onto its own layer at the same start', () => {
    const { p, a, b } = two(), q = blendClips(p, a, b, 'screen', 0.6), nb = getClip(q, b)!;
    expect(nb.start).toBe(0); expect(nb.blend).toBe('screen'); expect(nb.opacity).toBe(0.6);
    expect(q.tracks.find((t) => t.id === nb.trackId)!.kind).toBe('overlay');
  });
});

describe('8D and 16D orbit', () => {
  it('8D circles the head at a steady distance and 16D varies height and distance', () => {
    for (const t of [0, 1.3, 5]) { const o = orbit('8d', 8, t); expect(Math.hypot(o.x, o.z)).toBeCloseTo(2); expect(o.y).toBe(0); }
    expect(orbit('8d', 8, 0).z).toBeCloseTo(2); expect(orbit('8d', 8, 2).x).toBeCloseTo(2);
    const ds = [0, 1, 2, 3].map((t) => { const o = orbit('16d', 4, t); return Math.hypot(o.x, o.z); });
    expect(Math.max(...ds) - Math.min(...ds)).toBeGreaterThan(0.2);
  });
});

import { applyLut, parseCube } from '../engine/lut';
import { extractAudio, pasteClip } from './ops';

const identity = (n: number) => { const l = [`LUT_3D_SIZE ${n}`]; for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) l.push(`${r / (n - 1)} ${g / (n - 1)} ${b / (n - 1)}`); return l.join('\n'); };
describe('LUT', () => {
  it('identity table leaves colours alone, inverted table flips them', () => {
    const lut = parseCube(identity(5)), img = { data: new Uint8ClampedArray([200, 100, 50, 255]) } as ImageData;
    applyLut(img, lut, 1); expect([...img.data].slice(0, 3).map((v) => Math.round(v / 3))).toEqual([67, 33, 17]);
    const inv = { ...lut, data: lut.data.map((v) => 1 - v) }, i2 = { data: new Uint8ClampedArray([255, 0, 0, 255]) } as ImageData;
    applyLut(i2, inv, 1); expect([...i2.data]).toEqual([0, 255, 255, 255]);
  });
  it('rejects bad files', () => { expect(() => parseCube('hello')).toThrow(); expect(() => parseCube('LUT_3D_SIZE 3\n0 0 0')).toThrow(); });
});
describe('copy paste and detach audio', () => {
  it('pastes a copy after the original and detaches sound', () => {
    const { p, a } = two(), src = getClip(p, a)!, r = pasteClip(p, src, 0);
    expect(r.clip.id).not.toBe(a); expect(r.clip.start).toBeGreaterThanOrEqual(src.start + src.dur - 1e-6 || 0);
    const q = extractAudio(p, a); expect(getClip(q, a)!.muted).toBe(true); expect(q.clips.filter((c) => c.kind === 'audio').length).toBe(1);
  });
});

import { deleteClips, setStarts } from './ops';
describe('multi clip edits', () => {
  it('moves a group together and never before zero, and deletes many at once', () => {
    const { p, a, b } = two(), moved = setStarts(p, { [a]: -3, [b]: 7 });
    expect(getClip(moved, a)!.start).toBe(0); expect(getClip(moved, b)!.start).toBe(10);
    expect(deleteClips(p, [a, b]).clips.length).toBe(0);
  });
});

import { clampSide, fromPx, toPx } from './sizes';
import { THEMES } from './themes';
describe('canvas sizes and themes', () => {
  it('converts physical units to pixels', () => {
    expect(toPx(1, 'in', 150)).toBe(150); expect(Math.round(toPx(21, 'cm', 150))).toBe(1240); expect(Math.round(toPx(210, 'mm', 150))).toBe(1240); expect(toPx(800, 'px', 300)).toBe(800);
    expect(fromPx(300, 'in', 300)).toBe(1); expect(clampSide(10)).toBe(160); expect(clampSide(99999)).toBe(4096); expect(clampSide(1081) % 2).toBe(0);
  });
  it('every theme builds a project with editable text and a real canvas', () => {
    for (const t of THEMES) { const p = t.build(); expect(p.w).toBe(t.w); expect(p.h).toBe(t.h); expect(p.clips.length).toBeGreaterThan(0); }
  });
});

import { MEE_APPS, THIS_APP } from '../apps';
describe('MeeApps list', () => {
  it('has unique ids and https addresses, and includes this app and the original seven', () => {
    const ids = MEE_APPS.map((a) => a.id); expect(ids.slice(0, 7)).toEqual(['meebi', 'meeforms', 'meesite', 'meecut', 'meepdf', 'meebg', 'meedwell']); expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(MEE_APPS.map((a) => a.url)).size).toBe(MEE_APPS.length); expect(MEE_APPS.every((a) => a.url.startsWith('https://'))).toBe(true);
    expect(MEE_APPS.some((a) => a.id === THIS_APP)).toBe(true);
  });
});

import { slipClip, rollEdit, newClip } from './ops';
describe('slip and roll', () => {
  const mk = () => {
    let p = newProject('t', '16:9'); p = { ...p, media: [{ id: 'm', name: 'm', kind: 'video', dur: 20, w: 1, h: 1, hasAudio: false }] };
    const tr = p.tracks.find((t) => t.kind === 'video')!.id;
    const a = newClip(tr, 'video', 0, 4, { mediaId: 'm', in: 2 }), b = newClip(tr, 'video', 4, 4, { mediaId: 'm', in: 6 });
    return { p: { ...p, clips: [a, b] }, a, b };
  };
  it('slip moves the source window only', () => { const { p, a } = mk(); const q = slipClip(p, a.id, 1.5).clips.find((c) => c.id === a.id)!; expect([q.in, q.start, q.dur]).toEqual([3.5, 0, 4]); });
  it('roll keeps total length', () => { const { p, a, b } = mk(); const q = rollEdit(p, a.id, 1), qa = q.clips.find((c) => c.id === a.id)!, qb = q.clips.find((c) => c.id === b.id)!; expect([qa.dur, qb.start, qb.dur, qb.in]).toEqual([5, 5, 3, 7]); });
});

import { bezier, ease } from './time';
describe('easing', () => {
  it('bezier endpoints and linear case', () => { expect(bezier(0.25, 0.25, 0.75, 0.75, 0.5)).toBeCloseTo(0.5, 2); expect(bezier(0.42, 0, 0.58, 1, 0)).toBe(0); expect(bezier(0.42, 0, 0.58, 1, 1)).toBeCloseTo(1, 3); });
  it('named eases start at 0 and end at 1', () => { for (const e of ['ease', 'in', 'out', 'inout', 'bounce', 'elastic', 'back'] as const) { expect(ease(e, 0)).toBeCloseTo(0, 2); expect(ease(e, 1)).toBeCloseTo(1, 2); } });
});

import { slideEdit } from './ops';
describe('slide', () => {
  it('moves a middle clip and keeps total length', () => {
    let p = newProject('t', '16:9'); p = { ...p, media: [{ id: 'm', name: 'm', kind: 'video', dur: 30, w: 1, h: 1, hasAudio: false }] };
    const tr = p.tracks.find((t) => t.kind === 'video')!.id;
    const a = newClip(tr, 'video', 0, 4, { mediaId: 'm', in: 0 }), b = newClip(tr, 'video', 4, 4, { mediaId: 'm', in: 10 }), c = newClip(tr, 'video', 8, 4, { mediaId: 'm', in: 20 });
    const q = slideEdit({ ...p, clips: [a, b, c] }, b.id, 1), g = (i: string) => q.clips.find((x) => x.id === i)!;
    expect([g(a.id).dur, g(b.id).start, g(b.id).in, g(c.id).start, g(c.id).dur, g(c.id).in]).toEqual([5, 5, 10, 9, 3, 21]);
  });
});
