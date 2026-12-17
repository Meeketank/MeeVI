/** Pitch shifter as an AudioWorklet: two overlapping delay taps whose delay slides, so pitch changes while timing does not. */
const CODE = `
class PitchShift extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [{ name: 'semi', defaultValue: 0, minValue: -24, maxValue: 24, automationRate: 'k-rate' }]; }
  constructor() { super(); this.N = 16384; this.buf = [new Float32Array(this.N), new Float32Array(this.N)]; this.w = 0; this.ph = 0; this.win = 2400; }
  process(inputs, outputs, params) {
    const inp = inputs[0], out = outputs[0], N = this.N, win = this.win, ratio = Math.pow(2, params.semi[0] / 12);
    for (let c = 0; c < out.length; c++) {
      const x = inp[c] || inp[0], b = this.buf[c] || this.buf[0]; let w = this.w, ph = this.ph;
      for (let i = 0; i < out[c].length; i++) {
        b[w] = x ? x[i] : 0;
        let s = 0;
        for (let k = 0; k < 2; k++) {
          const p = (ph + k * 0.5) % 1, d = p * win, rp = w - d, i0 = Math.floor(rp), fr = rp - i0, a = b[((i0 % N) + N) % N], bb = b[(((i0 + 1) % N) + N) % N], g = Math.sin(Math.PI * p);
          s += (a + (bb - a) * fr) * g * g;
        }
        out[c][i] = s; w = (w + 1) % N; ph += (1 - ratio) / win; ph -= Math.floor(ph);
      }
      if (c === out.length - 1) { this.w = w; this.ph = ph; }
    }
    return true;
  }
}
registerProcessor('pitch-shift', PitchShift);`;
const ready = new WeakSet<BaseAudioContext>();
export async function ensurePitch(ctx: BaseAudioContext): Promise<boolean> {
  if (ready.has(ctx)) return true;
  if (!ctx.audioWorklet) return false;
  try { const url = URL.createObjectURL(new Blob([CODE], { type: 'text/javascript' })); await ctx.audioWorklet.addModule(url); URL.revokeObjectURL(url); ready.add(ctx); return true; } catch { return false; }
}
export const pitchReady = (ctx: BaseAudioContext) => ready.has(ctx);
export function pitchNode(ctx: BaseAudioContext, semitones: number): AudioNode {
  const n = new AudioWorkletNode(ctx, 'pitch-shift', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] });
  n.parameters.get('semi')!.value = semitones; return n;
}
