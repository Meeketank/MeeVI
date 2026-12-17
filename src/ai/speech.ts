import type { Word } from './captions';
import { mono } from './analysis';
import type { Project } from '../model/types';
import type { MediaPool } from '../engine/media';
import { duration } from '../model/ops';
import { mixOffline, loadAudio } from '../engine/audio';

export const LANGUAGES: [string, string][] = [['', 'Detect automatically'], ['__en', 'Any language, translate to English'], ['english', 'English'], ['hindi', 'Hindi'], ['marathi', 'Marathi'], ['gujarati', 'Gujarati'], ['bengali', 'Bengali'], ['tamil', 'Tamil'], ['telugu', 'Telugu'], ['kannada', 'Kannada'], ['urdu', 'Urdu'], ['punjabi', 'Punjabi'], ['spanish', 'Spanish'], ['french', 'French'], ['german', 'German'], ['portuguese', 'Portuguese'], ['italian', 'Italian'], ['arabic', 'Arabic'], ['russian', 'Russian'], ['turkish', 'Turkish'], ['indonesian', 'Indonesian'], ['japanese', 'Japanese'], ['korean', 'Korean'], ['chinese', 'Chinese']];

let worker: Worker | null = null, nextId = 1;

/** Resample the whole project mix to 16 kHz mono for the speech model. */
export async function speechAudio(p: Project, pool: MediaPool): Promise<Float32Array> {
  await loadAudio(p, pool);
  const buf = await mixOffline(p, pool, duration(p), 16000);
  return mono(buf);
}

export function transcribe(audio: Float32Array, language: string, quality: 'standard' | 'best', onProgress: (v: number, note: string) => void): Promise<Word[]> {
  worker ??= new Worker(new URL('./whisper.worker.ts', import.meta.url), { type: 'module' });
  const id = nextId++, w = worker;
  return new Promise((res, rej) => {
    const on = (e: MessageEvent) => {
      if (e.data.id !== id) return;
      if (e.data.type === 'progress') onProgress(e.data.value, e.data.note);
      else { w.removeEventListener('message', on); if (e.data.type === 'error') rej(new Error(e.data.message)); else res(toWords(e.data.chunks)); }
    };
    w.addEventListener('message', on);
    w.postMessage({ id, audio, language: language || undefined, quality });
  });
}

export function toWords(chunks: { text: string; timestamp: [number, number | null] }[]): Word[] {
  const out: Word[] = [];
  for (const c of chunks) {
    const text = c.text.trim(); if (!text) continue;
    const s = c.timestamp[0], e = c.timestamp[1] ?? s + 0.5;
    const parts = text.split(/\s+/);
    if (parts.length === 1) out.push({ text, start: s, end: Math.max(e, s + 0.1) });
    else { const step = (e - s) / parts.length; parts.forEach((t, i) => out.push({ text: t, start: s + i * step, end: s + (i + 1) * step })); }
  }
  return out;
}
