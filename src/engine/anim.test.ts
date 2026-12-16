import { describe, expect, it } from 'vitest';
import { animMods, animIn, animOut, animLoop, IDENTITY } from './anim';
import { ANIMS_IN, ANIMS_OUT, ANIMS_LOOP } from '../model/presets';
import { newClip } from '../model/ops';

describe('animation mods', () => {
  const c = { ...newClip('t', 'image', 0, 4), animIn: { type: 'Fade', dur: 1 }, animOut: { type: 'Slide left', dur: 1 } };
  it('fades in from zero', () => { expect(animMods(c, 0).a).toBe(0); expect(animMods(c, 0.5).a).toBeGreaterThan(0.5); expect(animMods(c, 2).a).toBe(1); });
  it('slides out at the end', () => { expect(animMods(c, 2).dx).toBe(0); expect(animMods(c, 3.99).dx).toBeLessThan(-0.9); });
  it('loop animation keeps moving', () => { const l = { ...c, animIn: null, animOut: null, animLoop: { type: 'Pulse', dur: 0 } }; expect(animMods(l, 0.2).s).not.toBe(animMods(l, 0.6).s); });
  it('does nothing without animation', () => { const n = newClip('t', 'image', 0, 4); expect(animMods(n, 1)).toEqual(IDENTITY()); });
  it('every listed animation changes something', () => {
    const moved = (m: object) => Object.keys(m).length > 0;
    for (const t of ANIMS_IN.filter((x) => x !== 'None')) expect(moved(animIn(t, 0.3)), t).toBe(true);
    for (const t of ANIMS_OUT.filter((x) => x !== 'None')) expect(moved(animOut(t, 0.7)), t).toBe(true);
    for (const t of ANIMS_LOOP.filter((x) => x !== 'None')) expect(moved(animLoop(t, 1.3)), t).toBe(true);
  });
});
