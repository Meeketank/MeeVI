import { describe, expect, it } from 'vitest';
import { globalMotion, matchPatch, smoothPath, type Gray } from './motion';
function frame(ox: number, oy: number, w = 64, h = 48): Gray {
  const d = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d[y * w + x] = (Math.sin((x - ox) * 0.45) * Math.cos((y - oy) * 0.37) * 100 + 128 + (((x - ox) * 7 + (y - oy) * 13) % 23)) & 255;
  return { w, h, d };
}
describe('motion', () => {
  it('finds a whole-frame shift', () => { const m = globalMotion(frame(0, 0), frame(3, -2)); expect([m.dx, m.dy]).toEqual([3, -2]); });
  it('tracks a patch', () => { const p = matchPatch(frame(0, 0), 32, 24, 12, frame(4, 2)); expect([p.x, p.y]).toEqual([36, 26]); });
  it('smoothing cancels jitter', () => { const steps = Array.from({ length: 40 }, (_, i) => ({ dx: i % 2 ? 2 : -2, dy: 0 })); const s = smoothPath(steps, 4); expect(Math.max(...s.dx.map(Math.abs))).toBeLessThan(3); });
});
