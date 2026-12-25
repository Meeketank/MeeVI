import { store } from '../state';
import { h, download, pickFiles } from './dom';
import type { Tab } from './panels';
import { SFX, SONGS, renderSfx, renderSong, toWav } from '../engine/synth';
import { startRecording, type Recorder } from '../engine/record';
import { LANGUAGES, speechAudio, transcribe } from '../ai/speech';
import { addCaptions, CAPTION_STYLES, formatSrt, groupWords, parseSrt, type Line } from '../ai/captions';
import { detectBeats, findSilences, mono } from '../ai/analysis';
import { speak, VOICES } from '../ai/tts';
import { personMask } from '../ai/segment';
import { seekVideo } from '../engine/media';
import { findFillers, cutRanges } from '../ai/transcriptEdit';
import type { Word } from '../ai/captions';
import { PACKS, applyTheme } from '../model/themepacks';
import { LAYOUTS, applyLayout, duration, removeRanges, replaceClip, getClip } from '../model/ops';
import { beatMontage, callToAction, countdown, introTitle, lowerThird, slideshow } from '../model/templates';
import { setKeyframe, sourceTime, clipEnd, clipSourceLen, propAt } from '../model/time';
import { globalMotion, matchPatch, readFrames, smoothPath } from '../engine/motion';
import { ensurePitch } from '../engine/pitch';
import { applyAfx, SPATIAL_LIST, type AudioFx, type Spatial } from '../engine/afx';
import { mixOffline, loadAudio } from '../engine/audio';
import { renderFrame, prepareFrame } from '../engine/render';
import type { Clip } from '../model/types';

/** A card with a progress bar for long tasks. */
function job(title: string, body: HTMLElement[], run: (set: (v: number, note: string) => void) => Promise<string | void>) {
  const bar = h('progress', { max: 1, value: 0, style: { width: '100%', display: 'none' } }), note = h('div', { class: 'hint' });
  const go = h('button', { class: 'btn primary', onclick: async () => {
    go.setAttribute('disabled', ''); bar.style.display = 'block'; bar.value = 0; note.textContent = 'Starting';
    try { const msg = await run((v, n) => { bar.value = v; note.textContent = n; }); note.textContent = msg || 'Done'; } catch (e) { note.textContent = `Could not finish: ${(e as Error).message}`; }
    go.removeAttribute('disabled'); bar.style.display = 'none';
  } }, title);
  return h('div', { class: 'card' }, ...body, go, bar, note);
}
const sel = (opts: readonly (readonly [string, string])[], cur = '') => h('select', {}, ...opts.map(([v, l]) => h('option', { value: v, selected: v === cur }, l)));
const lab = (t: string, el: HTMLElement) => h('label', { class: 'field wide' }, h('span', {}, t), el);
const needClip = (kinds: Clip['kind'][]) => { const c = store.clip; if (!c || !kinds.includes(c.kind)) throw new Error(`Select a ${kinds.includes('video') ? 'video' : 'clip'} on the timeline first.`); return c; };

// ---------------------------------------------------------------- audio
function audioTab(): HTMLElement {
  const addBuf = async (buf: AudioBuffer, name: string, track: 'audio' | 'music') => { await store.addBlob(toWav(buf), `${name}.wav`, track); };
  const sfx = h('div', { class: 'grid3' }, ...Object.keys(SFX).map((n) => h('button', { class: 'tile', onclick: async () => addBuf(await renderSfx(n), n, 'audio') }, n)));
  const songs = h('div', { class: 'chips' }), len = sel([['15', '15 s'], ['30', '30 s'], ['60', '1 min'], ['120', '2 min']], '30');
  for (const n of Object.keys(SONGS)) songs.append(h('button', { class: 'chip', onclick: async (e: Event) => { const b = e.target as HTMLElement; b.textContent = `${n}...`; await addBuf(await renderSong(n, Number(len.value)), n, 'music'); b.textContent = n; } }, n));
  // recording
  let rec: Recorder | null = null, started = 0, kindNow = '';
  const recStatus = h('div', { class: 'hint' }), recBtns: Record<string, HTMLButtonElement> = {};
  const toggle = async (kind: 'mic' | 'camera' | 'screen') => {
    if (rec) {
      const r = rec, k = kindNow; rec = null; store.pause();
      const blob = await r.stop(); Object.values(recBtns).forEach((b) => { b.classList.remove('rec'); });
      recStatus.textContent = 'Adding your recording';
      await store.addBlob(blob, k === 'mic' ? `Voice-over ${new Date().toLocaleTimeString()}` : `${k === 'camera' ? 'Camera' : 'Screen'} ${new Date().toLocaleTimeString()}`, k === 'mic' ? 'audio' : (store.project.clips.some((c) => c.kind !== 'text' && c.kind !== 'audio' && c.start <= started && clipEnd(c) > started) ? 'overlay' : 'video'), started);
      recStatus.textContent = 'Saved to the timeline.'; return;
    }
    try { rec = await startRecording(kind); } catch (e) { recStatus.textContent = `Cannot record: ${(e as Error).message}`; return; }
    kindNow = kind; started = store.playhead; recBtns[kind].classList.add('rec');
    recStatus.textContent = kind === 'mic' ? 'Recording. The timeline plays so you can speak along. Press again to stop.' : 'Recording. Press again to stop.';
    if (kind === 'mic') store.play();
    const tick = setInterval(() => { if (!rec) clearInterval(tick); else recStatus.textContent = `Recording ${((performance.now() - t0) / 1000).toFixed(0)} s. Press again to stop.`; }, 1000); const t0 = performance.now();
  };
  const rb = (k: 'mic' | 'camera' | 'screen', t: string) => (recBtns[k] = h('button', { class: 'btn', onclick: () => toggle(k) }, t));
  // text to speech
  const text = h('textarea', { rows: 3, placeholder: 'Type what the voice should say' }), voice = sel(VOICES, 'af_heart');
  const tts = job('Make voice', [text, lab('Voice', voice)], async (set) => {
    if (!text.value.trim()) throw new Error('Type some text first.');
    set(0, 'Loading voice model, first time downloads about 90 MB');
    const r = await speak(text.value.trim(), voice.value, (v) => set(v, 'Downloading voice model'));
    const b = new AudioBuffer({ length: r.audio.length, sampleRate: r.rate, numberOfChannels: 1 }); b.copyToChannel(r.audio as Float32Array<ArrayBuffer>, 0);
    await addBuf(b, `Voice ${text.value.slice(0, 18)}`, 'audio'); return 'Voice added to the audio track.';
  });
  // direct file converter: no timeline needed
  const cvMode = sel([...SPATIAL_LIST.filter(([v]) => v !== 'off'), ['slowed', 'Slowed and reverb'], ['nightcore', 'Nightcore (faster, higher)'], ['bass', 'Bass boosted']], '8d'), cvBass = h('input', { type: 'range', min: 0, max: 18, step: 1, value: 0 }), cvRev = h('input', { type: 'range', min: 0, max: 0.8, step: 0.02, value: 0.15 });
  const convert = job('Choose a file and convert', [lab('Effect', cvMode), lab('Bass boost', cvBass), lab('Room reverb', cvRev), h('p', { class: 'hint' }, 'Pick any audio or video file. You get a .wav with the effect baked in. Use headphones for 8D and 16D.')], async (set) => {
    const [f] = await pickFiles('audio/*,video/*', false); if (!f) throw new Error('No file chosen.');
    set(0.1, 'Reading the file'); const dec = new AudioContext(); const src = await dec.decodeAudioData(await f.arrayBuffer()); void dec.close();
    set(0.4, 'Applying the effect'); const m = cvMode.value, rate = m === 'slowed' ? 0.85 : m === 'nightcore' ? 1.25 : 1, len = src.duration / rate;
    const ctx = new OfflineAudioContext(2, Math.ceil(len * src.sampleRate), src.sampleRate), node = ctx.createBufferSource(); node.buffer = src; node.playbackRate.value = rate;
    const fx: Partial<AudioFx> = { spatial: ['8d', '16d', 'pan'].includes(m) ? (m as Spatial) : 'off', bass: Number(cvBass.value) + (m === 'bass' ? 10 : 0), reverb: Math.max(Number(cvRev.value), m === 'slowed' ? 0.4 : 0) };
    await ensurePitch(ctx); applyAfx(ctx, node, fx, 0, 0, len).connect(ctx.destination); node.start(); const out = await ctx.startRendering();
    download(toWav(out), `${f.name.replace(/\.[^.]+$/, '')}-${cvMode.value}.wav`); return 'Done. Your file was saved.';
  });
  const wavOut = job('Export timeline audio as .wav', [h('p', { class: 'hint' }, 'Mixes every audio clip with its effects and saves it. Handy for music and voice-over.')], async (set) => {
    const total = duration(store.project); if (total <= 0) throw new Error('Add an audio or video clip first.');
    set(0.2, 'Mixing'); await loadAudio(store.project, store.pool); const mix = await mixOffline(store.project, store.pool, total); download(toWav(mix), `${store.project.name}.wav`); return 'Saved.';
  });
  return h('div', { class: 'panel' }, h('h4', {}, 'Convert audio: 8D, 16D and more'), convert, h('h4', {}, 'Export audio only'), wavOut, h('h4', {}, 'Record'), h('div', { class: 'row2' }, rb('mic', 'Voice-over'), rb('camera', 'Camera'), rb('screen', 'Screen')), recStatus,
    h('h4', {}, 'Music (made on your device)'), lab('Length', len), songs, h('h4', {}, 'Sound effects'), sfx, h('h4', {}, 'Text to speech'), tts,
    h('h4', {}, 'Mix'), lab('Duck music under voice', (() => { const r = h('input', { type: 'range', min: 0, max: 0.9, step: 0.05, value: store.project.duck ?? 0 }); r.onchange = () => store.commit({ ...store.project, duck: Number(r.value) || undefined }); return r; })()),
    h('p', { class: 'hint' }, 'Music gets quieter whenever someone is talking. 0 turns it off.'));
}

// ---------------------------------------------------------------- AI
let lastLines: Line[] = [];
function aiTab(): HTMLElement {
  const lang = sel(LANGUAGES), quality = sel([['standard', 'Standard (built in, works offline)'], ['best', 'Best accuracy (downloads 250 MB once)']]), style = sel(Object.keys(CAPTION_STYLES).map((k) => [k, k] as const));
  const caps = job('Make captions', [lab('Language', lang), lab('Model', quality), lab('Style', style), h('p', { class: 'hint' }, 'Listens to everything on the timeline on your device. Nothing is uploaded.')], async (set) => {
    if (duration(store.project) <= 0) throw new Error('Add a video or audio clip first.');
    set(0.02, 'Preparing audio'); const audio = await speechAudio(store.project, store.pool);
    const words = await transcribe(audio, lang.value, quality.value as 'standard' | 'best', (v, n) => set(v, n));
    if (!words.length) throw new Error('No speech found.');
    lastLines = groupWords(words); store.commit(addCaptions(store.project, lastLines, style.value));
    return `Added ${lastLines.length} caption lines. Click one on the timeline to fix a word.`;
  });
  const srtRow = h('div', { class: 'row2' }, h('button', { class: 'btn', onclick: () => { const lines = captionLines(); if (!lines.length) { store.say('Make captions first.'); return; } download(new Blob([formatSrt(lines)], { type: 'text/plain' }), `${store.project.name}.srt`); } }, 'Export .srt'),
    h('button', { class: 'btn', onclick: async () => { const [f] = await pickFiles('.srt'); if (!f) return; const l = parseSrt(await f.text()); if (!l.length) { store.say('No subtitles found in that file.'); return; } store.commit(addCaptions(store.project, l, style.value)); } }, 'Import .srt'));

  // edit by text: delete words from the transcript and the video is cut to match
  const textBox = h('div', { class: 'transcript', style: { maxHeight: '240px', overflow: 'auto', lineHeight: '1.9', padding: '8px', border: '1px solid var(--line, #334155)', borderRadius: '8px', display: 'none' } });
  const tInfo = h('div', { class: 'hint' });
  let tw: Word[] = []; const gone = new Set<number>();
  const paint = () => { textBox.replaceChildren(...tw.map((w, i) => h('span', { style: { cursor: 'pointer', padding: '1px 3px', borderRadius: '4px', marginRight: '2px', textDecoration: gone.has(i) ? 'line-through' : 'none', background: gone.has(i) ? 'rgba(239,68,68,.35)' : 'transparent', opacity: gone.has(i) ? '0.7' : '1' }, onclick: () => { gone.has(i) ? gone.delete(i) : gone.add(i); paint(); }, ondblclick: () => store.seek(w.start) }, w.text))); const r = cutRanges(tw, gone); tInfo.textContent = tw.length ? `${gone.size} words marked, ${r.reduce((a, x) => a + x.end - x.start, 0).toFixed(1)} s will be cut. Click a word to mark it, double click to jump to it.` : ''; };
  const tr = job('Make transcript', [lab('Language', lang), h('p', { class: 'hint' }, 'Listens on your device and shows every word. Delete words you do not want and the video is cut to match.')], async (set) => {
    if (duration(store.project) <= 0) throw new Error('Add a video or audio clip first.');
    set(0.02, 'Preparing audio'); const audio = await speechAudio(store.project, store.pool);
    tw = await transcribe(audio, lang.value, quality.value as 'standard' | 'best', (v, n) => set(v, n)); gone.clear();
    if (!tw.length) throw new Error('No speech found.'); textBox.style.display = 'block'; paint(); return `Found ${tw.length} words.`;
  });
  const markFill = h('button', { class: 'btn', onclick: () => { findFillers(tw).forEach((i) => gone.add(i)); paint(); } }, 'Mark um and uh');
  const clearMarks = h('button', { class: 'btn', onclick: () => { gone.clear(); paint(); } }, 'Clear marks');
  const applyCut = h('button', { class: 'btn primary', onclick: () => {
    try {
      const rs = cutRanges(tw, gone); if (!rs.length) { store.say('Mark some words first.'); return; }
      let p = store.project; const main = p.tracks.find((k) => k.kind === 'video')!.id;
      for (const r of [...rs].sort((a, b) => b.start - a.start)) { const c = p.clips.find((q) => q.trackId === main && r.start >= q.start - 1e-6 && r.end <= clipEnd(q) + 1e-6); if (c) p = removeRanges(p, c.id, [r]); }
      store.commit(p); tw = []; gone.clear(); textBox.style.display = 'none'; tInfo.textContent = 'Cut done. Make the transcript again to keep editing by text.';
    } catch (e) { store.say((e as Error).message); }
  } }, 'Cut marked words from the video');
  const byText = h('div', { class: 'card' }, h('h3', {}, 'Edit by text'), tr, textBox, h('div', { class: 'row2' }, markFill, clearMarks), tInfo, applyCut, h('p', { class: 'hint' }, 'Cuts the main video track and closes the gaps. Music and extra layers keep their places, so check them after a big cut.'));
  const cutBtn = job('Cut out person from selected clip', [h('p', { class: 'hint' }, 'Removes the background behind a person in a video or photo. Works frame by frame, so long clips export slower. Select the clip first.')], async () => {
    const c = needClip(['video', 'image']); const on = !c.cutout;
    store.commit(replaceClip(store.project, { ...c, cutout: on })); return on ? 'Background removed. Put something behind it on a lower layer, or change the background colour in Project.' : 'Cutout turned off.';
  });
  const nr = job('Reduce noise on selected clip', [h('p', { class: 'hint' }, 'Learns the steady background hiss or hum from the quietest parts and takes it out.')], async (set) => {
    const c = needClip(['video', 'audio']); set(0.2, 'Working');
    await store.pool.clean(c.mediaId!); store.commit(replaceClip(store.project, { ...c, denoise: true })); return 'Noise reduction is on for this clip.';
  });
  const stabBtn = job('Stabilise selected video', [h('p', { class: 'hint' }, 'Smooths out camera shake by following the picture on your device. Zooms in about 10 percent to hide the edges. Run it again to redo it.')], async (set) => {
    const c = needClip(['video']); const u = store.pool.files.get(c.mediaId!)?.url; if (!u) throw new Error('Video not found.');
    const t0 = c.in, t1 = c.in + clipSourceLen(c), fps = 15;
    const fr = await readFrames(u, t0, t1, fps, 96, (p) => set(p * 0.9, 'Following the picture'));
    const steps = fr.slice(1).map((f, i) => globalMotion(fr[i], f, 8)), sm = smoothPath(steps, Math.round(fps * 0.6)), W = fr[0].w, H = fr[0].h;
    set(0.95, 'Applying'); store.commit(replaceClip(store.project, { ...c, stab: { t0, fps, dx: [0, ...sm.dx].map((v) => v / W), dy: [0, ...sm.dy].map((v) => v / H) } }));
    return 'Stabilised. Play it back to check; the clip is slightly zoomed in.';
  });
  const clearStab = h('button', { class: 'btn', onclick: () => { const c = store.clip; if (c?.stab) store.commit(replaceClip(store.project, { ...c, stab: undefined })); } }, 'Remove stabilisation');
  const trackBtn = job('Make selected text or sticker follow an object', [h('p', { class: 'hint' }, 'Place the text or sticker on top of the object you want to follow, at the start, then press this. It tracks the video underneath and adds position keyframes.')], async (set) => {
    const t = needClip(['text', 'sticker']), p = store.project;
    const v = p.clips.filter((q) => q.kind === 'video' && t.start >= q.start - 1e-3 && t.start < clipEnd(q)).pop(); if (!v) throw new Error('There is no video under the start of this clip.');
    const u = store.pool.files.get(v.mediaId!)?.url; if (!u) throw new Error('Video not found.');
    const fps = 12, a = Math.max(t.start, v.start), b = Math.min(clipEnd(t), clipEnd(v)), s0 = sourceTime(v, a - v.start), s1 = sourceTime(v, b - v.start);
    const fr = await readFrames(u, Math.min(s0, s1), Math.max(s0, s1), fps, 128, (q) => set(q * 0.9, 'Following the object'));
    const W = fr[0].w, H = fr[0].h, size = Math.round(Math.min(W, H) * 0.18), local0 = a - t.start;
    let x = W / 2 + (propAt(t, 'x', local0) * W) / 2, y = H / 2 + (propAt(t, 'y', local0) * H) / 2; const x0 = propAt(t, 'x', local0), y0 = propAt(t, 'y', local0), cx0 = x, cy0 = y;
    let n = t; const pos: [number, number][] = [[x, y]];
    for (let i = 1; i < fr.length; i++) { const m = matchPatch(fr[i - 1], Math.min(W - size, Math.max(size, x)), Math.min(H - size, Math.max(size, y)), size, fr[i], 8); x = m.x; y = m.y; pos.push([x, y]); }
    const sp = Math.abs(s1 - s0) / Math.max(1, fr.length - 1);
    pos.forEach(([px, py], i) => { const lt = local0 + (i * sp) / Math.max(0.05, Math.abs(v.speed)); if (lt <= t.dur) { n = setKeyframe(n, 'x', lt, x0 + ((px - cx0) / W) * 2); n = setKeyframe(n, 'y', lt, y0 + ((py - cy0) / H) * 2); } });
    store.commit(replaceClip(store.project, n)); return `Tracked ${pos.length} points. Scrub to check; adjust any keyframe if it drifted.`;
  });
  const minSil = h('input', { type: 'range', min: 0.2, max: 2, step: 0.05, value: 0.45 });
  const sil = job('Remove silences from selected clip', [lab('Shortest pause', minSil), h('p', { class: 'hint' }, 'Cuts out the quiet gaps and closes them up. Best for talking videos.')], async (set) => {
    const c = needClip(['video', 'audio']); if (c.speed !== 1 || c.reverse || c.speedCurve) throw new Error('Set speed back to normal first.');
    set(0.3, 'Listening'); const b = await store.pool.audio(c.mediaId!), x = mono(b);
    const found = findSilences(x, b.sampleRate, Number(minSil.value)).map((r) => ({ start: c.start + Math.max(r.start, c.in) - c.in, end: c.start + Math.min(r.end, c.in + c.dur) - c.in })).filter((r) => r.end - r.start > 0.1 && r.end > c.start && r.start < clipEnd(c));
    if (!found.length) return 'No pauses that long. Try a smaller number.';
    const saved = found.reduce((a, r) => a + r.end - r.start, 0); store.commit(removeRanges(store.project, c.id, found)); return `Removed ${found.length} pauses, ${saved.toFixed(1)} seconds shorter.`;
  });
  const every = sel([['1', 'Every beat'], ['2', 'Every 2 beats'], ['4', 'Every bar (4 beats)']], '2');
  const beatInfo = h('div', { class: 'hint' });
  let beats: number[] = [];
  const bt = job('Find beats in selected music', [h('p', { class: 'hint' }, 'Marks every beat on the timeline ruler so cuts can snap to the music.')], async (set) => {
    const c = needClip(['audio', 'video']); set(0.3, 'Listening'); const b = await store.pool.audio(c.mediaId!);
    const r = detectBeats(mono(b), b.sampleRate); if (!r.beats.length) throw new Error('Could not find a steady beat.');
    beats = r.beats.map((t) => c.start + (t - c.in) / c.speed).filter((t) => t >= c.start && t < clipEnd(c));
    store.commit({ ...store.project, markers: [...new Set([...store.project.markers, ...beats])].sort((a, z) => a - z) }); beatInfo.textContent = `${r.bpm} BPM, ${beats.length} beats marked.`; return `${r.bpm} BPM. ${beats.length} markers added.`;
  });
  const montage = h('button', { class: 'btn', onclick: () => { if (beats.length < 3) { store.say('Find beats in a music clip first.'); return; } store.commit(beatMontage(store.project, beats, Number(every.value))); } }, 'Cut my videos to the beat');
  const reframe = job('Auto reframe selected video to follow the person', [h('p', { class: 'hint' }, 'For wide videos on a tall canvas: keeps the person in the middle by moving the picture. Samples twice a second.')], async (set) => {
    const c = needClip(['video']); const v = store.pool.video(c)!, m = store.project.media.find((q) => q.id === c.mediaId)!, p = store.project;
    const k = Math.max(p.w / m.w, p.h / m.h), dispW = m.w * k, maxShift = Math.max(0, (dispW - p.w) / 2);
    if (maxShift < 1) throw new Error('This clip already fills the frame sideways.');
    const pts: { t: number; cx: number }[] = [];
    for (let t = 0; t < c.dur; t += 0.5) {
      set(t / c.dur, 'Finding the person'); await seekVideo(v, sourceTime(c, t));
      const mk = await personMask(v), d = mk.getContext('2d')!.getImageData(0, 0, mk.width, mk.height).data; let s = 0, w = 0;
      for (let y = 0; y < mk.height; y++) for (let x = 0; x < mk.width; x++) { const a = d[(y * mk.width + x) * 4 + 3]; s += a * x; w += a; }
      pts.push({ t, cx: w > 500 ? s / w / mk.width : pts.length ? pts[pts.length - 1].cx : 0.5 });
    }
    let out: Clip = { ...c, fit: 'cover', keyframes: { ...c.keyframes } }; delete out.keyframes.x;
    pts.forEach((q, i) => { const avg = (pts[Math.max(0, i - 1)].cx + q.cx + pts[Math.min(pts.length - 1, i + 1)].cx) / 3; const px = Math.max(-maxShift, Math.min(maxShift, (0.5 - avg) * dispW)); out = setKeyframe(out, 'x', q.t, px / (p.w / 2)); });
    store.commit(replaceClip(store.project, out)); return 'Done. The picture now follows the person.';
  });
  const anyObj = job('Cut out any object from selected photo', [h('p', { class: 'hint' }, 'Works on products, animals and things, not only people. Downloads a 40 MB model the first time.')], async (set) => {
    const c = needClip(['image']); const { removeBackground } = await import('@imgly/background-removal');
    const src = store.pool.files.get(c.mediaId!)!.blob; const out = await removeBackground(src, { progress: (_k: string, cur: number, total: number) => set(total ? cur / total : 0, 'Downloading and running the model'), output: { format: 'image/png' } });
    const clip = await store.addBlob(out, 'Cutout.png', 'overlay', c.start); store.commit(replaceClip(store.project, { ...getClip(store.project, clip.id)!, dur: c.dur })); return 'Cutout added on the overlay layer.';
  });
  return h('div', { class: 'panel' }, h('h4', {}, 'Edit by text'), byText, h('h4', {}, 'Captions'), caps, srtRow, h('h4', {}, 'Video'), cutBtn, stabBtn, clearStab, trackBtn, reframe, anyObj, h('h4', {}, 'Audio'), nr, sil, h('h4', {}, 'Beat sync'), bt, beatInfo, lab('Cut', every), montage);
}
const captionLines = (): Line[] => {
  const p = store.project, tt = p.tracks.find((t) => t.kind === 'text')!.id;
  return p.clips.filter((c) => c.trackId === tt && c.text).sort((a, b) => a.start - b.start).map((c) => ({ text: c.text!.text, start: c.start, end: clipEnd(c), words: [] }));
};

// ---------------------------------------------------------------- templates
function templatesTab(): HTMLElement {
  const title = h('input', { value: 'My big moment' }), sub = h('input', { value: 'Watch till the end' });
  const name = h('input', { value: 'Your Name' }), role = h('input', { value: 'Creator' });
  const per = h('input', { type: 'number', min: 1, max: 10, step: 0.5, value: 3 }), tr = sel([['Fade', 'Fade'], ['Slide left', 'Slide'], ['Zoom in', 'Zoom'], ['Wipe right', 'Wipe'], ['Blur', 'Blur']]);
  const ap = (f: () => void) => () => { try { f(); } catch (e) { store.say((e as Error).message); } };
  const card = (t: string, hint: string, kids: HTMLElement[], go: () => void, label = 'Add') => h('div', { class: 'card' }, h('h3', {}, t), h('p', { class: 'hint' }, hint), ...kids, h('button', { class: 'btn primary', onclick: ap(go) }, label));
  const tt = h('input', { type: 'text', placeholder: 'Your own title (optional)' }), ts = h('input', { type: 'text', placeholder: 'Your own subtitle (optional)' });
  const themes = h('div', { class: 'grid2' }, ...PACKS.map((t) => h('button', { class: 'tile', style: { background: `linear-gradient(135deg, ${t.bg}, ${t.accent}55)`, borderColor: t.accent, color: '#fff', minHeight: '64px' }, onclick: ap(() => store.commit(applyTheme(store.project, t, tt.value || t.title, tt.value ? ts.value : (ts.value || t.sub)))) }, h('b', {}, t.name), h('small', { style: { display: 'block', opacity: '0.8' } }, t.blurb))));
  return h('div', { class: 'panel' },
    h('h4', {}, 'Ready-made themes'), h('p', { class: 'hint' }, 'One tap sets the background, colour look, title and floating illustrations. Everything stays editable.'), tt, ts, themes,
    card('Title card', 'Big animated title at the start.', [lab('Title', title), lab('Subtitle', sub)], () => store.commit(introTitle(store.project, title.value, sub.value))),
    card('Lower third', 'Name tag that slides in at the playhead.', [lab('Name', name), lab('Role', role)], () => store.commit(lowerThird(store.project, name.value, role.value, store.playhead))),
    card('Photo slideshow', 'Slow zoom on each photo, soft transitions, no gaps. Uses the clips on your main track.', [lab('Seconds each', per), lab('Transition', tr)], () => store.commit(slideshow(store.project, Number(per.value), tr.value)), 'Apply'),
    card('Countdown', 'Pop-in 3, 2, 1 at the playhead.', [], () => store.commit(countdown(store.project, 3, store.playhead))),
    card('Follow for more', 'Ending with a swinging bell and a line of text.', [], () => store.commit(callToAction(store.project))));
}

// ---------------------------------------------------------------- photo
function photoTab(): HTMLElement {
  const gap = h('input', { type: 'range', min: 0, max: 0.1, step: 0.005, value: 0.02 }), bg = h('input', { type: 'color', value: '#ffffff' });
  const grid = h('div', { class: 'grid2' }, ...Object.entries(LAYOUTS).filter(([, l]) => l.style !== 'pip').map(([n, l]) => h('button', { class: 'tile layout', onclick: () => {
    const t = store.playhead, p = store.project, vis = p.clips.filter((c) => (c.kind === 'image' || c.kind === 'video') && t >= c.start && t < c.start + c.dur);
    if (vis.length < 2) { store.say('Stack two or more photos at the same time on different layers first (use Add track, then drop photos on each).'); return; }
    const order = [...p.tracks].reverse().flatMap((tr2) => vis.filter((c) => c.trackId === tr2.id));
    store.commit({ ...applyLayout(p, order.map((c) => c.id), n, Number(gap.value)), bg: bg.value });
  } }, h('div', { class: 'lay' }, ...l.cells.map((c) => h('i', { style: { left: `${c.x * 100}%`, top: `${c.y * 100}%`, width: `${c.w * 100}%`, height: `${c.h * 100}%` } }))), n)));
  const still = h('button', { class: 'btn primary big', onclick: async () => {
    const p = store.project, cv = new OffscreenCanvas(p.w, p.h); await prepareFrame(p, store.pool, store.playhead); renderFrame(cv.getContext('2d')!, p, store.pool, store.playhead);
    download(await cv.convertToBlob({ type: 'image/png' }), `${p.name}-frame.png`);
  } }, 'Save this frame as a picture');
  return h('div', { class: 'panel' }, still, h('p', { class: 'hint' }, 'Photos are clips like any other, so every filter, effect, animation and keyframe works on them. Make a collage below.'),
    h('h4', {}, 'Collage'), lab('Space between', gap), lab('Background', bg), grid);
}

export const extraTabs: Tab[] = [
  { id: 'audio', icon: '🎵', label: 'Audio', build: audioTab },
  { id: 'ai', icon: '✨', label: 'AI tools', build: aiTab },
  { id: 'templates', icon: '🧩', label: 'Templates', build: templatesTab },
  { id: 'photo', icon: '🖼', label: 'Photo', build: photoTab },
];
