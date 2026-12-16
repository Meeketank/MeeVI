import { describe, expect, it } from 'vitest';
import { detectBeats, denoiseChannel, findSilences } from './analysis';
import { addCaptions, formatSrt, groupWords, parseSrt } from './captions';
import { addMedia, addMediaClip, duration, newProject, removeRanges, clipsOn } from '../model/ops';
import type { MediaItem } from '../model/types';

const sr = 16000;
function tone(sec: number, f = 300) { const x = new Float32Array(sr * sec); for (let i = 0; i < x.length; i++) x[i] = 0.5 * Math.sin((2 * Math.PI * f * i) / sr); return x; }

describe('silence', () => {
  it('finds a gap between two tones', () => {
    const x = new Float32Array(sr * 6); x.set(tone(2), 0); x.set(tone(2), sr * 4);
    const s = findSilences(x, sr, 0.5);
    expect(s.length).toBe(1); expect(s[0].start).toBeGreaterThan(1.9); expect(s[0].end).toBeLessThan(4.1); expect(s[0].end - s[0].start).toBeGreaterThan(1.7);
  });
  it('ignores short pauses', () => {
    const x = new Float32Array(sr * 3); x.set(tone(1), 0); x.set(tone(1.8), Math.round(sr * 1.2));
    expect(findSilences(x, sr, 0.5).length).toBe(0);
  });
});

describe('beats', () => {
  it('finds a 120 bpm click track', () => {
    const x = new Float32Array(sr * 16);
    for (let t = 0; t < 16; t += 0.5) { const s = Math.round(t * sr); for (let i = 0; i < 400; i++) x[s + i] = (1 - i / 400) * Math.sin(i * 0.4); }
    const r = detectBeats(x, sr);
    expect(Math.abs(r.bpm - 120)).toBeLessThan(2);
    expect(r.beats.length).toBeGreaterThan(25);
    expect(Math.abs(r.beats[2] - r.beats[1] - 0.5)).toBeLessThan(0.03);
  });
});

describe('denoise', () => {
  it('lowers steady noise while keeping speech-like tone', () => {
    const x = new Float32Array(sr * 4); for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * 0.05;
    const t = tone(1, 500); for (let i = 0; i < t.length; i++) x[sr + i] += t[i];
    const y = denoiseChannel(x, 1);
    const rms = (a: Float32Array, s: number, e: number) => Math.sqrt(a.slice(s, e).reduce((q, v) => q + v * v, 0) / (e - s));
    expect(rms(y, sr * 3, sr * 3.8)).toBeLessThan(rms(x, sr * 3, sr * 3.8) * 0.6);
    expect(rms(y, sr * 1.2, sr * 1.8)).toBeGreaterThan(rms(t, 0, sr) * 0.5);
  });
});

describe('captions', () => {
  const words = 'Hello everyone and welcome back. Today we are making a free video editor'.split(' ').map((w, i) => ({ text: w, start: i * 0.4, end: i * 0.4 + 0.35 }));
  it('splits at sentence ends and keeps lines short', () => {
    const l = groupWords(words);
    expect(l[0].text).toBe('Hello everyone and welcome back.');
    expect(l.every((x) => x.text.length <= 40)).toBe(true);
  });
  it('round trips SRT', () => {
    const l = groupWords(words); const back = parseSrt(formatSrt(l));
    expect(back.length).toBe(l.length); expect(back[0].text).toBe(l[0].text); expect(back[0].start).toBeCloseTo(l[0].start, 2);
  });
  it('adds one clip per line, or per word', () => {
    const l = groupWords(words);
    expect(addCaptions(newProject(), l, 'Classic').clips.length).toBe(l.length);
    expect(addCaptions(newProject(), l, 'Word by word').clips.length).toBe(words.length);
  });
});

describe('removeRanges', () => {
  const m: MediaItem = { id: 'v', name: 'v', kind: 'video', dur: 10, w: 100, h: 100, hasAudio: true };
  it('cuts two gaps and closes them', () => {
    const r = addMediaClip(addMedia(newProject(), m), m);
    const q = removeRanges(r.project, r.clip.id, [{ start: 2, end: 3 }, { start: 6, end: 8 }]);
    expect(duration(q)).toBeCloseTo(7);
    const cs = clipsOn(q, r.clip.trackId);
    expect(cs.length).toBe(3);
    expect(cs[1].in).toBeCloseTo(3); expect(cs[2].in).toBeCloseTo(8);
    expect(cs[1].start).toBeCloseTo(2); expect(cs[2].start).toBeCloseTo(5);
  });
});

import { beatMontage, countdown, introTitle, slideshow } from '../model/templates';
describe('templates', () => {
  const v: MediaItem = { id: 'v', name: 'v', kind: 'video', dur: 20, w: 100, h: 100, hasAudio: true };
  const img: MediaItem = { id: 'i', name: 'i', kind: 'image', dur: 3, w: 100, h: 100, hasAudio: false };
  it('slideshow keeps photos touching with transitions', () => {
    let p = addMedia(newProject(), img); p = addMediaClip(p, img).project; p = addMediaClip(p, img).project; p = addMediaClip(p, img).project;
    const q = slideshow(p, 2.5), cs = clipsOn(q, q.tracks.find((t) => t.kind === 'video')!.id);
    expect(cs.map((c) => c.start)).toEqual([0, 2.5, 5]); expect(cs[1].transitionIn?.type).toBe('Fade'); expect(cs[0].keyframes.scale?.length).toBe(2);
  });
  it('beat montage lines clips up with beats and continues each source', () => {
    let p = addMedia(newProject(), v); p = addMediaClip(p, v).project;
    const beats = Array.from({ length: 9 }, (_, i) => i * 0.5);
    const q = beatMontage(p, beats, 2), cs = clipsOn(q, q.tracks.find((t) => t.kind === 'video')!.id);
    expect(cs.length).toBe(4); expect(cs[0].dur).toBe(1); expect(cs[1].start).toBe(1); expect(cs[1].in).toBe(1);
  });
  it('title and countdown add text clips', () => {
    expect(introTitle(newProject(), 'Hi', 'there').clips.length).toBe(2);
    expect(countdown(newProject(), 3).clips.length).toBe(3);
  });
});
