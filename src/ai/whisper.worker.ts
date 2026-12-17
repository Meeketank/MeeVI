import { pipeline, env } from '@huggingface/transformers';

env.backends.onnx.wasm!.wasmPaths = '/vendor/ort/';
type Asr = (a: Float32Array, o: Record<string, unknown>) => Promise<{ chunks?: { text: string; timestamp: [number, number | null] }[]; text: string }>;
const loaded = new Map<string, Asr>();

const ctx = self as unknown as { postMessage(m: unknown): void; onmessage: ((e: MessageEvent<{ id: number; audio: Float32Array; language?: string; quality: 'standard' | 'best' }>) => void) | null };
ctx.onmessage = async (e) => {
  const { id, audio, language, quality } = e.data;
  try {
    const key = quality;
    if (!loaded.has(key)) {
      // "standard" ships inside the app; "best" is fetched once from the model hub and then cached by the browser
      env.allowLocalModels = quality === 'standard'; env.localModelPath = '/models/'; env.allowRemoteModels = quality === 'best';
      const asr = await pipeline('automatic-speech-recognition', quality === 'standard' ? 'whisper-base' : 'Xenova/whisper-small', {
        dtype: 'q8', device: 'wasm', progress_callback: (p: { status: string; progress?: number }) => { if (p.status === 'progress') ctx.postMessage({ id, type: 'progress', value: (p.progress ?? 0) / 100, note: 'Loading speech model' }); },
      });
      loaded.set(key, asr as unknown as Asr);
    }
    const asr = loaded.get(key)!;
    ctx.postMessage({ id, type: 'progress', value: 0, note: 'Listening' });
    const opts: Record<string, unknown> = { chunk_length_s: 30, stride_length_s: 5, task: 'transcribe', return_timestamps: 'word' };
    if (language === '__en') opts.task = 'translate'; else if (language) opts.language = language;
    let out;
    try { out = await asr(audio, opts); } catch { opts.return_timestamps = true; out = await asr(audio, opts); }
    ctx.postMessage({ id, type: 'done', chunks: out.chunks ?? [], text: out.text });
  } catch (err) { ctx.postMessage({ id, type: 'error', message: (err as Error).message }); }
};
