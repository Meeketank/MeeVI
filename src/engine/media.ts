import type { Clip, MediaItem } from '../model/types';
import { uid } from '../model/ops';

export interface Entry { blob: Blob; url: string }
type Drawable = HTMLImageElement | ImageBitmap;

export function seekVideo(v: HTMLVideoElement, t: number): Promise<void> {
  const tt = Math.max(0, Math.min(t, (v.duration || t) - 0.001));
  if (Math.abs(v.currentTime - tt) < 1 / 240 && v.readyState >= 2) return Promise.resolve();
  return new Promise((res) => {
    const done = () => { v.removeEventListener('seeked', done); clearTimeout(to); res(); };
    const to = setTimeout(done, 2500);
    v.addEventListener('seeked', done);
    v.currentTime = tt;
  });
}

function loadVideo(url: string): Promise<HTMLVideoElement> {
  return new Promise((res, rej) => {
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.crossOrigin = 'anonymous';
    v.onloadedmetadata = () => res(v);
    v.onerror = () => rej(new Error('This video format cannot be opened by the browser.'));
    v.src = url;
  });
}

export class MediaPool {
  files = new Map<string, Entry>();
  private videos = new Map<string, HTMLVideoElement>();
  private images = new Map<string, Drawable>();
  private buffers = new Map<string, AudioBuffer>();
  private reversed = new Map<string, AudioBuffer>();
  private peaks = new Map<string, Float32Array>();
  private thumbs = new Map<string, ImageBitmap[]>();
  silent = new Set<string>();
  masks = new Map<string, OffscreenCanvas>();   // person cutout masks by clip id
  private cleaned = new Map<string, AudioBuffer>();
  private audioCtx?: AudioContext;

  get ctx(): AudioContext { return (this.audioCtx ??= new AudioContext()); }

  /** Register a file and read its properties. `id` is reused when restoring a draft. */
  async add(file: Blob, name: string, id = uid('m')): Promise<MediaItem> {
    const url = URL.createObjectURL(file);
    this.files.set(id, { blob: file, url });
    const type = file.type || '';
    if (type.startsWith('image/')) {
      const img = await createImageBitmap(file);
      this.images.set(id, img);
      return { id, name, kind: 'image', dur: 3, w: img.width, h: img.height, hasAudio: false };
    }
    if (type.startsWith('audio/')) {
      const buf = await this.audio(id);
      return { id, name, kind: 'audio', dur: buf.duration, w: 0, h: 0, hasAudio: true };
    }
    const v = await loadVideo(url);
    return { id, name, kind: 'video', dur: v.duration, w: v.videoWidth, h: v.videoHeight, hasAudio: true };
  }

  /** Replace the picture of an image media (used by background removal and photo edits). */
  async replaceImage(id: string, blob: Blob) {
    const old = this.files.get(id); if (old) URL.revokeObjectURL(old.url);
    this.files.set(id, { blob, url: URL.createObjectURL(blob) });
    this.images.set(id, await createImageBitmap(blob));
  }

  image(mediaId: string): Drawable | undefined { return this.images.get(mediaId); }

  video(clip: Clip): HTMLVideoElement | undefined {
    if (!clip.mediaId) return undefined;
    let v = this.videos.get(clip.id);
    if (!v) {
      const f = this.files.get(clip.mediaId); if (!f) return undefined;
      v = document.createElement('video');
      v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = f.url;
      this.videos.set(clip.id, v);
    }
    return v;
  }
  dropVideos(keep: Set<string>) { for (const [k, v] of this.videos) if (!keep.has(k)) { v.removeAttribute('src'); v.load(); this.videos.delete(k); } }

  async audio(mediaId: string): Promise<AudioBuffer> {
    const have = this.buffers.get(mediaId); if (have) return have;
    const f = this.files.get(mediaId); if (!f) throw new Error('missing media');
    const data = await f.blob.arrayBuffer();
    try {
      const buf = await this.ctx.decodeAudioData(data);
      this.buffers.set(mediaId, buf);
      return buf;
    } catch (e) { this.silent.add(mediaId); throw e; }
  }
  setAudio(mediaId: string, b: AudioBuffer) { this.buffers.set(mediaId, b); this.reversed.delete(mediaId); this.peaks.delete(mediaId); }
  cachedAudio(mediaId: string) { return this.buffers.get(mediaId); }

  /** Noise-reduced copy of a media's audio (computed once, then cached). */
  async clean(mediaId: string): Promise<AudioBuffer> {
    const have = this.cleaned.get(mediaId); if (have) return have;
    const b = await this.audio(mediaId);
    const { denoiseChannel } = await import('../ai/analysis');
    const out = new AudioBuffer({ length: b.length, numberOfChannels: b.numberOfChannels, sampleRate: b.sampleRate });
    for (let c = 0; c < b.numberOfChannels; c++) { out.copyToChannel(denoiseChannel(b.getChannelData(c), 1) as Float32Array<ArrayBuffer>, c); await new Promise((r) => setTimeout(r, 0)); }
    this.cleaned.set(mediaId, out); return out;
  }
  cachedClean(mediaId: string) { return this.cleaned.get(mediaId); }

  reversedAudio(mediaId: string): AudioBuffer | undefined {
    const b = this.buffers.get(mediaId); if (!b) return undefined;
    let r = this.reversed.get(mediaId);
    if (!r) {
      r = new AudioBuffer({ length: b.length, numberOfChannels: b.numberOfChannels, sampleRate: b.sampleRate });
      for (let c = 0; c < b.numberOfChannels; c++) r.copyToChannel(b.getChannelData(c).slice().reverse(), c);
      this.reversed.set(mediaId, r);
    }
    return r;
  }

  waveform(mediaId: string, bins = 2000): Float32Array | undefined {
    const have = this.peaks.get(mediaId); if (have) return have;
    const b = this.buffers.get(mediaId); if (!b) return undefined;
    const out = new Float32Array(bins), d = b.getChannelData(0), step = Math.max(1, Math.floor(d.length / bins));
    for (let i = 0; i < bins; i++) { let m = 0; const s = i * step; for (let j = s; j < s + step && j < d.length; j += Math.max(1, step >> 4)) m = Math.max(m, Math.abs(d[j])); out[i] = m; }
    this.peaks.set(mediaId, out);
    return out;
  }

  /** A few thumbnails along a video, for the timeline strip. */
  async thumbnails(mediaId: string, count = 8): Promise<ImageBitmap[]> {
    const have = this.thumbs.get(mediaId); if (have) return have;
    const img = this.images.get(mediaId);
    if (img) { this.thumbs.set(mediaId, [await createImageBitmap(img, { resizeHeight: 64 })]); return this.thumbs.get(mediaId)!; }
    const f = this.files.get(mediaId); if (!f) return [];
    const v = await loadVideo(f.url);
    const out: ImageBitmap[] = [];
    for (let i = 0; i < count; i++) { await seekVideo(v, ((i + 0.5) / count) * v.duration); out.push(await createImageBitmap(v, { resizeHeight: 64 })); }
    this.thumbs.set(mediaId, out);
    return out;
  }
}
