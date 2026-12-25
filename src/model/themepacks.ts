import type { Project, Clip } from './types';
import { addStickerClip, addTrack, clipsOn, duration, replaceClip } from './ops';
import { txt } from './templates';

export interface Pack {
  name: string; blurb: string; bg: string; look: string;
  font: number; // index into FONTS
  title: string; sub: string; accent: string; accent2: string;
  art: [string, string, string]; // illustration names placed around the frame
}

export const PACKS: Pack[] = [
  { name: 'Neon Nights', blurb: 'Dark city glow', bg: '#0a0420', look: 'Neon', font: 3, title: 'NIGHT OUT', sub: 'Lights on, volume up', accent: '#ff3df0', accent2: '#2ee6ff', art: ['Sparkle', 'Bolt', 'Music'] },
  { name: 'Sunset Beach', blurb: 'Warm golden hour', bg: '#1b0f2e', look: 'Sunset', font: 5, title: 'Golden Hour', sub: 'Salt, sand and sky', accent: '#ffb347', accent2: '#ff6a88', art: ['Sun', 'Palm', 'Wave'] },
  { name: 'Retro VHS', blurb: 'Tape grain and scanlines', bg: '#0d0d1a', look: 'Retro', font: 2, title: 'REWIND 1994', sub: 'Press play', accent: '#ffe600', accent2: '#ff3b3b', art: ['Play', 'Star', 'Music'] },
  { name: 'Minimal Mono', blurb: 'Clean black and white', bg: '#0b0b0b', look: 'Black and white', font: 0, title: 'Less, but better', sub: 'A simple story', accent: '#ffffff', accent2: '#9ca3af', art: ['Circle', 'Underline', 'Frame'] },
  { name: 'Pastel Dream', blurb: 'Soft, airy and kind', bg: '#2a1f3d', look: 'Pastel', font: 5, title: 'Soft Days', sub: 'Little things I love', accent: '#ffc2e2', accent2: '#c4b5fd', art: ['Cloud', 'Heart', 'Sparkle'] },
  { name: 'Cinema Gold', blurb: 'Trailer style drama', bg: '#050505', look: 'Cinematic', font: 8, title: 'COMING SOON', sub: 'A film by you', accent: '#f5c451', accent2: '#ffffff', art: ['Crown', 'Star', 'Camera'] },
  { name: 'Cyber Glitch', blurb: 'Tech and gaming', bg: '#050b1a', look: 'Cyber', font: 2, title: 'LEVEL UP', sub: 'Player one ready', accent: '#39ff88', accent2: '#a855f7', art: ['Gamepad', 'Bolt', 'Rocket'] },
  { name: 'Wedding Elegant', blurb: 'Soft romance', bg: '#1d1416', look: 'Warm', font: 1, title: 'Together Forever', sub: 'Save the date', accent: '#f6d6c4', accent2: '#fb7185', art: ['Rose', 'Heart', 'Ribbon'] },
  { name: 'Birthday Bash', blurb: 'Confetti and balloons', bg: '#1e1050', look: 'Pop', font: 6, title: 'Happy Birthday!', sub: 'Make a wish', accent: '#ffe14a', accent2: '#ff4d7e', art: ['Balloon', 'Cake', 'Burst'] },
  { name: 'Diwali Lights', blurb: 'Festival of lights', bg: '#1a0a05', look: 'Gold', font: 1, title: 'Happy Diwali', sub: 'Light up every home', accent: '#ffb020', accent2: '#ff5d2a', art: ['Diya', 'Sparkle', 'Flame'] },
  { name: 'Travel Postcard', blurb: 'Adventure diary', bg: '#0b1d2a', look: 'Travel', font: 4, title: 'Wish You Were Here', sub: 'Day 1 of the trip', accent: '#5eead4', accent2: '#fde68a', art: ['Mountain', 'Camera', 'Sun'] },
  { name: 'Nature Calm', blurb: 'Green and peaceful', bg: '#0d1f14', look: 'Summer', font: 4, title: 'Slow Down', sub: 'Breathe and look around', accent: '#86efac', accent2: '#fef08a', art: ['Leaf', 'Drop', 'Sun'] },
  { name: 'Space Odyssey', blurb: 'Stars and planets', bg: '#02030f', look: 'Night', font: 0, title: 'BEYOND', sub: 'Ten seconds to launch', accent: '#93c5fd', accent2: '#fbbf24', art: ['Planet', 'Rocket', 'Moon'] },
  { name: 'Champion', blurb: 'Sports and wins', bg: '#0a1a12', look: 'Blockbuster', font: 3, title: 'CHAMPIONS', sub: 'Never stop', accent: '#fbbf24', accent2: '#ef4444', art: ['Trophy', 'Flame', 'Star'] },
];

/** One tap theme: background, colour look on the main track, a styled title and subtitle, and three floating illustrations. */
export function applyTheme(p: Project, t: Pack, title = t.title, sub = t.sub): Project {
  const { LOOKS, FONTS } = themeDeps();
  const tid = p.tracks.find((k) => k.kind === 'video')!.id;
  let out: Project = { ...p, bg: t.bg };
  for (const c of clipsOn(out, tid)) out = replaceClip(out, { ...c, filter: { ...c.filter, ...LOOKS[t.look], preset: t.look } });
  const end = Math.max(duration(out), 4), len = Math.min(end, 4);
  const font = FONTS[t.font];
  out = txt(out, title, 0.2, len, { font, size: 0.085, color: t.accent, color2: t.accent2, bold: true, stroke: t.bg, strokeW: 0.008, anim: 'pop', upper: false }, { y: -0.12, animOut: { type: 'Fade', dur: 0.4 } });
  const lastClip = (q: Project) => q.clips[q.clips.length - 1];
  const moveToNewTrack = (q: Project, kind: 'text' | 'sticker') => { const q2 = addTrack(q, kind); const tr = q2.tracks.filter((k) => k.kind === kind).pop()!; return replaceClip(q2, { ...lastClip(q2), trackId: tr.id }); };
  if (sub) out = moveToNewTrack(txt(out, sub, 0.6, len - 0.4, { font, size: 0.04, color: '#ffffff', bold: false, stroke: '', strokeW: 0, bg: '', anim: 'slide up', spacing: 0.08 }, { y: 0.02, animOut: { type: 'Fade', dur: 0.4 } }), 'text');
  const spots: [number, number][] = [[-0.62, -0.7], [0.62, -0.62], [0.5, 0.72]];
  t.art.forEach((name, i) => {
    const r = addStickerClip(out, `svg:${name}`, 0, end);
    const c: Clip = { ...r.clip, start: 0, dur: end, x: spots[i][0], y: spots[i][1], scale: 0.6 + (i === 1 ? 0.2 : 0), animIn: { type: 'Pop', dur: 0.5 }, animLoop: { type: ['Float', 'Pulse', 'Wobble'][i], dur: 0 } };
    out = replaceClip(r.project, c);
    if (i) out = moveToNewTrack(out, 'sticker');
  });
  return out;
}

import { LOOKS, FONTS } from './presets';
const themeDeps = () => ({ LOOKS, FONTS });
