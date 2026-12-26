import { store } from '../state';
import { h, download } from './dom';
import { canExport, canRecord, exportProject, outputSize } from '../engine/export';
import { duration } from '../model/ops';
import { formatVtt } from '../ai/captions';
import { clipEnd } from '../model/time';

export function openExport() {
  const p = store.project;
  if (duration(p) <= 0) { store.say('Add something to the timeline first.'); return; }
  const q = h('select', {}, ...[[240, '240p'], [360, '360p'], [480, '480p'], [720, '720p HD'], [1080, '1080p Full HD'], [1440, '1440p 2K'], [2160, '2160p 4K'], [4320, '4320p 8K (if the browser allows)']].map(([v, l]) => h('option', { value: String(v), selected: v === 1080 }, String(l))));
  const fps = h('select', {}, ...[12, 15, 24, 25, 30, 48, 50, 60, 120].map((v) => h('option', { value: String(v), selected: v === p.fps }, `${v} fps`)));
  const fmtSel = h('select', {}, h('option', { value: 'mp4' }, 'MP4 (H.264, plays everywhere)'), h('option', { value: 'webm' }, 'WebM (VP9)'), h('option', { value: 'gif' }, 'Animated GIF (no sound, max 640 px wide)'));
  const codec = h('select', {}, ...[['auto', 'Standard (H.264 or VP9)'], ['hevc', 'H.265 (MP4, smaller files, needs hardware support)'], ['av1', 'AV1 (smallest, needs a recent browser)']].map(([v, l]) => h('option', { value: v }, l)));
  const rs = h('input', { type: 'number', min: 0, step: 0.1, value: 0 }) as HTMLInputElement, re = h('input', { type: 'number', min: 0, step: 0.1, value: Math.round(duration(p) * 10) / 10 }) as HTMLInputElement;
  const br = h('input', { type: 'number', min: 1, max: 100, step: 1 });
  const autoBr = () => { const s = Number(q.value); br.value = String(Math.round((s >= 2160 ? 45 : s >= 1440 ? 24 : s >= 1080 ? 12 : s >= 720 ? 7 : 3) * (Number(fps.value) > 30 ? 1.5 : 1))); };
  autoBr(); q.onchange = autoBr; fps.onchange = autoBr;
  const size = h('span', { class: 'hint' });
  const upd = () => { const o = outputSize(p, Number(q.value)); size.textContent = `${o.w} x ${o.h}`; }; upd(); q.addEventListener('change', upd);
  const audio = h('input', { type: 'checkbox', checked: true }), norm = h('input', { type: 'checkbox', checked: true });
  const bar = h('progress', { max: 1, value: 0, style: { width: '100%', display: 'none' } });
  const note = h('div', { class: 'hint' });
  const ctl = new AbortController();
  const go = h('button', { class: 'btn primary big' }, 'Export');
  const cancel = h('button', { class: 'btn' }, 'Close');
  const modal = h('div', { class: 'modal' }, h('div', { class: 'dialog' }, h('h2', {}, 'Export video'),
    h('p', { class: 'hint' }, 'Free, no watermark, no sign-in. Rendering happens on your device.'),
    h('label', { class: 'field' }, h('span', {}, 'Quality'), q, size), h('label', { class: 'field' }, h('span', {}, 'Frame rate'), fps),
    h('label', { class: 'field' }, h('span', {}, 'Format'), fmtSel), h('label', { class: 'field' }, h('span', {}, 'Codec'), codec), h('label', { class: 'field' }, h('span', {}, 'From (s)'), rs), h('label', { class: 'field' }, h('span', {}, 'To (s)'), re), h('label', { class: 'field' }, h('span', {}, 'Bitrate Mbps'), br),
    h('label', { class: 'check' }, h('button', { class: 'btn small', onclick: () => { const tt = p.tracks.find((t) => t.kind === 'text')?.id, ls = store.project.clips.filter((c) => c.trackId === tt && c.text).sort((a, b) => a.start - b.start).map((c) => ({ text: c.text!.text, start: c.start, end: clipEnd(c), words: [] })); if (!ls.length) { store.say('No text on the timeline to export.'); return; } const L = formatVtt(ls); download(new Blob([L], { type: 'text/vtt' }), `${store.project.name || 'meecut'}.vtt`); } }, 'Subtitles .vtt')), h('label', { class: 'check' }, audio, 'Include audio'), h('label', { class: 'check' }, norm, 'Even out volume (raise quiet exports to full level)'), bar, note, h('div', { class: 'row2' }, go, cancel)));
  cancel.onclick = () => { ctl.abort(); modal.remove(); };
  go.onclick = async () => {
    if (!canExport() && !canRecord() && fmtSel.value !== 'gif') { note.textContent = 'This browser cannot export video. Please use a recent Chrome, Edge or Safari.'; return; }
    go.setAttribute('disabled', ''); bar.style.display = 'block'; store.pause();
    try {
      const r = await exportProject(store.project, store.pool, { shortSide: Number(q.value), fps: Number(fps.value), mbps: Number(br.value) || 8, format: fmtSel.value as 'mp4' | 'webm' | 'gif', audio: audio.checked, codec: codec.value as 'auto' | 'hevc' | 'av1', range: [Number(rs.value) || 0, Number(re.value) || duration(store.project)], normalize: norm.checked, signal: ctl.signal, onProgress: (v, n) => { bar.value = v; note.textContent = n; } });
      download(r.blob, `${store.project.name || 'meecut'}.${r.ext}`);
      note.textContent = `Saved ${(r.blob.size / 1e6).toFixed(1)} MB. Check your downloads.`;
    } catch (e) { note.textContent = (e as Error).name === 'AbortError' ? 'Cancelled.' : `Export failed: ${(e as Error).message}`; }
    go.removeAttribute('disabled'); store.draw();
  };
  document.body.append(modal);
}
