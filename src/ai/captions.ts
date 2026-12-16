import type { Project, TextStyle } from '../model/types';
import { addTextClip, replaceClip, trackForKind, newClip, freeStart } from '../model/ops';

export interface Word { text: string; start: number; end: number }
export interface Line { text: string; start: number; end: number; words: Word[] }

/** Group words into subtitle lines by length, duration and pauses. */
export function groupWords(words: Word[], maxChars = 34, maxDur = 3, gap = 0.7): Line[] {
  const lines: Line[] = []; let cur: Word[] = [];
  const flush = () => { if (cur.length) { lines.push({ text: cur.map((w) => w.text).join(' ').replace(/\s+([,.!?;:])/g, '$1'), start: cur[0].start, end: cur[cur.length - 1].end, words: cur }); cur = []; } };
  for (const w of words) {
    const last = cur[cur.length - 1];
    const textLen = cur.reduce((a, x) => a + x.text.length + 1, 0) + w.text.length;
    if (last && (w.start - last.end > gap || textLen > maxChars || w.end - cur[0].start > maxDur)) flush();
    cur.push(w);
    if (/[.!?]$/.test(w.text)) flush();
  }
  flush();
  // make each line stay up until the next begins (up to 0.4s) so captions do not flicker
  for (let i = 0; i < lines.length - 1; i++) lines[i].end = Math.min(lines[i + 1].start, lines[i].end + 0.4);
  return lines;
}

export const CAPTION_STYLES: Record<string, { patch: Partial<TextStyle>; y: number; perWord?: boolean; highlight?: string; upper?: boolean }> = {
  Classic: { patch: { size: 0.05, bold: true, color: '#ffffff', stroke: '#000000', strokeW: 0.008, bg: '', shadow: true, anim: 'fade' }, y: 0.62 },
  Boxed: { patch: { size: 0.045, bold: true, color: '#ffffff', stroke: '', strokeW: 0, bg: 'rgba(0,0,0,0.65)', shadow: false, anim: 'fade' }, y: 0.62 },
  'Bold pop': { patch: { size: 0.07, bold: true, color: '#ffe600', stroke: '#000000', strokeW: 0.012, bg: '', shadow: false, anim: 'pop', font: 'Impact, "Arial Black", sans-serif' }, y: 0.45, upper: true },
  'Word by word': { patch: { size: 0.1, bold: true, color: '#ffffff', stroke: '#000000', strokeW: 0.014, bg: '', shadow: true, anim: 'pop' }, y: 0.15, perWord: true, upper: true },
  Karaoke: { patch: { size: 0.055, bold: true, color: '#ffffff', stroke: '#000000', strokeW: 0.009, bg: '', shadow: true, anim: 'none' }, y: 0.55, highlight: '#ffd400' },
  Minimal: { patch: { size: 0.04, bold: false, color: '#ffffff', stroke: '', strokeW: 0, bg: '', shadow: true, anim: 'fade', font: 'Georgia, serif', italic: true }, y: 0.7 },
};

/** Put caption clips on the text track. `offset` shifts times when the words are relative to a clip. */
export function addCaptions(p: Project, lines: Line[], style: string, offset = 0): Project {
  const st = CAPTION_STYLES[style] ?? CAPTION_STYLES.Classic;
  let out = p;
  const put = (text: string, start: number, end: number, extra: Partial<TextStyle> = {}) => {
    const r = addTextClip(out, st.upper ? text.toUpperCase() : text, start, Math.max(0.2, end - start));
    // force exact timing on the text track even if another caption sits close by
    const c = { ...r.clip, start, dur: Math.max(0.2, end - start), y: st.y, text: { ...r.clip.text!, ...st.patch, ...extra } as TextStyle };
    out = replaceClip(r.project, c);
  };
  for (const ln of lines) {
    const s = ln.start + offset, e = ln.end + offset;
    if (st.perWord) { for (const w of ln.words) put(w.text.replace(/[,.!?;:]+$/, ''), w.start + offset, w.end + offset); }
    else if (st.highlight) {
      for (const w of ln.words) {
        const from = ln.text.indexOf(w.text);
        put(ln.text, w.start + offset, Math.max(w.end, w.start + 0.12) + offset, { hl: { from: Math.max(0, from), to: Math.max(0, from) + w.text.length, color: st.highlight } });
      }
    } else put(ln.text, s, e);
  }
  return out;
}
void trackForKind; void newClip; void freeStart;

export function formatSrt(lines: Line[]): string {
  const t = (s: number) => { const ms = Math.round(s * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, sec = Math.floor(ms / 1000) % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };
  return lines.map((l, i) => `${i + 1}\n${t(l.start)} --> ${t(l.end)}\n${l.text}\n`).join('\n');
}

/** WebVTT from the text clips on the text track. */
export function formatVtt(lines: Line[]): string { return 'WEBVTT\n\n' + formatSrt(lines).replace(/(\d\d:\d\d:\d\d),(\d{3})/g, '$1.$2'); }

export function parseSrt(src: string): Line[] {
  const out: Line[] = [];
  for (const block of src.replace(/\r/g, '').split(/\n\s*\n/)) {
    const ls = block.trim().split('\n'); const i = ls.findIndex((l) => l.includes('-->')); if (i < 0) continue;
    const m = ls[i].match(/(\d+):(\d+):(\d+)[,.](\d+)\s*-->\s*(\d+):(\d+):(\d+)[,.](\d+)/); if (!m) continue;
    const a = +m[1] * 3600 + +m[2] * 60 + +m[3] + +m[4] / 1000, b = +m[5] * 3600 + +m[6] * 60 + +m[7] + +m[8] / 1000;
    const text = ls.slice(i + 1).join('\n').replace(/<[^>]+>/g, '').trim(); if (!text) continue;
    const ws = text.split(/\s+/), step = (b - a) / ws.length;
    out.push({ text, start: a, end: b, words: ws.map((w, k) => ({ text: w, start: a + k * step, end: a + (k + 1) * step })) });
  }
  return out;
}
