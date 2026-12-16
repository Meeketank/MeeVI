import type { Clip, Project } from './types';
import { addStickerClip, addTextClip, clipsOn, closeGaps, duration, replaceClip, trackForKind, newClip, uid } from './ops';
import { clipEnd, setKeyframe } from './time';

const mainTrack = (p: Project) => p.tracks.find((t) => t.kind === 'video')!;
export const txt = (p: Project, text: string, start: number, dur: number, patch: Partial<NonNullable<Clip['text']>>, extra: Partial<Clip> = {}) => {
  const r = addTextClip(p, text, start, dur);
  const c = { ...r.clip, start, dur, ...extra, text: { ...r.clip.text!, ...patch } };
  return replaceClip(r.project, c);
};

/** Big animated title over the first seconds. */
export function introTitle(p: Project, title: string, sub = ''): Project {
  let out = txt(p, title, 0.2, 3, { size: 0.09, color: '#ffffff', bold: true, stroke: '#000000', strokeW: 0.01, anim: 'pop' }, { y: -0.15, animOut: { type: 'Fade', dur: 0.4 } });
  if (sub) out = txt(out, sub, 0.6, 2.6, { size: 0.045, color: '#ffe600', bold: true, stroke: '#000000', strokeW: 0.006, anim: 'slide up' }, { y: 0.05, animOut: { type: 'Fade', dur: 0.4 } });
  return out;
}

/** Name tag in the lower left that slides in and out. */
export function lowerThird(p: Project, name: string, role: string, start: number): Project {
  let out = txt(p, name, start, 4, { size: 0.045, color: '#111111', bold: true, bg: '#ffffff', stroke: '', strokeW: 0, shadow: false, align: 'left' }, { x: -0.3, y: 0.55, animIn: { type: 'Slide left', dur: 0.45 }, animOut: { type: 'Slide right', dur: 0.4 } });
  if (role) out = txt(out, role, start + 0.15, 3.85, { size: 0.032, color: '#ffffff', bold: false, bg: '#3d6aa3', stroke: '', strokeW: 0, shadow: false, align: 'left' }, { x: -0.3, y: 0.62, animIn: { type: 'Slide left', dur: 0.45 }, animOut: { type: 'Slide right', dur: 0.4 } });
  return out;
}

/** Slow push on every picture, soft transitions, no gaps. */
export function slideshow(p: Project, perPhoto = 3, transition = 'Fade'): Project {
  const tid = mainTrack(p).id; let out = p;
  clipsOn(p, tid).forEach((c, i) => {
    let n: Clip = { ...c };
    if (c.kind === 'image') n.dur = perPhoto;
    n = { ...n, fit: 'cover', transitionIn: i === 0 ? undefined : { type: transition, dur: 0.5 } };
    const dir = i % 2 ? -1 : 1;
    n = setKeyframe(setKeyframe(n, 'scale', 0, 1), 'scale', n.dur, 1.14);
    n = setKeyframe(setKeyframe(n, 'x', 0, -0.03 * dir), 'x', n.dur, 0.03 * dir);
    out = replaceClip(out, n);
  });
  return closeGaps(out, tid);
}

/** Closing call to action: bell sticker and a line of text over the last seconds. */
export function callToAction(p: Project, text = 'Follow for more'): Project {
  const end = duration(p), start = Math.max(0, end - 3);
  let out = txt(p, text, start, end - start, { size: 0.065, color: '#ffffff', bold: true, stroke: '#000000', strokeW: 0.01, anim: 'pop' }, { y: 0.35 });
  const r = addStickerClip(out, 'svg:Bell', start, end - start);
  const bell = replaceClip(r.project, { ...r.clip, start, dur: end - start, y: 0.15, animLoop: { type: 'Swing', dur: 0 } });
  return bell;
}

export function countdown(p: Project, from = 3, at = 0): Project {
  let out = p;
  for (let i = 0; i < from; i++) out = txt(out, String(from - i), at + i, 1, { size: 0.35, color: '#ffffff', bold: true, stroke: '#3d6aa3', strokeW: 0.02, anim: 'pop' }, { animOut: { type: 'Zoom in', dur: 0.3 } });
  return out;
}

/** Cut the main track onto beats: sources take turns, each picking up where it left off. */
export function beatMontage(p: Project, beats: number[], every = 2): Project {
  const tid = mainTrack(p).id, src = clipsOn(p, tid).filter((c) => c.kind === 'video' || c.kind === 'image');
  if (!src.length || beats.length < every + 1) return p;
  const used = new Set(src.map((c) => c.id));
  const cursor = src.map((c) => c.in), out: Clip[] = [];
  const marks = beats.filter((_, i) => i % every === 0);
  for (let i = 0; i < marks.length - 1; i++) {
    const k = i % src.length, c = src[k], len = marks[i + 1] - marks[i];
    const media = p.media.find((m) => m.id === c.mediaId);
    const maxLen = c.kind === 'video' && media ? media.dur - cursor[k] : len;
    if (c.kind === 'video' && maxLen < len) cursor[k] = c.in;
    out.push({ ...c, id: uid('c'), start: marks[i], dur: len, in: c.kind === 'video' ? cursor[k] : 0, speed: 1, speedCurve: undefined, reverse: false, freeze: false, transitionIn: undefined, fit: 'cover', keyframes: {} });
    if (c.kind === 'video') cursor[k] += len;
  }
  return { ...p, clips: [...p.clips.filter((c) => !used.has(c.id)), ...out], updated: Date.now() };
}

void clipEnd; void trackForKind; void newClip;
