import type { Project, Clip } from './types';
import { addDrawClip, addTrack, newProject, replaceClip } from './ops';
import { txt } from './templates';
import { FONTS } from './presets';

/** MeeForms "results film" file: counts and averages only, no personal data. Spec: MeeForms docs/FILM.md */
export interface FilmScene { kind: string; seconds?: number; [k: string]: unknown }
export interface Film { format: 'meeforms-film'; version: number; title: string; total: number; aspect: string; theme: { primaryColor: string; backgroundColor: string; textColor: string; fontFamily: string }; scenes: FilmScene[] }

const FONT: Record<string, number> = { system: 0, inter: 0, serif: 1, mono: 2, rounded: 4, humanist: 7, slab: 9, hand: 5, display: 3, condensed: 3 };
const hex = (v: unknown, d: string) => (typeof v === 'string' && /^#[0-9a-f]{3,8}$/i.test(v) ? v : d);
const str = (v: unknown, d = '') => (typeof v === 'string' ? v.slice(0, 200) : d);
const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

export function parseFilm(text: string): Film {
  let j: Record<string, unknown>;
  try { j = JSON.parse(text); } catch { throw new Error('That file is not a results film file.'); }
  if (j.format !== 'meeforms-film') throw new Error('That file is not a MeeForms results film file.');
  if (num(j.version) > 1) throw new Error('This film file is from a newer MeeForms. Update MeeCut and try again.');
  const t = (j.theme ?? {}) as Record<string, unknown>;
  const scenes = Array.isArray(j.scenes) ? (j.scenes as FilmScene[]).filter((s) => s && typeof s === 'object') : [];
  if (!scenes.length) throw new Error('The film file has no scenes.');
  return { format: 'meeforms-film', version: 1, title: str(j.title, 'Results'), total: num(j.total), aspect: ['9:16', '16:9', '1:1', '4:5'].includes(str(j.aspect)) ? str(j.aspect) : '9:16',
    theme: { primaryColor: hex(t.primaryColor, '#3b82f6'), backgroundColor: hex(t.backgroundColor, '#0b1220'), textColor: hex(t.textColor, '#ffffff'), fontFamily: str(t.fontFamily, 'system') }, scenes };
}

/** Lay the scenes out one after another on a fresh project. Unknown scene kinds are skipped. */
export function filmProject(f: Film): Project {
  const { primaryColor: pc, backgroundColor: bg, textColor: tc } = f.theme, font = FONTS[FONT[f.theme.fontFamily] ?? 0];
  let p: Project = { ...newProject(f.title, f.aspect), bg };
  let at = 0;
  // concurrent text lines need their own tracks, reused by every scene
  const textTracks = () => p.tracks.filter((k) => k.kind === 'text');
  const line = (k: number, text: string, start: number, dur: number, patch: Parameters<typeof txt>[4], extra: Partial<Clip> = {}) => {
    while (textTracks().length <= k) p = addTrack(p, 'text');
    p = txt(p, text, start, dur, { font, color: tc, bold: true, stroke: '', strokeW: 0, shadow: false, ...patch }, extra);
    const c = p.clips[p.clips.length - 1];
    p = replaceClip(p, { ...c, trackId: textTracks()[k].id });
  };
  const fade = { animOut: { type: 'Fade', dur: 0.3 } };
  for (const s of f.scenes) {
    const len = Math.min(15, Math.max(1.5, num(s.seconds, 4)));
    if (s.kind === 'title' || s.kind === 'outro') {
      line(0, str(s.title), at, len, { size: 0.08, color: s.kind === 'title' ? pc : tc, anim: 'pop' }, { y: -0.1, ...fade });
      if (str(s.subtitle)) line(1, str(s.subtitle), at + 0.3, len - 0.3, { size: 0.04, bold: false, anim: 'slide up' }, { y: 0.08, ...fade });
    } else if (s.kind === 'bars' && Array.isArray(s.bars)) {
      const bars = (s.bars as Record<string, unknown>[]).slice(0, 6), top = Math.max(0.01, ...bars.map((b) => num(b.share)));
      line(0, str(s.question), at, len, { size: 0.05, anim: 'fade' }, { y: -0.7, ...fade });
      const strokes = bars.map((b, i) => { const yf = 0.34 + i * 0.1, w = 0.8 * (num(b.share) / top); return { pts: Array.from({ length: 21 }, (_, n) => [0.1 + (w * n) / 20, yf]).flat(), color: i ? pc + 'cc' : pc, w: 0.026, kind: 'pen' as const }; });
      const r = addDrawClip(p, { strokes, reveal: Math.min(2.5, len * 0.5) }, at, len);
      p = replaceClip(r.project, { ...r.clip, start: at, dur: len });
      bars.forEach((b, i) => line(1 + i, `${str(b.label)}   ${Math.round(num(b.share) * 100)}%`, at + 0.3 + i * 0.15, len - 0.3 - i * 0.15, { size: 0.032, bold: false, anim: 'fade' }, { y: (0.34 + i * 0.1) * 2 - 1 - 0.07, ...fade }));
    } else if (s.kind === 'number') {
      line(0, str(s.question), at, len, { size: 0.045, anim: 'fade' }, { y: -0.45, ...fade });
      line(1, num(s.mean).toFixed(1), at + 0.2, len - 0.2, { size: 0.2, color: pc, anim: 'pop' }, { y: -0.05, ...fade });
      line(2, `lowest ${num(s.min)}   highest ${num(s.max)}   middle ${num(s.median)}`, at + 0.6, len - 0.6, { size: 0.028, bold: false, anim: 'fade' }, { y: 0.35, ...fade });
    } else continue;
    at += len;
  }
  return p;
}
