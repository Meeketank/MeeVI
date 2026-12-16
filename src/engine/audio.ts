import type { Clip, Project } from '../model/types';
import { clipEnd, propAt, sourceTime, speedAt } from '../model/time';
import type { MediaPool } from './media';

export const hasAudioClip = (c: Clip) => (c.kind === 'video' || c.kind === 'audio') && !!c.mediaId && !c.freeze;

/** Load audio for every clip that has some, so the mix can be built. Silent videos are skipped. */
export async function loadAudio(p: Project, pool: MediaPool) {
  const ids = new Set(p.clips.filter(hasAudioClip).map((c) => c.mediaId!));
  await Promise.all([...ids].map((id) => pool.audio(id).catch(() => undefined)));
}

function gainCurve(c: Clip, track: boolean, from: number, len: number): Float32Array {
  const n = Math.max(2, Math.min(2000, Math.ceil(len * 40)));
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const local = from + (i / (n - 1)) * len;
    let g = c.muted || track ? 0 : propAt(c, 'volume', local) * c.volume * (c.volume === 0 ? 0 : 1);
    if (c.fadeIn > 0) g *= Math.min(1, local / c.fadeIn);
    if (c.fadeOut > 0) g *= Math.min(1, (c.dur - local) / c.fadeOut);
    out[i] = Math.max(0, g);
  }
  return out;
}

/**
 * Schedule every audible clip into `ctx`. Timeline time `from` plays at ctx time `when`.
 * Returns a function that stops everything.
 */
export function scheduleMix(ctx: BaseAudioContext, p: Project, pool: MediaPool, from: number, when: number, to = Infinity): () => void {
  const nodes: AudioScheduledSourceNode[] = [];
  const mutedTracks = new Set(p.tracks.filter((t) => t.muted).map((t) => t.id));
  for (const c of p.clips) {
    if (!hasAudioClip(c) || clipEnd(c) <= from || c.start >= to) continue;
    const buf = c.reverse ? pool.reversedAudio(c.mediaId!) : pool.cachedAudio(c.mediaId!);
    if (!buf) continue;
    const local0 = Math.max(0, from - c.start), local1 = Math.min(c.dur, to - c.start), len = local1 - local0;
    if (len <= 0.001) continue;
    const src = ctx.createBufferSource(); src.buffer = buf;
    const rate = c.speedCurve?.length ? 1 : c.speed;
    const pos = c.reverse ? buf.duration - sourceTime(c, local0) : sourceTime(c, local0);
    if (c.speedCurve?.length) {
      const steps = Math.max(2, Math.min(512, Math.ceil(len * 20)));
      const curve = new Float32Array(steps);
      for (let i = 0; i < steps; i++) curve[i] = speedAt(c, (local0 + (i / (steps - 1)) * len) / c.dur);
      src.playbackRate.setValueCurveAtTime(curve, Math.max(0, when + (c.start + local0 - from)), len);
    } else src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.setValueCurveAtTime(gainCurve(c, mutedTracks.has(c.trackId), local0, len), Math.max(0, when + (c.start + local0 - from)), len);
    let tail: AudioNode = src;
    if (c.denoise) {
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 90;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 14000;
      src.connect(hp); hp.connect(lp); tail = lp;
    }
    tail.connect(g); g.connect(ctx.destination);
    const at = Math.max(0, when + (c.start + local0 - from));
    src.start(at, Math.min(Math.max(0, pos), Math.max(0, buf.duration - 0.001)));
    src.stop(at + len + 0.02);
    nodes.push(src);
  }
  return () => nodes.forEach((n) => { try { n.stop(); } catch { /* already stopped */ } });
}

export async function mixOffline(p: Project, pool: MediaPool, total: number, sampleRate = 48000): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil(total * sampleRate)), sampleRate);
  scheduleMix(ctx, p, pool, 0, 0, total);
  return ctx.startRendering();
}

/** Peak level 0..1 of a mix, used for loudness normalisation. */
export function peakOf(b: AudioBuffer): number {
  let m = 0; for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i += 4) m = Math.max(m, Math.abs(d[i])); } return m;
}
