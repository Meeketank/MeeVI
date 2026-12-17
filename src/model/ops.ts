import type { Blend, Clip, ClipKind, Filter, MediaItem, Project, Track, TrackKind } from './types';
import { clampSide, PRESET_BY_ID } from './sizes';
import { clipEnd, clipSourceLen, sourceSpan } from './time';

let counter = 0;
export const uid = (p = 'id') => `${p}_${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

export const NO_FILTER: Filter = { brightness: 1, contrast: 1, saturation: 1, hue: 0, blur: 0, sepia: 0, gray: 0, temperature: 0, vignette: 0, preset: '' };

export const ASPECTS: Record<string, { w: number; h: number; label: string }> = {
  '9:16': { w: 1080, h: 1920, label: '9:16 Reels, Shorts' },
  '16:9': { w: 1920, h: 1080, label: '16:9 YouTube' },
  '1:1': { w: 1080, h: 1080, label: '1:1 Square' },
  '4:5': { w: 1080, h: 1350, label: '4:5 Feed' },
  '4:3': { w: 1440, h: 1080, label: '4:3 Classic' },
  '21:9': { w: 2520, h: 1080, label: '21:9 Cinema' },
};

const TRACK_ORDER: [TrackKind, string][] = [
  ['text', 'Text'], ['sticker', 'Stickers'], ['overlay', 'Overlay'], ['video', 'Main video'], ['audio', 'Audio'], ['music', 'Music'],
];

export function newProject(name = 'Untitled', aspect: string | { w: number; h: number } = '9:16'): Project {
  const a = typeof aspect === 'string' ? ASPECTS[aspect] ?? PRESET_BY_ID[aspect] ?? ASPECTS['9:16'] : aspect;
  return {
    id: uid('p'), name, w: a.w, h: a.h, fps: 30, bg: '#000000',
    tracks: TRACK_ORDER.map(([kind, n]) => ({ id: uid('t'), kind, name: n, muted: false, locked: false, hidden: false })),
    clips: [], media: [], markers: [], updated: Date.now(),
  };
}

export function newClip(trackId: string, kind: ClipKind, start: number, dur: number, extra: Partial<Clip> = {}): Clip {
  return {
    id: uid('c'), trackId, kind, start, dur, in: 0, speed: 1, reverse: false, freeze: false,
    x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, flipX: false, flipY: false, fit: 'contain',
    crop: { l: 0, t: 0, r: 0, b: 0 }, keyframes: {}, filter: { ...NO_FILTER }, masks: [],
    volume: 1, fadeIn: 0, fadeOut: 0, muted: false, denoise: false,
    blend: 'normal', shape: 'rect', radius: 0.12, border: null, shadow: null, animIn: null, animOut: null, animLoop: null, fx: [], bgFill: 'none', ...extra,
  };
}

export const trackOf = (p: Project, id: string) => p.tracks.find((t) => t.id === id);
export const clipsOn = (p: Project, trackId: string) => p.clips.filter((c) => c.trackId === trackId).sort((a, b) => a.start - b.start);
export const duration = (p: Project) => p.clips.reduce((m, c) => Math.max(m, clipEnd(c)), 0);
export const getClip = (p: Project, id: string) => p.clips.find((c) => c.id === id);

const touch = (p: Project): Project => ({ ...p, updated: Date.now() });
const setClips = (p: Project, clips: Clip[]) => touch({ ...p, clips });
export const replaceClip = (p: Project, c: Clip) => setClips(p, p.clips.map((x) => (x.id === c.id ? c : x)));

/** Nearest start >= 0 where a clip of `dur` does not overlap its track neighbours. */
export function freeStart(p: Project, trackId: string, dur: number, want: number, ignore?: string): number {
  const others = clipsOn(p, trackId).filter((c) => c.id !== ignore);
  const fits = (s: number) => s >= 0 && others.every((o) => s + dur <= o.start + 1e-6 || s >= clipEnd(o) - 1e-6);
  if (fits(want)) return Math.max(0, want);
  const cands = [0, ...others.flatMap((o) => [clipEnd(o), o.start - dur])].filter(fits);
  return cands.sort((a, b) => Math.abs(a - want) - Math.abs(b - want))[0] ?? clipEnd(others[others.length - 1]);
}

export function trackForKind(p: Project, kind: ClipKind): Track {
  const want: TrackKind = kind === 'text' ? 'text' : kind === 'sticker' ? 'sticker' : kind === 'audio' ? 'audio' : 'video';
  return p.tracks.find((t) => t.kind === want)!;
}

export function addTrack(p: Project, kind: TrackKind): Project {
  const same = p.tracks.filter((t) => t.kind === kind).length;
  const t: Track = { id: uid('t'), kind, name: `${TRACK_ORDER.find((x) => x[0] === kind)![1]} ${same + 1}`, muted: false, locked: false, hidden: false };
  const idx = p.tracks.map((x) => x.kind).lastIndexOf(kind);
  const tracks = [...p.tracks]; tracks.splice(idx + 1, 0, t);
  return touch({ ...p, tracks });
}

export function addMedia(p: Project, m: MediaItem): Project { return touch({ ...p, media: [...p.media, m] }); }

/** Put a media item on a track at `start` (or the end of the track). */
export function addMediaClip(p: Project, m: MediaItem, trackId?: string, start?: number): { project: Project; clip: Clip } {
  const track = trackId ? trackOf(p, trackId)! : m.kind === 'audio' ? p.tracks.find((t) => t.kind === 'music')! : p.tracks.find((t) => t.kind === 'video')!;
  const dur = m.kind === 'image' ? 3 : m.dur;
  const s = freeStart(p, track.id, dur, start ?? clipsOn(p, track.id).reduce((e, c) => Math.max(e, clipEnd(c)), 0));
  const kind: ClipKind = m.kind;
  const clip = newClip(track.id, kind, s, dur, { mediaId: m.id, fit: track.kind === 'video' ? 'contain' : 'contain', scale: track.kind === 'overlay' ? 0.5 : 1 });
  return { project: setClips(p, [...p.clips, clip]), clip };
}

export function addTextClip(p: Project, text: string, start: number, dur = 3): { project: Project; clip: Clip } {
  const track = trackForKind(p, 'text');
  const clip = newClip(track.id, 'text', freeStart(p, track.id, dur, start), dur, {
    text: { text, font: 'Inter, system-ui, sans-serif', size: 0.07, color: '#ffffff', bold: true, italic: false, align: 'center', stroke: '#000000', strokeW: 0.006, bg: '', shadow: true, anim: 'none' },
  });
  return { project: setClips(p, [...p.clips, clip]), clip };
}

export function addStickerClip(p: Project, emoji: string, start: number, dur = 3): { project: Project; clip: Clip } {
  const track = trackForKind(p, 'sticker');
  const clip = newClip(track.id, 'sticker', freeStart(p, track.id, dur, start), dur, { emoji, scale: 1 });
  return { project: setClips(p, [...p.clips, clip]), clip };
}

export function addDrawClip(p: Project, draw: import('./types').Drawing, start: number, dur = 4): { project: Project; clip: Clip } {
  const track = trackForKind(p, 'sticker');
  const clip = newClip(track.id, 'sticker', freeStart(p, track.id, dur, start), dur, { draw, scale: 1 });
  return { project: setClips(p, [...p.clips, clip]), clip };
}

export function deleteClip(p: Project, id: string, ripple = false): Project {
  const c = getClip(p, id); if (!c) return p;
  let clips = p.clips.filter((x) => x.id !== id);
  if (ripple) clips = clips.map((x) => (x.trackId === c.trackId && x.start >= clipEnd(c) - 1e-6 ? { ...x, start: x.start - c.dur } : x));
  return setClips(p, clips);
}

export function moveClip(p: Project, id: string, start: number, trackId?: string): Project {
  const c = getClip(p, id); if (!c) return p;
  const tid = trackId ?? c.trackId;
  const target = trackOf(p, tid); if (!target || target.locked) return p;
  const ok = (k: ClipKind, tk: string) => (k === 'audio' ? ['audio', 'music'].includes(tk) : k === 'text' ? tk === 'text' : k === 'sticker' ? tk === 'sticker' : ['video', 'overlay'].includes(tk));
  const t2 = ok(c.kind, target.kind) ? tid : c.trackId;
  return replaceClip(p, { ...c, trackId: t2, start: freeStart(p, t2, c.dur, Math.max(0, start), id) });
}

/** Split at timeline time t. Both halves keep source continuity. */
export function splitClip(p: Project, id: string, t: number): Project {
  const c = getClip(p, id); if (!c) return p;
  const local = t - c.start;
  if (local <= 0.01 || local >= c.dur - 0.01) return p;
  const left: Clip = { ...c, dur: local };
  const right: Clip = { ...c, id: uid('c'), start: t, dur: c.dur - local, transitionIn: undefined, fadeIn: 0 };
  const consumed = sourceSpan(c, local);
  if (c.speedCurve?.length) {
    const u = local / c.dur;
    const cut = (pts: typeof c.speedCurve, from: number, to: number) => {
      const at = (x: number) => interpSpeed(pts, x);
      const mid = pts.filter((q) => q.t > from && q.t < to).map((q) => ({ t: (q.t - from) / (to - from), v: q.v }));
      return [{ t: 0, v: at(from) }, ...mid, { t: 1, v: at(to) }];
    };
    left.speedCurve = cut(c.speedCurve, 0, u); right.speedCurve = cut(c.speedCurve, u, 1);
  }
  if (c.kind === 'video' || c.kind === 'audio') {
    if (!c.reverse && !c.freeze) right.in = c.in + consumed;
    else if (c.reverse) left.in = c.in + sourceSpan(c, c.dur) - consumed; // left half is the later source part when reversed
  }
  right.fadeOut = c.fadeOut; left.fadeOut = 0;
  right.keyframes = shiftKf(c.keyframes, local); 
  const clips = p.clips.flatMap((x) => (x.id === id ? [left, right] : [x]));
  return setClips(p, clips);
}
function interpSpeed(pts: { t: number; v: number }[], u: number) {
  if (u <= pts[0].t) return pts[0].v;
  for (let i = 0; i < pts.length - 1; i++) if (u <= pts[i + 1].t) return pts[i].v + ((pts[i + 1].v - pts[i].v) * (u - pts[i].t)) / (pts[i + 1].t - pts[i].t || 1);
  return pts[pts.length - 1].v;
}
function shiftKf(k: Clip['keyframes'], by: number): Clip['keyframes'] {
  const out: Clip['keyframes'] = {};
  for (const [p, list] of Object.entries(k)) out[p as keyof typeof out] = list!.map((q) => ({ ...q, t: Math.max(0, q.t - by) }));
  return out;
}

/** Trim the left (start) or right (end) edge to timeline time t. */
export function trimClip(p: Project, id: string, edge: 'start' | 'end', t: number): Project {
  const c = getClip(p, id); if (!c) return p;
  const free = clipsOn(p, c.trackId).filter((o) => o.id !== id);
  const limited = c.kind === 'video' || c.kind === 'audio';
  const total = limited ? maxDur(p, c) : Infinity;
  if (edge === 'end') {
    const prevLimit = free.filter((o) => o.start >= clipEnd(c) - 1e-6).reduce((m, o) => Math.min(m, o.start), Infinity);
    const end = Math.min(Math.max(t, c.start + 0.05), prevLimit, c.start + (limited ? total : Infinity));
    return replaceClip(p, { ...c, dur: end - c.start });
  }
  const lo = free.filter((o) => clipEnd(o) <= c.start + 1e-6).reduce((m, o) => Math.max(m, clipEnd(o)), 0);
  const ns = Math.min(Math.max(t, lo), clipEnd(c) - 0.05);
  const shift = ns - c.start;
  const next: Clip = { ...c, start: ns, dur: c.dur - shift, keyframes: shiftKf(c.keyframes, shift) };
  if (limited && !c.reverse && !c.freeze) next.in = Math.max(0, c.in + sourceSpan(c, shift));
  return replaceClip(p, next);
}
function maxDur(p: Project, c: Clip): number {
  const m = p.media.find((x) => x.id === c.mediaId); if (!m) return Infinity;
  const avail = c.reverse ? c.in + clipSourceLen(c) : m.dur - c.in;
  const ratio = clipSourceLen(c) / c.dur || 1;
  return Math.max(0.05, c.reverse ? c.dur : avail / ratio);
}

export function duplicateClip(p: Project, id: string): Project {
  const c = getClip(p, id); if (!c) return p;
  const n: Clip = { ...c, id: uid('c'), start: freeStart(p, c.trackId, c.dur, clipEnd(c)) };
  return setClips(p, [...p.clips, n]);
}

/** Change constant speed, keeping source range: timeline duration scales. */
export function setSpeed(p: Project, id: string, speed: number): Project {
  const c = getClip(p, id); if (!c) return p;
  const s = Math.min(100, Math.max(0.05, speed));
  const src = clipSourceLen(c);
  const dur = src / s;
  const room = clipsOn(p, c.trackId).filter((o) => o.id !== id && o.start >= clipEnd(c) - 1e-6).reduce((m, o) => Math.min(m, o.start), Infinity);
  return replaceClip(p, { ...c, speed: s, speedCurve: undefined, dur: Math.min(dur, room - c.start) });
}

export function toggleReverse(p: Project, id: string): Project { const c = getClip(p, id); return c ? replaceClip(p, { ...c, reverse: !c.reverse }) : p; }

/** Hold the frame at timeline time t for `hold` seconds, splitting the clip around it. */
export function freezeFrame(p: Project, id: string, t: number, hold = 2): Project {
  const c = getClip(p, id); if (!c || c.kind !== 'video') return p;
  let q = splitClip(p, id, t);
  const right = q.clips.find((x) => x.start >= t - 1e-6 && x.id !== id && x.trackId === c.trackId && Math.abs(x.start - t) < 1e-6);
  if (!right) return p;
  const src = sourceTimeAt(c, t - c.start);
  const still: Clip = { ...c, id: uid('c'), start: t, dur: hold, freeze: true, in: src, speed: 1, speedCurve: undefined, reverse: false, transitionIn: undefined, fadeIn: 0, fadeOut: 0, muted: true, keyframes: {} };
  q = setClips(q, q.clips.map((x) => (x.trackId === c.trackId && x.start >= t - 1e-6 ? { ...x, start: x.start + hold } : x)));
  return setClips(q, [...q.clips, still]);
}
import { sourceTime as sourceTimeAt } from './time';

export function setClipProps(p: Project, id: string, patch: Partial<Clip>): Project { const c = getClip(p, id); return c ? replaceClip(p, { ...c, ...patch }) : p; }

/** Timeline times that clip edges and the playhead can snap to. */
export function snapPoints(p: Project, ignore?: string): number[] {
  const s = new Set<number>([0, ...p.markers]);
  for (const c of p.clips) if (c.id !== ignore) { s.add(c.start); s.add(clipEnd(c)); }
  return [...s].sort((a, b) => a - b);
}
export function snap(points: number[], t: number, within: number): number {
  let best = t, d = within;
  for (const q of points) if (Math.abs(q - t) < d) { d = Math.abs(q - t); best = q; }
  return best;
}

/** Make pieces adjacent on the main track close their gaps (ripple). */
export function closeGaps(p: Project, trackId: string): Project {
  let at = 0;
  const m = new Map(clipsOn(p, trackId).map((c) => { const n = { ...c, start: at }; at += c.dur; return [c.id, n] as const; }));
  return setClips(p, p.clips.map((c) => m.get(c.id) ?? c));
}

export function setSize(p: Project, w: number, h: number): Project { return touch({ ...p, w: clampSide(w), h: clampSide(h) }); }
export function setAspect(p: Project, key: string): Project {
  const a = ASPECTS[key] ?? PRESET_BY_ID[key]; return a ? touch({ ...p, w: a.w, h: a.h }) : p;
}

export interface Cell { x: number; y: number; w: number; h: number } // fractions of the canvas
export const LAYOUTS: Record<string, { cells: Cell[]; style?: 'pip' }> = {
  'Split top and bottom': { cells: [{ x: 0, y: 0, w: 1, h: 0.5 }, { x: 0, y: 0.5, w: 1, h: 0.5 }] },
  'Split left and right': { cells: [{ x: 0, y: 0, w: 0.5, h: 1 }, { x: 0.5, y: 0, w: 0.5, h: 1 }] },
  'Three columns': { cells: [0, 1, 2].map((i) => ({ x: i / 3, y: 0, w: 1 / 3, h: 1 })) },
  'Three rows': { cells: [0, 1, 2].map((i) => ({ x: 0, y: i / 3, w: 1, h: 1 / 3 })) },
  'Grid 2 by 2': { cells: [{ x: 0, y: 0, w: 0.5, h: 0.5 }, { x: 0.5, y: 0, w: 0.5, h: 0.5 }, { x: 0, y: 0.5, w: 0.5, h: 0.5 }, { x: 0.5, y: 0.5, w: 0.5, h: 0.5 }] },
  'Big and two small': { cells: [{ x: 0, y: 0, w: 1, h: 0.66 }, { x: 0, y: 0.66, w: 0.5, h: 0.34 }, { x: 0.5, y: 0.66, w: 0.5, h: 0.34 }] },
  'Picture in picture, bottom right': { style: 'pip', cells: [{ x: 0, y: 0, w: 1, h: 1 }, { x: 0.62, y: 0.7, w: 0.34, h: 0.26 }] },
  'Picture in picture, top left': { style: 'pip', cells: [{ x: 0, y: 0, w: 1, h: 1 }, { x: 0.04, y: 0.04, w: 0.34, h: 0.26 }] },
  'Picture in picture, top right': { style: 'pip', cells: [{ x: 0, y: 0, w: 1, h: 1 }, { x: 0.62, y: 0.04, w: 0.34, h: 0.26 }] },
  'Picture in picture, bottom left': { style: 'pip', cells: [{ x: 0, y: 0, w: 1, h: 1 }, { x: 0.04, y: 0.7, w: 0.34, h: 0.26 }] },
};

/** Put clips into the cells of a layout, cropping each to fill its cell. Clips are laid out in the order given. */
export function applyLayout(p: Project, ids: string[], name: string, gap = 0): Project {
  const lay = LAYOUTS[name]; if (!lay) return p;
  let out = p;
  ids.slice(0, lay.cells.length).forEach((id, i) => {
    const c = getClip(out, id); if (!c) return;
    const m = out.media.find((q) => q.id === c.mediaId); const raw = lay.cells[i], g = lay.style === 'pip' ? 0 : gap / 2;
    const cell = { x: raw.x + g, y: raw.y + g, w: raw.w - g * 2, h: raw.h - g * 2 };
    const sw = m?.w || p.w, sh = m?.h || p.h, ca = (cell.w * p.w) / (cell.h * p.h), sa = sw / sh;
    const crop = { l: 0, t: 0, r: 0, b: 0 };
    if (sa > ca) { const cut = (1 - ca / sa) / 2; crop.l = cut; crop.r = cut; } else { const cut = (1 - sa / ca) / 2; crop.t = cut; crop.b = cut; }
    const cw = sw * (1 - crop.l - crop.r), ch = sh * (1 - crop.t - crop.b), k = Math.min(p.w / cw, p.h / ch);
    const scale = (cell.w * p.w) / (cw * k);
    const pip = lay.style === 'pip' && i > 0;
    out = replaceClip(out, { ...c, crop, fit: 'contain', scale, x: (cell.x + cell.w / 2) * 2 - 1, y: (cell.y + cell.h / 2) * 2 - 1, rotation: 0, keyframes: {},
      shape: pip ? 'rounded' : 'rect', border: pip ? { w: 1.2, color: '#ffffff' } : null, shadow: pip ? { blur: 1, x: 0, y: 0.4, color: 'rgba(0,0,0,.5)' } : null });
  });
  return out;
}

/** Remove time ranges (timeline seconds) from the clip, closing the gaps. Ranges must not overlap. */
export function removeRanges(p: Project, clipId: string, ranges: { start: number; end: number }[]): Project {
  let out = p;
  const sorted = [...ranges].sort((a, b) => b.start - a.start); // last first so earlier times stay valid
  for (const r of sorted) {
    const track = getClip(out, clipId)?.trackId;
    const hit = out.clips.find((c) => c.trackId === track && r.start >= c.start - 1e-6 && r.end <= clipEnd(c) + 1e-6 && (c.id === clipId || c.mediaId === getClip(p, clipId)?.mediaId));
    if (!hit) continue;
    let q = splitClip(out, hit.id, r.end);
    const left = q.clips.find((c) => c.trackId === hit.trackId && Math.abs(clipEnd(c) - r.end) < 1e-6 && c.start < r.end);
    if (!left) { q = out; continue; }
    q = splitClip(q, left.id, r.start);
    const mid = q.clips.find((c) => c.trackId === hit.trackId && Math.abs(c.start - r.start) < 1e-6 && Math.abs(clipEnd(c) - r.end) < 1e-6);
    out = mid ? deleteClip(q, mid.id, true) : q;
  }
  return out;
}

/** Join clip b straight after clip a with a transition that blends the two. */
export function joinClips(p: Project, aId: string, bId: string, type: string, dur: number): Project {
  const a = getClip(p, aId), b = getClip(p, bId); if (!a || !b || a.id === b.id) return p;
  const moved = moveClip(p, b.id, clipEnd(a), a.trackId), nb = getClip(moved, b.id)!;
  return replaceClip(moved, { ...nb, transitionIn: type === 'None' ? undefined : { type, dur: Math.min(dur, nb.dur, a.dur) } });
}

/** Lay clip b over clip a on its own layer so the two pictures mix, starting together. */
export function blendClips(p: Project, aId: string, bId: string, blend: Blend, opacity: number): Project {
  const a = getClip(p, aId), b = getClip(p, bId); if (!a || !b || a.id === b.id) return p;
  let q = p;
  const hasLayer = (t: Track) => t.kind === 'overlay' && !q.clips.some((c) => c.trackId === t.id && c.id !== b.id && c.start < a.start + a.dur && clipEnd(c) > a.start);
  let lane = q.tracks.find(hasLayer);
  if (!lane) { q = addTrack(q, 'overlay'); lane = q.tracks.filter((t) => t.kind === 'overlay').pop()!; }
  const nb: Clip = { ...b, trackId: lane.id, start: a.start, dur: Math.min(b.dur, a.dur), fit: 'cover', blend, opacity, transitionIn: undefined };
  return replaceClip(q, nb);
}

/** Copy of a clip placed at time t on its own track (or the nearest free spot). */
export function pasteClip(p: Project, src: Clip, t: number): { project: Project; clip: Clip } {
  const track = trackOf(p, src.trackId) ? src.trackId : trackForKind(p, src.kind).id;
  const clip: Clip = { ...src, id: uid('c'), trackId: track, start: freeStart(p, track, src.dur, t), transitionIn: undefined };
  return { project: setClips(p, [...p.clips, clip]), clip };
}

/** Split the sound of a video onto the audio track and mute the picture's own sound. */
export function extractAudio(p: Project, id: string): Project {
  const c = getClip(p, id); if (!c || c.kind !== 'video' || !c.mediaId) return p;
  const track = p.tracks.find((t) => t.kind === 'audio')!;
  const a = newClip(track.id, 'audio', freeStart(p, track.id, c.dur, c.start), c.dur, { mediaId: c.mediaId, in: c.in, speed: c.speed, speedCurve: c.speedCurve, reverse: c.reverse, volume: c.volume, fadeIn: c.fadeIn, fadeOut: c.fadeOut, denoise: c.denoise, afx: c.afx });
  return replaceClip(setClips(p, [...p.clips, a]), { ...c, muted: true });
}

export function deleteClips(p: Project, ids: string[], ripple = false): Project { return ids.reduce((q, id) => deleteClip(q, id, ripple), p); }

/** Set several clips to given start times at once (group drag). Nothing is allowed to go before 0. */
export function setStarts(p: Project, starts: Record<string, number>): Project {
  const low = Math.min(0, ...Object.values(starts)), shift = -low;
  return setClips(p, p.clips.map((c) => (c.id in starts ? { ...c, start: starts[c.id] + shift } : c)));
}

/** Slip edit: change which part of the source plays, keeping the clip's place and length. */
export function slipClip(p: Project, id: string, delta: number): Project {
  const c = getClip(p, id); if (!c || (c.kind !== 'video' && c.kind !== 'audio')) return p;
  const med = p.media.find((m) => m.id === c.mediaId), room = med ? Math.max(0, med.dur - c.dur * c.speed) : Infinity;
  return replaceClip(p, { ...c, in: Math.min(room, Math.max(0, c.in + delta)) });
}

/** Roll edit: move the cut between a clip and the one right after it, so total length stays the same. */
export function rollEdit(p: Project, id: string, delta: number): Project {
  const a = getClip(p, id); if (!a) return p;
  const b = p.clips.find((o) => o.trackId === a.trackId && o.id !== a.id && Math.abs(o.start - (a.start + a.dur)) < 0.06); if (!b) return p;
  const ma = p.media.find((m) => m.id === a.mediaId), aRoom = ma && (a.kind === 'video' || a.kind === 'audio') ? ma.dur - a.in - a.dur * a.speed : Infinity;
  const d = Math.max(Math.max(-(a.dur - 0.1), -(b.speed ? b.in / b.speed : 0)), Math.min(Math.min(b.dur - 0.1, aRoom / (a.speed || 1)), delta));
  if (Math.abs(d) < 1e-6) return p;
  return replaceClip(replaceClip(p, { ...a, dur: a.dur + d }), { ...b, start: b.start + d, dur: b.dur - d, in: b.in + d * b.speed });
}

/** Slide edit: move a clip along the track; the clip before it grows or shrinks and the clip after it starts later or earlier. */
export function slideEdit(p: Project, id: string, delta: number): Project {
  const c = getClip(p, id); if (!c) return p;
  const prev = p.clips.find((o) => o.trackId === c.trackId && o.id !== id && Math.abs(o.start + o.dur - c.start) < 0.06), next = p.clips.find((o) => o.trackId === c.trackId && o.id !== id && Math.abs(o.start - (c.start + c.dur)) < 0.06);
  if (!prev && !next) return p;
  const mp = prev && p.media.find((m) => m.id === prev.mediaId), room = (prev && mp && (prev.kind === 'video' || prev.kind === 'audio') ? (mp.dur - prev.in - prev.dur * prev.speed) / (prev.speed || 1) : Infinity);
  const d = Math.max(prev ? -(prev.dur - 0.1) : -c.start, next ? -(next.in / (next.speed || 1)) : -Infinity, Math.min(next ? next.dur - 0.1 : Infinity, room, delta));
  if (Math.abs(d) < 1e-6) return p;
  let q = replaceClip(p, { ...c, start: c.start + d });
  if (prev) q = replaceClip(q, { ...prev, dur: prev.dur + d });
  if (next) q = replaceClip(q, { ...next, start: next.start + d, dur: next.dur - d, in: next.in + d * next.speed });
  return q;
}
