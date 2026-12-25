import { describe, it, expect } from 'vitest';
import { findFillers, cutRanges } from './transcriptEdit';

const W = (t: string, s: number, e: number) => ({ text: t, start: s, end: e });
const words = [W('So', 0, 0.3), W('um,', 0.3, 0.6), W('this', 0.7, 1), W('is', 1, 1.2), W('Uh', 1.25, 1.5), W('great.', 1.5, 2)];

describe('edit by text', () => {
  it('finds fillers ignoring case and punctuation', () => expect(findFillers(words)).toEqual([1, 4]));
  it('merges adjacent deleted words into one cut', () => {
    const r = cutRanges(words, new Set([2, 3]));
    expect(r.length).toBe(1); expect(r[0].start).toBeCloseTo(0.73, 2); expect(r[0].end).toBeCloseTo(1.17, 2);
  });
  it('keeps separate cuts apart', () => expect(cutRanges(words, new Set([1, 5])).length).toBe(2));
  it('ignores bad indices', () => expect(cutRanges(words, new Set([99]))).toEqual([]));
});
