import { describe, expect, it } from 'vitest';
import { GifWriter } from './gif';
describe('gif', () => {
  it('writes a valid header and trailer', async () => {
    const g = new GifWriter(4, 4); g.addFrame(new Uint8ClampedArray(64).fill(200), 5);
    const b = new Uint8Array(await g.finish().arrayBuffer());
    expect(String.fromCharCode(...b.slice(0, 6))).toBe('GIF89a'); expect(b[b.length - 1]).toBe(0x3b); expect(b[6]).toBe(4);
  });
});
