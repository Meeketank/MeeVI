import type { Word } from './captions';

const FILLERS = new Set(['um', 'uh', 'umm', 'uhh', 'er', 'erm', 'ah', 'hmm', 'mm', 'mhm', 'uh-huh', 'huh']);
const clean = (w: string) => w.toLowerCase().replace(/[^a-z'-]/g, '');

/** Indices of filler words (um, uh, er, hmm...). "like" and "you know" are left alone: they are often real words. */
export const findFillers = (words: Word[]): number[] => words.flatMap((w, i) => (FILLERS.has(clean(w.text)) ? [i] : []));

/** Turn deleted word indices into time ranges, merging neighbours so no tiny slivers of speech are left between cuts.
 *  `pad` trims each cut slightly inside the word edges so breaths and syllable tails are not clipped. */
export function cutRanges(words: Word[], deleted: Set<number>, pad = 0.03, joinGap = 0.15): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = [];
  [...deleted].sort((a, b) => a - b).forEach((i) => {
    const w = words[i]; if (!w) return;
    const r = { start: w.start + pad, end: Math.max(w.start + pad + 0.05, w.end - pad) };
    const last = out[out.length - 1];
    if (last && r.start - last.end <= joinGap) last.end = Math.max(last.end, r.end); else out.push(r);
  });
  return out;
}
