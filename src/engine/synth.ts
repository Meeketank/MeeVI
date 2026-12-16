/** Built-in sound effects and music loops, generated offline so they are free and always available. */
const SR = 44100;
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

function noise(ctx: BaseAudioContext, dur: number) {
  const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = ctx.createBufferSource(); s.buffer = b; return s;
}
function env(ctx: BaseAudioContext, t: number, a: number, dur: number, peak = 1): GainNode {
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); return g;
}
function osc(ctx: BaseAudioContext, t: number, f0: number, f1: number, dur: number, type: OscillatorType, peak: number, a = 0.005, out: AudioNode = ctx.destination, lp = 0) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  const g = env(ctx, t, a, dur, peak); let n: AudioNode = o;
  if (lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; o.connect(f); n = f; }
  n.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
}
function nz(ctx: BaseAudioContext, t: number, dur: number, type: BiquadFilterType, f0: number, f1: number, peak: number, q = 1, a = 0.005, out: AudioNode = ctx.destination) {
  const n = noise(ctx, dur + 0.1), f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = env(ctx, t, a, dur, peak); n.connect(f); f.connect(g); g.connect(out); n.start(t); n.stop(t + dur + 0.1);
}
const kick = (c: BaseAudioContext, t: number, v = 0.9, out?: AudioNode) => { osc(c, t, 150, 45, 0.28, 'sine', v, 0.002, out); };
const snare = (c: BaseAudioContext, t: number, v = 0.5, out?: AudioNode) => { nz(c, t, 0.18, 'highpass', 1800, 1800, v, 1, 0.002, out); osc(c, t, 220, 160, 0.1, 'triangle', v * 0.5, 0.002, out); };
const hat = (c: BaseAudioContext, t: number, v = 0.2, out?: AudioNode) => { nz(c, t, 0.05, 'highpass', 7000, 7000, v, 1, 0.001, out); };
const clap = (c: BaseAudioContext, t: number, v = 0.5, out?: AudioNode) => { for (let i = 0; i < 3; i++) nz(c, t + i * 0.012, 0.09, 'bandpass', 1500, 1500, v, 1.2, 0.001, out); };

export const SFX: Record<string, { len: number; make: (c: BaseAudioContext) => void }> = {
  Whoosh: { len: 1, make: (c) => nz(c, 0.05, 0.8, 'bandpass', 300, 3500, 0.9, 1.5, 0.35) },
  'Whoosh back': { len: 1, make: (c) => nz(c, 0.05, 0.8, 'bandpass', 3500, 300, 0.9, 1.5, 0.05) },
  Swipe: { len: 0.5, make: (c) => nz(c, 0.02, 0.3, 'bandpass', 600, 5000, 0.8, 2, 0.1) },
  Pop: { len: 0.3, make: (c) => osc(c, 0.01, 520, 110, 0.12, 'sine', 0.9, 0.003) },
  Click: { len: 0.15, make: (c) => nz(c, 0.01, 0.03, 'highpass', 2500, 2500, 0.8, 1, 0.001) },
  Ding: { len: 1.6, make: (c) => { osc(c, 0.01, 1320, 1320, 1.4, 'sine', 0.6); osc(c, 0.01, 1980, 1980, 1, 'sine', 0.25); } },
  Notification: { len: 1.2, make: (c) => { osc(c, 0.01, 880, 880, 0.5, 'sine', 0.55); osc(c, 0.16, 1320, 1320, 0.8, 'sine', 0.55); } },
  Success: { len: 1.5, make: (c) => [523, 659, 784, 1047].forEach((f, i) => osc(c, 0.01 + i * 0.09, f, f, 0.7, 'triangle', 0.4)) },
  Error: { len: 0.8, make: (c) => { osc(c, 0.01, 300, 300, 0.25, 'square', 0.25, 0.005, c.destination, 1200); osc(c, 0.22, 200, 200, 0.4, 'square', 0.25, 0.005, c.destination, 1000); } },
  Boom: { len: 2, make: (c) => { osc(c, 0.01, 110, 28, 1.6, 'sine', 1, 0.005); nz(c, 0.01, 1.2, 'lowpass', 600, 80, 0.8, 1, 0.005); } },
  Riser: { len: 3, make: (c) => { nz(c, 0.01, 2.8, 'bandpass', 200, 7000, 0.7, 2, 2.4); osc(c, 0.01, 100, 1600, 2.8, 'sawtooth', 0.25, 2.5, c.destination, 3000); } },
  Impact: { len: 2.2, make: (c) => { kick(c, 0.01, 1); osc(c, 0.01, 70, 25, 1.8, 'sine', 0.9); nz(c, 0.01, 1.5, 'lowpass', 1200, 100, 0.7); } },
  Sparkle: { len: 1.6, make: (c) => { for (let i = 0; i < 14; i++) osc(c, 0.02 + Math.random() * 1.1, 2000 + Math.random() * 4000, 2000 + Math.random() * 4000, 0.25, 'sine', 0.25); } },
  Laser: { len: 0.6, make: (c) => osc(c, 0.01, 2200, 180, 0.35, 'sawtooth', 0.4, 0.003, c.destination, 5000) },
  'Camera shutter': { len: 0.4, make: (c) => { nz(c, 0.01, 0.025, 'highpass', 3000, 3000, 0.9, 1, 0.001); nz(c, 0.07, 0.04, 'bandpass', 1800, 1800, 0.7, 2, 0.001); } },
  Typing: { len: 2, make: (c) => { for (let i = 0; i < 18; i++) nz(c, 0.02 + i * 0.1 + Math.random() * 0.04, 0.025, 'highpass', 2200 + Math.random() * 1500, 2000, 0.5, 1, 0.001); } },
  Applause: { len: 3.5, make: (c) => { for (let i = 0; i < 160; i++) nz(c, Math.random() * 3, 0.04 + Math.random() * 0.04, 'bandpass', 1500 + Math.random() * 2500, 1500, 0.15 * (1 - Math.abs(i / 160 - 0.5)), 1, 0.001); } },
  Heartbeat: { len: 2.4, make: (c) => { for (let i = 0; i < 3; i++) { osc(c, 0.02 + i * 0.8, 90, 40, 0.18, 'sine', 0.9); osc(c, 0.22 + i * 0.8, 80, 38, 0.15, 'sine', 0.6); } } },
  'Glitch': { len: 0.7, make: (c) => { for (let i = 0; i < 9; i++) osc(c, 0.02 + i * 0.05, 200 + Math.random() * 2500, 200 + Math.random() * 2500, 0.04, 'square', 0.25); } },
  Wind: { len: 4, make: (c) => nz(c, 0.01, 3.8, 'bandpass', 400, 700, 0.5, 0.8, 1.5) },
  Rain: { len: 4, make: (c) => nz(c, 0.01, 3.8, 'highpass', 3000, 3000, 0.35, 0.5, 0.3) },
  'Drum roll': { len: 2.5, make: (c) => { for (let i = 0; i < 40; i++) snare(c, 0.02 + i * 0.05, 0.1 + (i / 40) * 0.4); snare(c, 2.1, 0.8); kick(c, 2.1, 1); } },
  'Cash register': { len: 1.4, make: (c) => { nz(c, 0.01, 0.05, 'highpass', 4000, 4000, 0.6); osc(c, 0.12, 2637, 2637, 1, 'sine', 0.45); osc(c, 0.12, 3951, 3951, 0.8, 'sine', 0.2); } },
};

export interface SongSpec {
  bpm: number; bars: number[][]; pad: OscillatorType; padLp: number; padVol: number;
  arp?: { steps: number[]; wave: OscillatorType; vol: number; rate: 2 | 4; oct: number };
  bass?: { wave: OscillatorType; vol: number; style: 'root' | 'pulse' | 'walk' };
  kick?: string; snare?: string; hat?: string; clap?: string; swell?: boolean; hiss?: boolean;
}
const C = (n: number, ...i: number[]) => i.map((x) => n + x);
export const SONGS: Record<string, SongSpec> = {
  'Chill lofi': { bpm: 78, bars: [C(60, 0, 4, 7, 11), C(57, 0, 3, 7, 10), C(53, 0, 4, 7, 11), C(55, 0, 4, 7, 10)], pad: 'triangle', padLp: 1400, padVol: 0.12, arp: { steps: [0, 2, 1, 3, 2, 1, 3, 2], wave: 'sine', vol: 0.1, rate: 2, oct: 1 }, bass: { wave: 'sine', vol: 0.35, style: 'root' }, kick: 'x.....x.x.......', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', hiss: true },
  'Upbeat pop': { bpm: 124, bars: [C(60, 0, 4, 7), C(55, 0, 4, 7), C(57, 0, 3, 7), C(53, 0, 4, 7)], pad: 'sawtooth', padLp: 2400, padVol: 0.07, arp: { steps: [0, 1, 2, 1, 0, 1, 2, 1, 0, 1, 2, 1, 0, 1, 2, 1], wave: 'square', vol: 0.06, rate: 4, oct: 1 }, bass: { wave: 'sawtooth', vol: 0.2, style: 'pulse' }, kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.', clap: '....x.......x...' },
  Cinematic: { bpm: 70, bars: [C(57, 0, 3, 7, 12), C(53, 0, 4, 7, 12), C(60, 0, 4, 7, 12), C(55, 0, 4, 7, 11)], pad: 'sawtooth', padLp: 900, padVol: 0.16, bass: { wave: 'sine', vol: 0.4, style: 'root' }, kick: 'x...............', swell: true },
  'Dance EDM': { bpm: 128, bars: [C(57, 0, 3, 7), C(53, 0, 4, 7), C(60, 0, 4, 7), C(55, 0, 4, 7)], pad: 'sawtooth', padLp: 3200, padVol: 0.09, arp: { steps: [0, 2, 1, 2, 0, 2, 1, 2], wave: 'sawtooth', vol: 0.05, rate: 4, oct: 2 }, bass: { wave: 'sawtooth', vol: 0.22, style: 'pulse' }, kick: 'x...x...x...x...', hat: '..x...x...x...x.', clap: '....x.......x...' },
  'Happy acoustic': { bpm: 100, bars: [C(60, 0, 4, 7), C(62, 0, 3, 7), C(57, 0, 3, 7), C(55, 0, 4, 7)], pad: 'triangle', padLp: 2200, padVol: 0.06, arp: { steps: [0, 1, 2, 1, 2, 1, 0, 1], wave: 'triangle', vol: 0.16, rate: 2, oct: 1 }, bass: { wave: 'triangle', vol: 0.3, style: 'root' }, kick: 'x.......x.......', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' },
  'Dark trap': { bpm: 140, bars: [C(57, 0, 3, 7), C(57, 0, 3, 7), C(53, 0, 3, 7), C(55, 0, 3, 7)], pad: 'sawtooth', padLp: 700, padVol: 0.1, bass: { wave: 'sine', vol: 0.6, style: 'pulse' }, kick: 'x.....x..x......', snare: '........x.......', hat: 'xxxxxxxxxxxxxxxx' },
  'Inspiring': { bpm: 110, bars: [C(60, 0, 4, 7), C(57, 0, 3, 7), C(53, 0, 4, 7), C(55, 0, 4, 7)], pad: 'triangle', padLp: 2600, padVol: 0.12, arp: { steps: [0, 1, 2, 3, 2, 1, 0, 1], wave: 'triangle', vol: 0.12, rate: 2, oct: 1 }, bass: { wave: 'sine', vol: 0.3, style: 'root' }, kick: 'x.......x.......', clap: '....x.......x...', swell: true },
  Synthwave: { bpm: 100, bars: [C(57, 0, 3, 7), C(53, 0, 4, 7), C(48, 0, 4, 7), C(55, 0, 4, 7)], pad: 'sawtooth', padLp: 1800, padVol: 0.09, arp: { steps: [0, 1, 2, 3, 2, 1, 2, 3], wave: 'sawtooth', vol: 0.06, rate: 4, oct: 1 }, bass: { wave: 'sawtooth', vol: 0.25, style: 'pulse' }, kick: 'x...x...x...x...', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' },
};

async function offline(sec: number, build: (c: OfflineAudioContext) => void): Promise<AudioBuffer> {
  const c = new OfflineAudioContext(2, Math.ceil(sec * SR), SR); build(c); return c.startRendering();
}
export const renderSfx = (name: string) => offline(SFX[name].len, (c) => SFX[name].make(c));

export function renderSong(name: string, seconds = 32): Promise<AudioBuffer> {
  const s = SONGS[name], beat = 60 / s.bpm, bar = beat * 4, step = beat / 4;
  return offline(seconds, (c) => {
    const master = c.createGain(); master.gain.value = 0.8; master.connect(c.destination);
    const nBars = Math.ceil(seconds / bar);
    for (let b = 0; b < nBars; b++) {
      const t0 = b * bar, chord = s.bars[b % s.bars.length];
      chord.forEach((m) => { osc(c, t0, mtof(m), mtof(m), bar * 0.98, s.pad, s.padVol, s.swell ? bar * 0.5 : 0.04, master, s.padLp); });
      if (s.bass) {
        const root = chord[0] - 24;
        if (s.bass.style === 'root') osc(c, t0, mtof(root), mtof(root), bar * 0.95, s.bass.wave, s.bass.vol, 0.02, master, 400);
        else for (let i = 0; i < 8; i++) osc(c, t0 + i * beat / 2, mtof(root + (i % 4 === 3 ? 7 : 0)), mtof(root + (i % 4 === 3 ? 7 : 0)), beat * 0.45, s.bass.wave, s.bass.vol, 0.005, master, 700);
      }
      if (s.arp) { const per = s.arp.rate === 4 ? step : beat / 2, n = Math.round(bar / per); for (let i = 0; i < n; i++) { const m = chord[s.arp.steps[i % s.arp.steps.length] % chord.length] + 12 * s.arp.oct; osc(c, t0 + i * per, mtof(m), mtof(m), per * 1.6, s.arp.wave, s.arp.vol, 0.004, master, 3500); } }
      for (let i = 0; i < 16; i++) {
        const t = t0 + i * step;
        if (s.kick?.[i] === 'x') kick(c, t, 0.85, master); if (s.snare?.[i] === 'x') snare(c, t, 0.35, master);
        if (s.hat?.[i] === 'x') hat(c, t, 0.12, master); if (s.clap?.[i] === 'x') clap(c, t, 0.3, master);
      }
    }
    if (s.hiss) nz(c, 0, seconds, 'highpass', 6000, 6000, 0.012, 1, 0.1, master);
    master.gain.setValueAtTime(0.8, seconds - 1.2); master.gain.linearRampToValueAtTime(0, seconds - 0.05);
  });
}

export function toWav(buf: AudioBuffer): Blob {
  const ch = buf.numberOfChannels, n = buf.length, out = new DataView(new ArrayBuffer(44 + n * ch * 2));
  const w = (o: number, s: string) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); out.setUint32(4, 36 + n * ch * 2, true); w(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, ch, true);
  out.setUint32(24, buf.sampleRate, true); out.setUint32(28, buf.sampleRate * ch * 2, true); out.setUint16(32, ch * 2, true); out.setUint16(34, 16, true); w(36, 'data'); out.setUint32(40, n * ch * 2, true);
  const d = Array.from({ length: ch }, (_, c) => buf.getChannelData(c));
  for (let i = 0, o = 44; i < n; i++) for (let c = 0; c < ch; c++, o += 2) out.setInt16(o, Math.max(-1, Math.min(1, d[c][i])) * 0x7fff, true);
  return new Blob([out], { type: 'audio/wav' });
}
