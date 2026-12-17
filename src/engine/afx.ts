import { pitchNode, pitchReady } from './pitch';
/** Per-clip audio effects: 8D and 16D spatial orbit, bass and treble, room reverb. Also used by the standalone file converter. */
export type Spatial = 'off' | '8d' | '16d' | 'pan';
export interface AudioFx { spatial: Spatial; period: number; bass: number; mid: number; treble: number; reverb: number; comp: number; echo: number; chorus: number; flanger: number; pitch: number; gate: number; vocal: 'off' | 'isolate' | 'remove'; limit: number; deess: number; lowcut: number; voice: Voice }
export type Voice = 'none' | 'robot' | 'telephone' | 'radio' | 'megaphone' | 'underwater' | 'walkie talkie' | 'small speaker'
export const VOICES: Voice[] = ['none', 'robot', 'telephone', 'radio', 'megaphone', 'underwater', 'walkie talkie', 'small speaker']
export const NO_AFX: AudioFx = { spatial: 'off', period: 0, bass: 0, mid: 0, treble: 0, reverb: 0, comp: 0, echo: 0, chorus: 0, flanger: 0, pitch: 0, gate: 0, vocal: 'off', limit: 0, deess: 0, lowcut: 0, voice: 'none' };
export const SPATIAL_LIST: [Spatial, string][] = [['off', 'Off'], ['8d', '8D (sound circles your head)'], ['16d', '16D (faster, with height and distance)'], ['pan', 'Left and right sweep']];
const DEFAULT_PERIOD: Record<Spatial, number> = { off: 0, '8d': 8, '16d': 4, pan: 6 };
export const isAfx = (f?: Partial<AudioFx>) => !!f && (f.spatial !== undefined && f.spatial !== 'off' || !!f.bass || !!f.mid || !!f.treble || !!f.reverb || !!f.comp || !!f.echo || !!f.chorus || !!f.flanger || !!f.pitch || !!f.gate || (!!f.vocal && f.vocal !== 'off') || !!f.limit || !!f.deess || !!f.lowcut || (!!f.voice && f.voice !== 'none'));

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
  if (fx!.vocal && fx!.vocal !== 'off') {
    // vocals sit in the centre of most mixes: the middle (L+R) keeps them, the sides (L-R) hold everything else
    const sp = ctx.createChannelSplitter(2), mg = ctx.createChannelMerger(2), inv = ctx.createGain(); inv.gain.value = -1; tail.connect(sp);
    const out = ctx.createGain(); out.gain.value = 0.7; mg.connect(out);
    if (fx!.vocal === 'isolate') { const sum = ctx.createGain(); sp.connect(sum, 0); sp.connect(sum, 1); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 0.35; sum.connect(bp); bp.connect(mg, 0, 0); bp.connect(mg, 0, 1); }
    else { const diff = ctx.createGain(); sp.connect(diff, 0); const n = ctx.createGain(); n.gain.value = -1; sp.connect(n, 1); n.connect(diff); diff.connect(mg, 0, 0); diff.connect(mg, 0, 1); }
    tail = out;
  }
  if (fx!.gate) { const gt = ctx.createDynamicsCompressor(); gt.threshold.value = -60 + (1 - fx!.gate) * 30; gt.ratio.value = 1; gt.knee.value = 0; const ex = ctx.createGain(); ex.gain.value = 1; tail.connect(gt); const sh = ctx.createWaveShaper(), cv = new Float32Array(2048), th = 0.003 + fx!.gate * 0.03; for (let i = 0; i < 2048; i++) { const x = (i / 2047) * 2 - 1, a = Math.abs(x); cv[i] = a < th ? x * (a / th) ** 2 : x; } sh.curve = cv; gt.connect(sh); sh.connect(ex); tail = ex; }
  if (fx!.lowcut) { const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 40 + fx!.lowcut * 200; tail.connect(f); tail = f; }
  if (fx!.deess) { const f = ctx.createBiquadFilter(); f.type = 'peaking'; f.frequency.value = 6800; f.Q.value = 2; f.gain.value = -fx!.deess * 9; tail.connect(f); tail = f; }
  if (fx!.echo) { const d = ctx.createDelay(1.5); d.delayTime.value = 0.32; const fb = ctx.createGain(); fb.gain.value = 0.38 * fx!.echo + 0.1; const wet = ctx.createGain(); wet.gain.value = fx!.echo * 0.8; const sum = ctx.createGain(); tail.connect(sum); tail.connect(d); d.connect(fb); fb.connect(d); d.connect(wet); wet.connect(sum); tail = sum; }
  if (fx!.chorus) { const d = ctx.createDelay(0.05); d.delayTime.value = 0.022; const lfo = ctx.createOscillator(), dep = ctx.createGain(); lfo.frequency.value = 0.9; dep.gain.value = 0.004 * fx!.chorus * 2; lfo.connect(dep); dep.connect(d.delayTime); lfo.start(at); const wet = ctx.createGain(); wet.gain.value = 0.6 * fx!.chorus + 0.2; const sum = ctx.createGain(); tail.connect(sum); tail.connect(d); d.connect(wet); wet.connect(sum); tail = sum; }
  if (fx!.flanger) { const d = ctx.createDelay(0.02); d.delayTime.value = 0.004; const lfo = ctx.createOscillator(), dep = ctx.createGain(); lfo.frequency.value = 0.35; dep.gain.value = 0.003 * fx!.flanger; lfo.connect(dep); dep.connect(d.delayTime); lfo.start(at); const fb = ctx.createGain(); fb.gain.value = 0.5 * fx!.flanger; const wet = ctx.createGain(); wet.gain.value = 0.7; const sum = ctx.createGain(); tail.connect(sum); tail.connect(d); d.connect(fb); fb.connect(d); d.connect(wet); wet.connect(sum); tail = sum; }
  if (fx!.pitch && pitchReady(ctx)) { const n = pitchNode(ctx, fx!.pitch); tail.connect(n); tail = n; }
  const vo = fx!.voice ?? 'none';
  if (vo !== 'none') {
    const bp = (lo: number, hi: number) => { const a = ctx.createBiquadFilter(); a.type = 'highpass'; a.frequency.value = lo; const b = ctx.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = hi; tail.connect(a); a.connect(b); tail = b; };
    const shaper = (k: number) => { const w = ctx.createWaveShaper(), n = 1024, cv = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; cv[i] = ((1 + k) * x) / (1 + k * Math.abs(x)); } w.curve = cv; tail.connect(w); tail = w; };
    if (vo === 'robot') { const g = ctx.createGain(); g.gain.value = 0; const osc = ctx.createOscillator(); osc.frequency.value = 55; osc.type = 'square'; const amp = ctx.createGain(); amp.gain.value = 0.9; osc.connect(amp); amp.connect(g.gain); osc.start(at); tail.connect(g); const dry = ctx.createGain(); dry.gain.value = 0.25; const sum = ctx.createGain(); tail.connect(dry); dry.connect(sum); g.connect(sum); tail = sum; }
    else if (vo === 'telephone') { bp(500, 3200); shaper(2); }
    else if (vo === 'radio') { bp(300, 4500); shaper(6); }
    else if (vo === 'megaphone') { bp(600, 4000); shaper(12); }
    else if (vo === 'walkie talkie') { bp(450, 2800); shaper(18); }
    else if (vo === 'small speaker') { bp(400, 6000); }
    else if (vo === 'underwater') { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 450; f.Q.value = 4; tail.connect(f); tail = f; }
  }
  if (fx!.limit) { const k = ctx.createDynamicsCompressor(); k.threshold.value = -3 - (1 - fx!.limit) * 6; k.ratio.value = 20; k.knee.value = 0; k.attack.value = 0.001; k.release.value = 0.08; tail.connect(k); tail = k; }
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
