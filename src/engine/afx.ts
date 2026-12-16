/** Per-clip audio effects: 8D and 16D spatial orbit, bass and treble, room reverb. Also used by the standalone file converter. */
export type Spatial = 'off' | '8d' | '16d' | 'pan';
export interface AudioFx { spatial: Spatial; period: number; bass: number; mid: number; treble: number; reverb: number; comp: number }
export const NO_AFX: AudioFx = { spatial: 'off', period: 0, bass: 0, mid: 0, treble: 0, reverb: 0, comp: 0 };
export const SPATIAL_LIST: [Spatial, string][] = [['off', 'Off'], ['8d', '8D (sound circles your head)'], ['16d', '16D (faster, with height and distance)'], ['pan', 'Left and right sweep']];
const DEFAULT_PERIOD: Record<Spatial, number> = { off: 0, '8d': 8, '16d': 4, pan: 6 };
export const isAfx = (f?: Partial<AudioFx>) => !!f && (f.spatial !== undefined && f.spatial !== 'off' || !!f.bass || !!f.mid || !!f.treble || !!f.reverb || !!f.comp);

/** Where the sound sits at time t (seconds) as x (right), y (up), z (front). Head is at the origin. */
export function orbit(mode: Spatial, period: number, t: number): { x: number; y: number; z: number } {
  const p = period || DEFAULT_PERIOD[mode] || 8, a = (2 * Math.PI * t) / p;
  if (mode === '16d') { const r = 2.2 + 0.9 * Math.sin(a * 0.5); return { x: r * Math.sin(a), y: 1.2 * Math.sin(a * 1.5), z: r * Math.cos(a) }; }
  if (mode === 'pan') return { x: 3 * Math.sin(a), y: 0, z: 0.5 };
  return { x: 2 * Math.sin(a), y: 0, z: 2 * Math.cos(a) };
}

function impulse(ctx: BaseAudioContext, secs: number): AudioBuffer {
  const n = Math.floor(ctx.sampleRate * secs), b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3); }
  return b;
}

/**
 * Wire effects after `input`. The clip starts playing at context time `at`, `local0` seconds into its own timeline, for `len` seconds.
 * Returns the node to connect onward.
 */
export function applyAfx(ctx: BaseAudioContext, input: AudioNode, fx: Partial<AudioFx> | undefined, at: number, local0: number, len: number): AudioNode {
  if (!isAfx(fx)) return input;
  let tail = input;
  if (fx!.bass) { const f = ctx.createBiquadFilter(); f.type = 'lowshelf'; f.frequency.value = 140; f.gain.value = fx!.bass; tail.connect(f); tail = f; }
  if (fx!.mid) { const f = ctx.createBiquadFilter(); f.type = 'peaking'; f.frequency.value = 2500; f.Q.value = 0.9; f.gain.value = fx!.mid; tail.connect(f); tail = f; }
  if (fx!.treble) { const f = ctx.createBiquadFilter(); f.type = 'highshelf'; f.frequency.value = 4000; f.gain.value = fx!.treble; tail.connect(f); tail = f; }
  if (fx!.comp) { const k = ctx.createDynamicsCompressor(); k.threshold.value = -12 - fx!.comp * 24; k.ratio.value = 2 + fx!.comp * 10; k.attack.value = 0.005; k.release.value = 0.2; const mk = ctx.createGain(); mk.gain.value = 1 + fx!.comp * 0.8; tail.connect(k); k.connect(mk); tail = mk; }
  if (fx!.reverb) {
    const conv = ctx.createConvolver(); conv.buffer = impulse(ctx, 2.2); const wet = ctx.createGain(), dry = ctx.createGain(), sum = ctx.createGain();
    wet.gain.value = fx!.reverb; dry.gain.value = 1 - fx!.reverb * 0.4; tail.connect(dry); tail.connect(conv); conv.connect(wet); dry.connect(sum); wet.connect(sum); tail = sum;
  }
  const mode = fx!.spatial ?? 'off';
  if (mode !== 'off') {
    const pn = ctx.createPanner(); pn.panningModel = 'HRTF'; pn.distanceModel = 'inverse'; pn.refDistance = 2; pn.rolloffFactor = 0.6;
    const n = Math.max(2, Math.min(4000, Math.ceil(len * 30))), cx = new Float32Array(n), cy = new Float32Array(n), cz = new Float32Array(n);
    for (let i = 0; i < n; i++) { const o = orbit(mode, fx!.period || 0, local0 + (i / (n - 1)) * len); cx[i] = o.x; cy[i] = o.y; cz[i] = o.z; }
    const t0 = Math.max(0, at);
    pn.positionX.setValueCurveAtTime(cx, t0, len); pn.positionY.setValueCurveAtTime(cy, t0, len); pn.positionZ.setValueCurveAtTime(cz, t0, len);
    tail.connect(pn); tail = pn;
    // HRTF pans quieter than a plain stereo signal
    const make = ctx.createGain(); make.gain.value = 1.6; tail.connect(make); tail = make;
  }
  return tail;
}

/** One-tap fix for talking: cuts rumble, adds clarity, evens out loud and quiet words. */
export const VOICE_ENHANCE: Partial<AudioFx> = { bass: -2, mid: 3, treble: 2, comp: 0.5 };
