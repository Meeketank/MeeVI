import { env } from '@huggingface/transformers';
import { KokoroTTS } from 'kokoro-js';

env.backends.onnx.wasm!.wasmPaths = '/vendor/ort/';
let tts: KokoroTTS | null = null;
const ctx = self as unknown as { postMessage(m: unknown): void; onmessage: ((e: MessageEvent<{ id: number; text: string; voice: string }>) => void) | null };
ctx.onmessage = async (e) => {
  const { id, text, voice } = e.data;
  try {
    tts ??= await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'wasm', progress_callback: (p: { status: string; progress?: number }) => { if (p.status === 'progress') ctx.postMessage({ id, type: 'progress', value: (p.progress ?? 0) / 100 }); } });
    const out = await tts.generate(text, { voice: voice as never });
    ctx.postMessage({ id, type: 'done', audio: out.audio, rate: out.sampling_rate });
  } catch (err) { ctx.postMessage({ id, type: 'error', message: (err as Error).message }); }
};
