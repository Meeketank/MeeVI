import type { Clip } from '../model/types';
import type { MediaPool } from '../engine/media';

type Seg = { segment: (s: unknown) => { confidenceMasks?: { getAsFloat32Array(): Float32Array; width: number; height: number; close(): void }[]; close(): void } };
let seg: Promise<Seg> | null = null;

async function load(): Promise<Seg> {
  const { FilesetResolver, ImageSegmenter } = await import('@mediapipe/tasks-vision');
  const files = await FilesetResolver.forVisionTasks('/vendor/mediapipe');
  const make = (delegate: 'GPU' | 'CPU') => ImageSegmenter.createFromOptions(files, { baseOptions: { modelAssetPath: '/models/selfie_segmenter.tflite', delegate }, runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false });
  try { return (await make('GPU')) as unknown as Seg; } catch { return (await make('CPU')) as unknown as Seg; }
}

/** Soft alpha mask of the person in `src` (white where the person is). */
export async function personMask(src: CanvasImageSource): Promise<OffscreenCanvas> {
  const s = await (seg ??= load());
  const r = s.segment(src as unknown);
  const m = r.confidenceMasks![0], f = m.getAsFloat32Array(), w = m.width, h = m.height;
  const img = new ImageData(w, h);
  for (let i = 0; i < f.length; i++) { const v = Math.min(1, Math.max(0, (f[i] - 0.35) / 0.3)); const a = v * v * (3 - 2 * v); img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = 255; img.data[i * 4 + 3] = Math.round(a * 255); }
  const c = new OffscreenCanvas(w, h); c.getContext('2d')!.putImageData(img, 0, 0);
  m.close(); r.close();
  return c;
}

const pending = new Set<string>(), maskedAt = new Map<string, number>();

/** Refresh the cutout mask of a clip for its current source frame. */
export async function ensureMask(pool: MediaPool, c: Clip, src: CanvasImageSource, stamp: number) {
  if (maskedAt.get(c.id) === stamp || pending.has(c.id)) return;
  pending.add(c.id);
  try { pool.masks.set(c.id, await personMask(src)); maskedAt.set(c.id, stamp); } catch { /* model unavailable: clip shows unmasked */ pool.masks.set(c.id, new OffscreenCanvas(1, 1)); } finally { pending.delete(c.id); }
}
export const maskPending = (id: string) => pending.has(id);
