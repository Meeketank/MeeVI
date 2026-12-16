/** Pure audio analysis used by silence cutting and beat sync. Works on plain Float32Array so it is easy to test. */

export function mono(b: AudioBuffer): Float32Array {
  const n = b.length, out = new Float32Array(n), ch = b.numberOfChannels;
  for (let c = 0; c < ch; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) out[i] += d[i] / ch; }
  return out;
}

export interface Range { start: number; end: number }

/** Quiet stretches longer than `minDur`, in seconds. `thresholdDb` is relative to the loudest part. */
export function findSilences(x: Float32Array, sr: number, minDur = 0.4, thresholdDb = -38, pad = 0.08): Range[] {
  const win = Math.max(1, Math.round(sr * 0.02)), n = Math.floor(x.length / win), rms = new Float32Array(n);
  let peak = 1e-9;
  for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < win; j++) { const v = x[i * win + j]; s += v * v; } rms[i] = Math.sqrt(s / win); peak = Math.max(peak, rms[i]); }
  const th = peak * Math.pow(10, thresholdDb / 20), out: Range[] = [];
  let from = -1;
  for (let i = 0; i <= n; i++) {
    const quiet = i < n && rms[i] < th;
    if (quiet && from < 0) from = i;
    if (!quiet && from >= 0) {
      const s = (from * win) / sr + pad, e = (i * win) / sr - pad;
      if (e - s >= minDur - 2 * pad) out.push({ start: s, end: e }); from = -1;
    }
  }
  return out;
}

/** Beat times in seconds and tempo estimate, from spectral-flux style onset energy and autocorrelation. */
export function detectBeats(x: Float32Array, sr: number): { bpm: number; beats: number[] } {
  const hop = Math.round(sr * 0.01), win = hop * 2, n = Math.floor((x.length - win) / hop);
  if (n < 200) return { bpm: 0, beats: [] };
  const energy = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < win; j++) { const v = x[i * hop + j]; s += v * v; } energy[i] = Math.sqrt(s / win); }
  const flux = new Float32Array(n);
  for (let i = 1; i < n; i++) flux[i] = Math.max(0, energy[i] - energy[i - 1]);
  // normalise against a moving average so quiet and loud passages count alike
  const norm = new Float32Array(n), m = 50;
  for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let k = Math.max(0, i - m); k < Math.min(n, i + m); k++) { s += flux[k]; c++; } norm[i] = Math.max(0, flux[i] - (s / c) * 1.2); }
  // tempo by autocorrelation of onsets, 70 to 180 bpm
  let best = 0, bestLag = 0;
  for (let bpm = 70; bpm <= 180; bpm += 0.5) {
    const lag = Math.round(6000 / bpm); let s = 0;
    for (let i = lag; i < n; i++) s += norm[i] * norm[i - lag] + 0.5 * (i >= 2 * lag ? norm[i] * norm[i - 2 * lag] : 0);
    if (s > best) { best = s; bestLag = lag; }
  }
  if (!bestLag) return { bpm: 0, beats: [] };
  // pick phase that collects the most onset energy, then lay a steady grid snapped to nearby onsets
  let phase = 0, pm = -1;
  for (let p = 0; p < bestLag; p++) { let s = 0; for (let i = p; i < n; i += bestLag) s += norm[i]; if (s > pm) { pm = s; phase = p; } }
  const beats: number[] = [];
  for (let i = phase; i < n; i += bestLag) {
    let at = i, v = norm[i];
    for (let k = -3; k <= 3; k++) { const j = i + k; if (j >= 0 && j < n && norm[j] > v) { v = norm[j]; at = j; } }
    beats.push((at * hop) / sr);
  }
  return { bpm: Math.round((6000 / bestLag) * 10) / 10, beats };
}

/** Quietest-frame noise estimate then spectral subtraction. One channel in, one out. */
export function denoiseChannel(x: Float32Array, strength = 1): Float32Array {
  const N = 1024, H = N / 2, win = new Float32Array(N);
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N);
  const frames = Math.max(0, Math.floor((x.length - N) / H));
  if (frames < 8) return x;
  const mags: Float32Array[] = [], re = new Float32Array(N), im = new Float32Array(N), store: { re: Float32Array; im: Float32Array }[] = [];
  const energy = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    for (let i = 0; i < N; i++) { re[i] = x[f * H + i] * win[i]; im[i] = 0; }
    fft(re, im, false);
    const mag = new Float32Array(H + 1); let e = 0;
    for (let k = 0; k <= H; k++) { mag[k] = Math.hypot(re[k], im[k]); e += mag[k]; }
    mags.push(mag); energy[f] = e; store.push({ re: re.slice(), im: im.slice() });
  }
  const order = [...energy.keys()].sort((a, b) => energy[a] - energy[b]).slice(0, Math.max(4, Math.floor(frames * 0.1)));
  const noiseMag = new Float32Array(H + 1);
  for (const f of order) for (let k = 0; k <= H; k++) noiseMag[k] += mags[f][k] / order.length;
  const out = new Float32Array(x.length), norm = new Float32Array(x.length), prevGain = new Float32Array(H + 1).fill(1);
  const over = 1.6 * strength;
  for (let f = 0; f < frames; f++) {
    const { re: r, im: m } = store[f], r2 = new Float32Array(N), i2 = new Float32Array(N);
    for (let k = 0; k <= H; k++) {
      let g = Math.max(0.08, 1 - (over * noiseMag[k]) / (mags[f][k] + 1e-9));
      g = 0.6 * prevGain[k] + 0.4 * g; prevGain[k] = g;
      r2[k] = r[k] * g; i2[k] = m[k] * g; if (k > 0 && k < H) { r2[N - k] = r[N - k] * g; i2[N - k] = m[N - k] * g; }
    }
    fft(r2, i2, true);
    for (let i = 0; i < N; i++) { out[f * H + i] += r2[i] * win[i]; norm[f * H + i] += win[i] * win[i]; }
  }
  for (let i = 0; i < out.length; i++) out[i] = norm[i] > 1e-3 ? out[i] / norm[i] : x[i];
  return out;
}

/** In-place radix-2 FFT. */
export function fft(re: Float32Array, im: Float32Array, inverse: boolean) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((inverse ? 2 : -2) * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let j = 0; j < len / 2; j++) {
        const a = i + j, b = a + len / 2, tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
  if (inverse) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}
