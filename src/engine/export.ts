import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { ArrayBufferTarget as WebmTarget, Muxer as WebmMuxer } from 'webm-muxer';
import type { Project } from '../model/types';
import { duration } from '../model/ops';
import { mixOffline, loadAudio, peakOf } from './audio';
import type { MediaPool } from './media';
import { prepareFrame, renderFrame } from './render';
import { GifWriter } from './gif';
import { ensurePitch } from './pitch';
import { scheduleMix } from './audio';

export interface ExportOpts {
  shortSide: number;      // 480 .. 2160
  fps: number;
  mbps: number;
  format: 'mp4' | 'webm' | 'gif';
  audio: boolean;
  codec?: 'auto' | 'hevc' | 'av1'; // video codec; falls back to the default if the browser cannot encode it
  range?: [number, number];        // export only this part of the timeline, seconds
  normalize?: boolean;    // scale the mix so its loudest peak sits just under full scale
  onProgress?: (done: number, note: string) => void;
  signal?: AbortSignal;
}

export const canExport = () => typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';
export const canRecord = () => typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement.prototype.captureStream === 'function';

/** Fallback for browsers without WebCodecs: records the canvas and the mixed audio in real time with MediaRecorder. */
async function exportRecorded(src: Project, pool: MediaPool, o: ExportOpts): Promise<{ blob: Blob; ext: string; mime: string }> {
  const { w, h } = outputSize(src, o.shortSide), p: Project = { ...src, w, h }, total = duration(p);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const ctx = cv.getContext('2d')!;
  const stream = cv.captureStream(o.fps); const ac = new AudioContext(); let stop: (() => void) | null = null;
  if (o.audio) { await loadAudio(src, pool); await ensurePitch(ac); const dest = ac.createMediaStreamDestination(); const g = ac.createGain(); g.connect(dest); stop = scheduleMix(new Proxy(ac, { get: (t, k) => (k === 'destination' ? g : typeof (t as never)[k] === 'function' ? ((t as never)[k] as () => unknown).bind(t) : (t as never)[k]) }) as unknown as AudioContext, p, pool, 0, ac.currentTime + 0.1); dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t)); }
  const mime = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find((m) => MediaRecorder.isTypeSupported(m)) ?? '';
  const rec = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: Math.round(o.mbps * 1e6) }), parts: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
  const done = new Promise<void>((r) => { rec.onstop = () => r(); });
  rec.start(500); const t0 = performance.now();
  while (true) {
    const t = (performance.now() - t0) / 1000; if (t >= total || o.signal?.aborted) break;
    await prepareFrame(p, pool, t); renderFrame(ctx, p, pool, t); o.onProgress?.(t / total, `Recording in real time, ${Math.ceil(total - t)}s left`);
    await new Promise((r) => requestAnimationFrame(() => r(null)));
  }
  rec.stop(); stop?.(); await done; void ac.close();
  if (o.signal?.aborted) throw new DOMException('Export cancelled', 'AbortError');
  const type = rec.mimeType || 'video/webm'; return { blob: new Blob(parts, { type }), ext: type.includes('mp4') ? 'mp4' : 'webm', mime: type };
}

export function outputSize(p: Project, shortSide: number) {
  const k = shortSide / Math.min(p.w, p.h);
  const even = (n: number) => Math.max(2, Math.round((n * k) / 2) * 2);
  return { w: even(p.w), h: even(p.h) };
}

async function pickVideoCodec(fmt: 'mp4' | 'webm', w: number, h: number, fps: number, bitrate: number, want: ExportOpts['codec'] = 'auto') {
  const alt: string[][] = want === 'hevc' && fmt === 'mp4' ? [['hvc1.1.6.L153.B0', 'hevc'], ['hvc1.1.6.L120.B0', 'hevc']] : want === 'av1' ? [['av01.0.08M.08', 'av1'], ['av01.0.05M.08', 'av1']] : [];
  const list = alt.length ? [...alt, ...(fmt === 'mp4'
    ? [['avc1.640033', 'avc'], ['avc1.640028', 'avc'], ['avc1.4d0028', 'avc'], ['avc1.42001f', 'avc']]
    : [['vp09.00.40.08', 'vp9'], ['vp8', 'vp8']])] : (fmt === 'mp4'
    ? [['avc1.640033', 'avc'], ['avc1.640028', 'avc'], ['avc1.4d0028', 'avc'], ['avc1.42001f', 'avc']]
    : [['vp09.00.40.08', 'vp9'], ['vp8', 'vp8']]);
  for (const [codec, mux] of list) {
    const cfg = { codec, width: w, height: h, bitrate, framerate: fps } as VideoEncoderConfig;
    try { if ((await VideoEncoder.isConfigSupported(cfg)).supported) return { cfg, mux }; } catch { /* try next */ }
  }
  return null;
}

export async function exportProject(src: Project, pool: MediaPool, o: ExportOpts): Promise<{ blob: Blob; ext: string; mime: string }> {
  if (!canExport() && canRecord() && o.format !== 'gif') return exportRecorded(src, pool, o);
  if (!canExport() && o.format !== 'gif') throw new Error('This browser cannot export video yet. Use a recent Chrome, Edge, or Safari 16.4 or newer.');
  const { w, h } = outputSize(src, o.shortSide);
  const p: Project = { ...src, w, h };
  const full = duration(p), r0 = Math.max(0, Math.min(o.range?.[0] ?? 0, full)), r1 = Math.max(r0, Math.min(o.range?.[1] ?? full, full)), total = r1 - r0; if (total <= 0) throw new Error('The timeline is empty.');
  const frames = Math.ceil(total * o.fps);
  const bitrate = Math.round(o.mbps * 1e6);
  if (o.format === 'gif') {
    const gw = Math.min(w, 640), gh = Math.max(2, Math.round((h * gw) / w)), gf = Math.min(o.fps, 20), n = Math.ceil(total * gf);
    const gp: Project = { ...src, w: gw, h: gh }, cv = new OffscreenCanvas(gw, gh), cx = cv.getContext('2d', { willReadFrequently: true })!, gifw = new GifWriter(gw, gh);
    for (let i = 0; i < n; i++) {
      if (o.signal?.aborted) throw new DOMException('Export cancelled', 'AbortError');
      const t = r0 + Math.min(i / gf, total - 1e-4); await prepareFrame(gp, pool, t); renderFrame(cx, gp, pool, t);
      gifw.addFrame(cx.getImageData(0, 0, gw, gh).data, Math.max(2, Math.round(100 / gf)));
      if (i % 3 === 0) { o.onProgress?.(i / n, `Frame ${i} of ${n}`); await new Promise((r) => setTimeout(r, 0)); }
    }
    o.onProgress?.(1, 'Done'); return { blob: gifw.finish(), ext: 'gif', mime: 'image/gif' };
  }
  let fmt: 'mp4' | 'webm' = o.format;
  let picked = await pickVideoCodec(fmt, w, h, o.fps, bitrate, o.codec);
  if (!picked && fmt === 'mp4') { fmt = 'webm'; picked = await pickVideoCodec(fmt, w, h, o.fps, bitrate); }
  if (!picked) throw new Error(`This browser cannot encode ${w}x${h} video. Try a lower quality.`);

  o.onProgress?.(0, 'Preparing audio');
  let mix: AudioBuffer | null = null;
  if (o.audio) { await loadAudio(src, pool); mix = await mixOffline(p, pool, total, 48000, r0); if (o.normalize) { const pk = peakOf(mix); if (pk > 0.001) { const g = 0.95 / pk; for (let c = 0; c < mix.numberOfChannels; c++) { const d = mix.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] *= g; } } } }

  const sr = 48000;
  const aacOk = mix && fmt === 'mp4' && (await AudioEncoder.isConfigSupported({ codec: 'mp4a.40.2', sampleRate: sr, numberOfChannels: 2, bitrate: 192000 })).supported;
  const opusOk = mix && fmt === 'webm' && (await AudioEncoder.isConfigSupported({ codec: 'opus', sampleRate: sr, numberOfChannels: 2, bitrate: 160000 })).supported;
  const withAudio = !!(mix && (aacOk || opusOk));

  const mp4 = fmt === 'mp4' ? new Muxer({ target: new ArrayBufferTarget(), video: { codec: picked.mux === 'hevc' ? 'hevc' : picked.mux === 'av1' ? 'av1' : 'avc', width: w, height: h, frameRate: o.fps }, ...(withAudio ? { audio: { codec: 'aac' as const, numberOfChannels: 2, sampleRate: sr } } : {}), fastStart: 'in-memory' }) : null;
  const webm = fmt === 'webm' ? new WebmMuxer({ target: new WebmTarget(), video: { codec: picked.mux === 'vp8' ? 'V_VP8' : picked.mux === 'av1' ? 'V_AV1' : 'V_VP9', width: w, height: h, frameRate: o.fps }, ...(withAudio ? { audio: { codec: 'A_OPUS' as const, numberOfChannels: 2, sampleRate: sr } } : {}) }) : null;

  let failure: Error | null = null;
  const venc = new VideoEncoder({
    output: (chunk, meta) => { if (mp4) mp4.addVideoChunk(chunk, meta); else webm!.addVideoChunk(chunk, meta); },
    error: (e) => { failure = new Error(`Video encoder failed: ${e.message}`); },
  });
  venc.configure(picked.cfg);

  const cv = new OffscreenCanvas(w, h), ctx = cv.getContext('2d')!;
  const t0 = performance.now();
  for (let i = 0; i < frames; i++) {
    if (o.signal?.aborted) { venc.close(); throw new DOMException('Export cancelled', 'AbortError'); }
    if (failure) throw failure;
    const t = r0 + Math.min(i / o.fps, total - 1e-4);
    await prepareFrame(p, pool, t);
    renderFrame(ctx, p, pool, t);
    const frame = new VideoFrame(cv, { timestamp: Math.round((i * 1e6) / o.fps), duration: Math.round(1e6 / o.fps) });
    venc.encode(frame, { keyFrame: i % (o.fps * 2) === 0 }); frame.close();
    while (venc.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 4));
    if (i % 4 === 0) {
      const el = (performance.now() - t0) / 1000, eta = i ? (el / i) * (frames - i) : 0;
      o.onProgress?.(i / frames * (withAudio ? 0.95 : 1), `Frame ${i} of ${frames}, about ${Math.ceil(eta)}s left`);
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  await venc.flush(); venc.close();
  if (failure) throw failure;

  if (withAudio && mix) {
    o.onProgress?.(0.95, 'Encoding audio');
    const aenc = new AudioEncoder({
      output: (chunk, meta) => { if (mp4) mp4.addAudioChunk(chunk, meta); else webm!.addAudioChunk(chunk, meta); },
      error: (e) => { failure = new Error(`Audio encoder failed: ${e.message}`); },
    });
    aenc.configure(fmt === 'mp4' ? { codec: 'mp4a.40.2', sampleRate: sr, numberOfChannels: 2, bitrate: 192000 } : { codec: 'opus', sampleRate: sr, numberOfChannels: 2, bitrate: 160000 });
    const L = mix.getChannelData(0), R = mix.numberOfChannels > 1 ? mix.getChannelData(1) : L, step = 4800;
    for (let off = 0; off < L.length; off += step) {
      const n = Math.min(step, L.length - off), data = new Float32Array(n * 2);
      data.set(L.subarray(off, off + n), 0); data.set(R.subarray(off, off + n), n);
      const ad = new AudioData({ format: 'f32-planar', sampleRate: sr, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((off / sr) * 1e6), data });
      aenc.encode(ad); ad.close();
    }
    await aenc.flush(); aenc.close();
    if (failure) throw failure;
  }
  mp4?.finalize(); webm?.finalize();
  const buf = (mp4 ? mp4.target : webm!.target).buffer;
  const mime = fmt === 'mp4' ? 'video/mp4' : 'video/webm';
  o.onProgress?.(1, 'Done');
  return { blob: new Blob([buf], { type: mime }), ext: fmt, mime };
}
