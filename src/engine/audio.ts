import { ensurePitch } from './pitch';
import type { Clip, Project } from '../model/types';
import { clipEnd, propAt, sourceTime, speedAt } from '../model/time';
import { applyAfx } from './afx';
import type { MediaPool } from './media';

export const hasAudioClip = (c: Clip) => (c.kind === 'video' || c.kind === 'audio') && !!c.mediaId && !c.freeze;

/** Load audio for every clip that has some, so the mix can be built. Silent videos are skipped. */
export async function loadAudio(p: Project, pool: MediaPool) {
  const ids = new Set(p.clips.filter(hasAudioClip).map((c) => c.mediaId!));
  await Promise.all([...ids].map((id) => pool.audio(id).catch(() => undefined)));
  const dn = new Set(p.clips.filter((c) => hasAudioClip(c) && c.denoise).map((c) => c.mediaId!));
  await Promise.all([...dn].map((id) => pool.clean(id).catch(() => undefined)));
}

const ENV_HZ = 20;
/** 0..1 per 50 ms: how much speech or other non-music sound is playing at each moment of the timeline. */
export function speechEnvelope(p: Project, pool: MediaPool, total: number): Float32Array {
  const env = new Float32Array(Math.ceil(total * ENV_HZ) + 2), musicTracks = new Set(p.tracks.filter((t) => t.kind === 'music').map((t) => t.id));
  for (const c of p.clips) {
    if (!hasAudioClip(c) || c.muted || musicTracks.has(c.trackId)) continue;
    const b = pool.cachedAudio(c.mediaId!); if (!b) continue;
    const d = b.getChannelData(0), w = Math.round(b.sampleRate * 0.05);
    for (let i = Math.floor(c.start * ENV_HZ); i < Math.min(env.length, Math.ceil(clipEnd(c) * ENV_HZ)); i++) {
      const src = Math.round(sourceTime(c, Math.min(c.dur, Math.max(0, i / ENV_HZ - c.start))) * b.sampleRate); let s = 0, n = 0;
      for (let k = src; k < Math.min(d.length, src + w); k += 4) { s += d[k] * d[k]; n++; }
      if (n && Math.sqrt(s / n) * c.volume > 0.015) env[i] = 1;
    }
  }
  // quick attack, slow release so music swells back gently
  for (let i = 1; i < env.length; i++) env[i] = Math.max(env[i], env[i - 1] - 0.08);
  for (let i = env.length - 2; i >= 0; i--) env[i] = Math.max(env[i], env[i + 1] - 0.25);
  return env;
}

function gainCurve(c: Clip, track: boolean, from: number, len: number, duck?: { env: Float32Array; amount: number }): Float32Array {
  const n = Math.max(2, Math.min(2000, Math.ceil(len * 40)));
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const local = from + (i / (n - 1)) * len;
    let g = c.muted || track ? 0 : propAt(c, 'volume', local) * c.volume * (c.volume === 0 ? 0 : 1);
    if (c.fadeIn > 0) g *= Math.min(1, local / c.fadeIn);
    if (c.fadeOut > 0) g *= Math.min(1, (c.dur - local) / c.fadeOut);
    if (duck) g *= 1 - duck.amount * (duck.env[Math.min(duck.env.length - 1, Math.round((c.start + local) * ENV_HZ))] ?? 0);
    out[i] = Math.max(0, g);
  }
  return out;
}

/**
 * Schedule every audible clip into `ctx`. Timeline time `from` plays at ctx time `when`.
 * Returns a function that stops everything.
 */
export function scheduleMix(ctx: BaseAudioContext, p: Project, pool: MediaPool, from: number, when: number, to = Infinity, pace = 1): () => void {
  const nodes: AudioScheduledSourceNode[] = [];
  const anySolo = p.tracks.some((t) => t.solo), mutedTracks = new Set(p.tracks.filter((t) => t.muted || (anySolo && !t.solo)).map((t) => t.id));
  const musicTracks = new Set(p.tracks.filter((t) => t.kind === 'music').map((t) => t.id));
  const total = p.clips.reduce((m, c) => Math.max(m, clipEnd(c)), 0);
  const duck = p.duck ? { env: speechEnvelope(p, pool, total), amount: p.duck } : undefined;
  for (const c of p.clips) {
    if (!hasAudioClip(c) || clipEnd(c) <= from || c.start >= to) continue;
    const buf = c.reverse ? pool.reversedAudio(c.mediaId!) : (c.denoise ? pool.cachedClean(c.mediaId!) : undefined) ?? pool.cachedAudio(c.mediaId!);
    if (!buf) continue;
    const local0 = Math.max(0, from - c.start), local1 = Math.min(c.dur, to - c.start), len = local1 - local0;
    if (len <= 0.001) continue;
    const src = ctx.createBufferSource(); src.buffer = buf;
    const rate = c.speedCurve?.length ? 1 : c.speed, wall = len / pace;
    const pos = c.reverse ? buf.duration - sourceTime(c, local0) : sourceTime(c, local0);
    if (c.speedCurve?.length) {
      const steps = Math.max(2, Math.min(512, Math.ceil(len * 20)));
      const curve = new Float32Array(steps);
      for (let i = 0; i < steps; i++) curve[i] = speedAt(c, (local0 + (i / (steps - 1)) * len) / c.dur);
      src.playbackRate.setValueCurveAtTime(curve.map((v) => v * pace), Math.max(0, when + (c.start + local0 - from) / pace), wall);
    } else src.playbackRate.value = rate * pace;
    const g = ctx.createGain();
    g.gain.setValueCurveAtTime(gainCurve(c, mutedTracks.has(c.trackId), local0, len, musicTracks.has(c.trackId) ? duck : undefined), Math.max(0, when + (c.start + local0 - from) / pace), wall);
    let tail: AudioNode = src;
    if (c.denoise) { const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 80; src.connect(hp); tail = hp; }
    const at = Math.max(0, when + (c.start + local0 - from) / pace);
    const keep = (c.keepPitch && rate !== 1 && !c.speedCurve?.length ? -12 * Math.log2(rate) : 0) - (pace !== 1 ? 12 * Math.log2(pace) : 0);
    tail = applyAfx(ctx, tail, keep ? { ...c.afx, pitch: (c.afx?.pitch ?? 0) + keep } : c.afx, at, local0, wall);
    tail.connect(g); g.connect(ctx.destination);
    src.start(at, Math.min(Math.max(0, pos), Math.max(0, buf.duration - 0.001)));
    src.stop(at + wall + 0.02);
    nodes.push(src);
  }
  return () => nodes.forEach((n) => { try { n.stop(); } catch { /* already stopped */ } });
}

export async function mixOffline(p: Project, pool: MediaPool, total: number, sampleRate = 48000, from = 0): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil(total * sampleRate)), sampleRate);
  await ensurePitch(ctx);
  scheduleMix(ctx, p, pool, from, 0, from + total);
  return ctx.startRendering();
}

/** Peak level 0..1 of a mix, used for loudness normalisation. */
export function peakOf(b: AudioBuffer): number {
  let m = 0; for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i += 4) m = Math.max(m, Math.abs(d[i])); } return m;
}
