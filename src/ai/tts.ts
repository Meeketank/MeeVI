export const VOICES: [string, string][] = [['af_heart', 'Heart (US woman)'], ['af_bella', 'Bella (US woman)'], ['af_nicole', 'Nicole (US woman, calm)'], ['am_michael', 'Michael (US man)'], ['am_fenrir', 'Fenrir (US man, deep)'], ['bf_emma', 'Emma (UK woman)'], ['bm_george', 'George (UK man)'], ['hf_alpha', 'Alpha (Hindi woman)'], ['hf_beta', 'Beta (Hindi woman)'], ['hm_omega', 'Omega (Hindi man)'], ['hm_psi', 'Psi (Hindi man)'], ['ef_dora', 'Dora (Spanish woman)'], ['ff_siwis', 'Siwis (French woman)'], ['if_sara', 'Sara (Italian woman)'], ['pf_dora', 'Dora (Portuguese woman)']];
let worker: Worker | null = null, nextId = 1;

export function speak(text: string, voice: string, onProgress: (v: number) => void): Promise<{ audio: Float32Array; rate: number }> {
  worker ??= new Worker(new URL('./tts.worker.ts', import.meta.url), { type: 'module' });
  const id = nextId++, w = worker;
  return new Promise((res, rej) => {
    const on = (e: MessageEvent) => {
      if (e.data.id !== id) return;
      if (e.data.type === 'progress') onProgress(e.data.value);
      else { w.removeEventListener('message', on); e.data.type === 'error' ? rej(new Error(e.data.message)) : res({ audio: e.data.audio, rate: e.data.rate }); }
    };
    w.addEventListener('message', on); w.postMessage({ id, text, voice });
  });
}
