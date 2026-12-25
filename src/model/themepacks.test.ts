import { describe, it, expect } from 'vitest';
import { PACKS, applyTheme } from './themepacks';
import { newProject } from './ops';
import { ILLUSTRATIONS, LOOKS, FONTS } from './presets';

describe('theme packs', () => {
  it('reference real illustrations, looks and fonts, and add title, subtitle and 3 stickers', () => {
    for (const t of PACKS) {
      expect(LOOKS[t.look], t.name).toBeTruthy(); expect(FONTS[t.font], t.name).toBeTruthy();
      t.art.forEach((a) => expect(ILLUSTRATIONS[a], `${t.name}:${a}`).toBeTruthy());
      const p = applyTheme(newProject('t'), t);
      expect(p.bg).toBe(t.bg);
      expect(p.clips.filter((c) => c.kind === 'text').length).toBe(2);
      expect(p.clips.filter((c) => c.kind === 'sticker').length).toBe(3);
      for (const tr of p.tracks) { const cs = p.clips.filter((c) => c.trackId === tr.id).sort((a, b) => a.start - b.start); cs.forEach((c, i) => i && expect(c.start).toBeGreaterThanOrEqual(cs[i - 1].start + cs[i - 1].dur - 1e-6)); }
    }
  });
});
