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
