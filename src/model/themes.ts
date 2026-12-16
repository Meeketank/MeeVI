import type { Project } from './types';
import { newProject } from './ops';
import { addStickerClip, replaceClip } from './ops';
import { txt } from './templates';

export interface Theme { id: string; name: string; note: string; w: number; h: number; build: () => Project }
const base = (name: string, w: number, h: number, bg: string) => ({ ...newProject(name, { w, h }), bg });
const emoji = (p: Project, e: string, at: number, dur: number, x: number, y: number, scale = 1) => { const r = addStickerClip(p, e, at, dur); return replaceClip(r.project, { ...r.clip, start: at, dur, x, y, scale }); };
const W = '#ffffff', NOSTROKE = { stroke: '', strokeW: 0 };

/** Ready-made starting points: canvas, background and editable text. They hold no stock footage, so drop your own clips on the main track. */
export const THEMES: Theme[] = [
  { id: 'vlog', name: 'Travel vlog', note: 'Title, place tag, outro', w: 1080, h: 1920, build: () => {
    let p = base('Travel vlog', 1080, 1920, '#10202d');
    p = txt(p, 'MY TRIP', 0.2, 4, { size: 0.085, color: W, bold: true, spacing: 0.12, anim: 'fade', ...NOSTROKE, shadow: false }, { y: -0.1 });
    p = txt(p, 'Lisbon, Portugal', 0.7, 3.5, { size: 0.04, color: '#9fb6cc', bold: false, spacing: 0.08, anim: 'slide up', ...NOSTROKE, shadow: false }, { y: 0.02 });
    return txt(p, 'Follow for the next stop', 6, 3, { size: 0.045, color: W, bold: true, anim: 'pop', ...NOSTROKE, shadow: false }, { y: 0.55 });
  } },
  { id: 'product', name: 'Product promo', note: 'Clean light offer card', w: 1080, h: 1080, build: () => {
    let p = base('Product promo', 1080, 1080, '#f2efe9');
    p = txt(p, 'NEW', 0.2, 5, { size: 0.16, color: '#1b1b1b', bold: true, spacing: 0.04, anim: 'pop', ...NOSTROKE, shadow: false }, { y: -0.25 });
    p = txt(p, 'Your product name', 0.5, 4.7, { size: 0.06, color: '#3b3b3b', bold: false, anim: 'slide up', ...NOSTROKE, shadow: false }, { y: 0 });
    return txt(p, 'Order today', 1, 4.2, { size: 0.045, color: W, bold: true, bg: '#1b1b1b', anim: 'fade', ...NOSTROKE, shadow: false }, { y: 0.4 });
  } },
  { id: 'quote', name: 'Quote card', note: 'Big quote and author', w: 1080, h: 1350, build: () => {
    let p = base('Quote card', 1080, 1350, '#14181f');
    p = txt(p, '"The best way to predict the future is to make it."', 0.2, 6, { size: 0.058, color: '#eef1f5', bold: true, anim: 'fade', lineHeight: 1.4, ...NOSTROKE, shadow: false }, { y: -0.05 });
    return txt(p, 'Author name', 1, 5, { size: 0.036, color: '#7f93ad', bold: false, spacing: 0.1, upper: true, anim: 'fade', ...NOSTROKE, shadow: false }, { y: 0.35 });
  } },
  { id: 'cinema', name: 'Cinematic title', note: 'Wide, spaced title', w: 1920, h: 1080, build: () => {
    let p = base('Cinematic title', 1920, 1080, '#000000');
    p = txt(p, 'THE LONG ROAD', 0.5, 5, { size: 0.085, color: '#e8e2d4', bold: false, spacing: 0.35, anim: 'fade', ...NOSTROKE, shadow: false }, { y: -0.02 });
    return txt(p, 'A film by you', 1.5, 4, { size: 0.03, color: '#8c8777', bold: false, spacing: 0.3, upper: true, anim: 'fade', ...NOSTROKE, shadow: false }, { y: 0.14 });
  } },
  { id: 'birthday', name: 'Birthday', note: 'Greeting with stickers', w: 1080, h: 1920, build: () => {
    let p = base('Birthday', 1080, 1920, '#241b36');
    p = txt(p, 'Happy Birthday', 0.2, 6, { size: 0.085, color: W, bold: true, anim: 'pop', ...NOSTROKE, shadow: false }, { y: -0.12 });
    p = txt(p, 'Name goes here', 0.8, 5.4, { size: 0.06, color: '#e6c36a', bold: true, anim: 'slide up', ...NOSTROKE, shadow: false }, { y: 0.02 });
    p = emoji(p, '🎂', 0.4, 5.8, -0.35, 0.4, 1.6); return emoji(p, '🎉', 0.6, 5.6, 0.35, 0.4, 1.6);
  } },
  { id: 'podcast', name: 'Podcast clip', note: 'Episode title and caption space', w: 1080, h: 1080, build: () => {
    let p = base('Podcast clip', 1080, 1080, '#0f1a24');
    p = txt(p, 'EPISODE 12', 0.2, 6, { size: 0.04, color: '#5b8fd6', bold: true, spacing: 0.2, anim: 'fade', ...NOSTROKE, shadow: false }, { y: -0.5 });
    p = txt(p, 'Episode title goes here', 0.4, 5.8, { size: 0.07, color: W, bold: true, anim: 'slide up', ...NOSTROKE, shadow: false }, { y: -0.3 });
    return txt(p, 'Listen on all platforms', 1, 5, { size: 0.035, color: '#8da0b5', bold: false, anim: 'fade', ...NOSTROKE, shadow: false }, { y: 0.75 });
  } },
  { id: 'thumb', name: 'Video thumbnail', note: '1280 x 720 cover image', w: 1280, h: 720, build: () => {
    let p = base('Thumbnail', 1280, 720, '#1b2a41');
    p = txt(p, 'YOU WON\'T BELIEVE THIS', 0, 5, { size: 0.12, color: '#ffd84d', bold: true, stroke: '#000000', strokeW: 0.012, anim: 'none', shadow: true, lineHeight: 1.1 }, { y: -0.05 });
    return p;
  } },
  { id: 'sale', name: 'Sale story', note: 'Bold offer for stories', w: 1080, h: 1920, build: () => {
    let p = base('Sale story', 1080, 1920, '#1a1a1a');
    p = txt(p, 'SALE', 0.2, 5, { size: 0.17, color: W, bold: true, spacing: 0.06, anim: 'pop', ...NOSTROKE, shadow: false }, { y: -0.2 });
    p = txt(p, 'up to 50% off', 0.6, 4.6, { size: 0.065, color: '#e6c36a', bold: true, anim: 'slide up', ...NOSTROKE, shadow: false }, { y: -0.02 });
    return txt(p, 'Shop now', 1.2, 4, { size: 0.045, color: '#1a1a1a', bold: true, bg: W, anim: 'fade', ...NOSTROKE, shadow: false }, { y: 0.35 });
  } },
  { id: 'lyrics', name: 'Lyric video', note: 'Dark, centred lines', w: 1080, h: 1920, build: () => {
    let p = base('Lyric video', 1080, 1920, '#0a0b0e');
    p = txt(p, 'First line of the song', 0.5, 3, { size: 0.06, color: W, bold: true, anim: 'fade', ...NOSTROKE, shadow: false }, { y: -0.05 });
    return txt(p, 'Second line follows', 3.5, 3, { size: 0.06, color: '#8da0b5', bold: true, anim: 'fade', ...NOSTROKE, shadow: false }, { y: -0.05 });
  } },
];
