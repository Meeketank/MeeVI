import { describe, it, expect } from 'vitest';
import { parseFilm, filmProject } from './film';
import { duration } from './ops';

const sample = { format: 'meeforms-film', version: 1, title: 'Cafe poll', total: 40, aspect: '9:16', theme: { primaryColor: '#e11d48', backgroundColor: '#111111', textColor: '#ffffff', fontFamily: 'serif' },
  scenes: [{ kind: 'title', title: 'Cafe poll', subtitle: '40 responses', seconds: 3 },
    { kind: 'bars', question: 'Best drink?', bars: [{ label: 'Tea', count: 30, share: 0.75 }, { label: 'Coffee', count: 10, share: 0.25 }], answered: 40, seconds: 5 },
    { kind: 'confetti', seconds: 9 },
    { kind: 'number', question: 'Rate us', mean: 4.26, min: 1, max: 5, median: 4, answered: 40, seconds: 4 },
    { kind: 'outro', title: 'Thank you', subtitle: 'Made with MeeForms', seconds: 3 }] };

describe('results film', () => {
  it('builds the scenes in order and skips unknown kinds', () => {
    const p = filmProject(parseFilm(JSON.stringify(sample)));
    expect(duration(p)).toBeCloseTo(15, 1); expect(p.bg).toBe('#111111');
    expect(p.clips.filter((c) => c.draw).length).toBe(1);
    for (const tr of p.tracks) { const cs = p.clips.filter((c) => c.trackId === tr.id).sort((a, b) => a.start - b.start); cs.forEach((c, i) => i && expect(c.start).toBeGreaterThanOrEqual(cs[i - 1].start + cs[i - 1].dur - 1e-6)); }
  });
  it('rejects other files and newer versions', () => {
    expect(() => parseFilm('nope')).toThrow(); expect(() => parseFilm('{"format":"x"}')).toThrow();
    expect(() => parseFilm(JSON.stringify({ ...sample, version: 2 }))).toThrow();
  });
});
