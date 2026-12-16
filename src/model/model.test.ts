import { describe, expect, it } from 'vitest';
import { addMedia, addMediaClip, addTextClip, closeGaps, deleteClip, duplicateClip, duration, freezeFrame, getClip, clipsOn, moveClip, newProject, setSpeed, snap, splitClip, toggleReverse, trimClip } from './ops';
import { propAt, setKeyframe, sourceTime } from './time';
import { History } from './history';
import type { MediaItem } from './types';

const vid: MediaItem = { id: 'm1', name: 'a.mp4', kind: 'video', dur: 10, w: 1920, h: 1080, hasAudio: true };
function base() {
  const p = addMedia(newProject(), vid);
  const r = addMediaClip(p, vid);
  return { p: r.project, id: r.clip.id };
}

describe('timeline ops', () => {
  it('adds a clip at the end of the main track', () => {
    const { p, id } = base();
    const r = addMediaClip(p, vid);
    expect(getClip(r.project, id)!.start).toBe(0);
    expect(r.clip.start).toBe(10);
    expect(duration(r.project)).toBe(20);
  });
  it('splits keeping source continuity', () => {
    const { p, id } = base();
    const q = splitClip(p, id, 4);
    const [a, b] = clipsOn(q, getClip(p, id)!.trackId);
    expect(a.dur).toBe(4); expect(b.start).toBe(4); expect(b.in).toBeCloseTo(4); expect(b.dur).toBeCloseTo(6);
  });
  it('ignores a split at the very edge', () => {
    const { p, id } = base();
    expect(splitClip(p, id, 0.001)).toBe(p);
  });
  it('trims start and moves the source in point', () => {
    const { p, id } = base();
    const q = trimClip(p, id, 'start', 2);
    const c = getClip(q, id)!;
    expect(c.start).toBe(2); expect(c.in).toBeCloseTo(2); expect(c.dur).toBeCloseTo(8);
  });
  it('cannot trim the end past the source', () => {
    const { p, id } = base();
    expect(getClip(trimClip(p, id, 'end', 99), id)!.dur).toBeCloseTo(10);
  });
  it('does not let clips overlap when moved', () => {
    const { p } = base();
    const r = addMediaClip(p, vid);
    const q = moveClip(r.project, r.clip.id, 5);
    const c = getClip(q, r.clip.id)!;
    expect(c.start === 10 || c.start === -0 || c.start + c.dur <= 0).toBe(true);
  });
  it('ripple delete closes the gap', () => {
    const { p, id } = base();
    const r = addMediaClip(p, vid);
    const q = deleteClip(r.project, id, true);
    expect(getClip(q, r.clip.id)!.start).toBe(0);
  });
  it('closeGaps packs clips', () => {
    const { p, id } = base();
    const r = addMediaClip(p, vid, undefined, 15);
    const q = closeGaps(deleteClip(r.project, id), getClip(r.project, id)!.trackId);
    expect(getClip(q, r.clip.id)!.start).toBe(0);
  });
  it('speed changes the duration, not the source range', () => {
    const { p, id } = base();
    expect(getClip(setSpeed(p, id, 2), id)!.dur).toBeCloseTo(5);
    expect(getClip(setSpeed(p, id, 0.5), id)!.dur).toBeCloseTo(20);
  });
  it('reverse maps timeline start to the source end', () => {
    const { p, id } = base();
    const c = getClip(toggleReverse(p, id), id)!;
    expect(sourceTime(c, 0)).toBeCloseTo(10); expect(sourceTime(c, 10)).toBeCloseTo(0);
  });
  it('speed curve integrates', () => {
    const { p, id } = base();
    const c = { ...getClip(p, id)!, speedCurve: [{ t: 0, v: 1 }, { t: 1, v: 1 }], dur: 10 };
    expect(sourceTime(c, 5)).toBeCloseTo(5, 1);
    const fast = { ...c, speedCurve: [{ t: 0, v: 2 }, { t: 1, v: 2 }] };
    expect(sourceTime(fast, 5)).toBeCloseTo(10, 1);
  });
  it('freeze frame inserts a held still and pushes the rest', () => {
    const { p, id } = base();
    const q = freezeFrame(p, id, 4, 2);
    const cs = clipsOn(q, getClip(p, id)!.trackId);
    expect(cs.length).toBe(3);
    expect(cs[1].freeze).toBe(true); expect(cs[1].in).toBeCloseTo(4); expect(cs[1].dur).toBe(2);
    expect(cs[2].start).toBeCloseTo(6); expect(cs[2].in).toBeCloseTo(4);
  });
  it('duplicates after the original', () => {
    const { p, id } = base();
    const q = duplicateClip(p, id);
    expect(q.clips.length).toBe(2);
  });
  it('split of a reversed clip keeps the later source on the left', () => {
    const { p, id } = base();
    const r = toggleReverse(p, id);
    const q = splitClip(r, id, 3);
    const [a, b] = clipsOn(q, getClip(p, id)!.trackId);
    expect(sourceTime(a, 0)).toBeCloseTo(10); expect(sourceTime(a, a.dur)).toBeCloseTo(7);
    expect(sourceTime(b, 0)).toBeCloseTo(7); expect(sourceTime(b, b.dur)).toBeCloseTo(0);
  });
  it('text clip goes on the text track', () => {
    const r = addTextClip(newProject(), 'hi', 1);
    expect(r.project.tracks.find((t) => t.id === r.clip.trackId)!.kind).toBe('text');
  });
});

describe('keyframes, snapping, history', () => {
  it('interpolates keyframes', () => {
    const { p, id } = base();
    let c = getClip(p, id)!;
    c = setKeyframe(setKeyframe(c, 'scale', 0, 1), 'scale', 2, 3);
    expect(propAt(c, 'scale', 1)).toBeCloseTo(2);
    expect(propAt(c, 'scale', 5)).toBe(3);
  });
  it('snaps within the threshold only', () => {
    expect(snap([0, 5], 5.04, 0.1)).toBe(5);
    expect(snap([0, 5], 5.5, 0.1)).toBe(5.5);
  });
  it('undoes and redoes', () => {
    const h = new History(1); h.push(2); h.push(3);
    expect(h.undo()).toBe(2); expect(h.redo()).toBe(3); expect(h.canRedo).toBe(false);
  });
});

import { applyLayout } from './ops';
describe('layouts', () => {
  it('fills the two halves of a split screen', () => {
    const m1: MediaItem = { id: 'a', name: 'a', kind: 'video', dur: 5, w: 1920, h: 1080, hasAudio: false };
    let p = addMedia(addMedia(newProject('x', '9:16'), m1), { ...m1, id: 'b' });
    const a = addMediaClip(p, m1, p.tracks.find((t) => t.kind === 'video')!.id, 0); p = a.project;
    const b = addMediaClip(p, { ...m1, id: 'b' }, p.tracks.find((t) => t.kind === 'overlay')!.id, 0); p = b.project;
    const q = applyLayout(p, [a.clip.id, b.clip.id], 'Split top and bottom');
    const ca = getClip(q, a.clip.id)!, cb = getClip(q, b.clip.id)!;
    expect(ca.y).toBeCloseTo(-0.5); expect(cb.y).toBeCloseTo(0.5);
    // displayed width of the cropped clip equals the canvas width
    const cw = 1920 * (1 - ca.crop.l - ca.crop.r), ch = 1080 * (1 - ca.crop.t - ca.crop.b), k = Math.min(1080 / cw, 1920 / ch);
    expect(cw * k * ca.scale).toBeCloseTo(1080); expect(ch * k * ca.scale).toBeCloseTo(960);
  });
});
