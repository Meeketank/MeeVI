/** Camera-shake estimation (stabilisation) and template tracking, on small greyscale frames. All local, no model. */
export interface Gray { w: number; h: number; d: Uint8Array }

export function toGray(img: ImageData): Gray {
  const d = new Uint8Array(img.width * img.height);
  for (let i = 0, j = 0; i < d.length; i++, j += 4) d[i] = (img.data[j] * 77 + img.data[j + 1] * 150 + img.data[j + 2] * 29) >> 8;
  return { w: img.width, h: img.height, d };
}

/** Sum of absolute differences of the block of `a` at (ax,ay) against the block of `b` at (bx,by). */
function sad(a: Gray, ax: number, ay: number, b: Gray, bx: number, by: number, bw: number, bh: number, best: number): number {
  let s = 0;
  for (let y = 0; y < bh; y++) {
    const ia = (ay + y) * a.w + ax, ib = (by + y) * b.w + bx;
    for (let x = 0; x < bw; x++) s += Math.abs(a.d[ia + x] - b.d[ib + x]);
    if (s >= best) return s;
  }
  return s;
}

/** How far the picture moved from `prev` to `cur`, in pixels of the small frame (whole-frame shift). */
export function globalMotion(prev: Gray, cur: Gray, range = 8): { dx: number; dy: number } {
  const m = range + 1, bw = prev.w - 2 * m, bh = prev.h - 2 * m; if (bw < 8 || bh < 8) return { dx: 0, dy: 0 };
  let best = Infinity, bx = 0, by = 0;
  for (let dy = -range; dy <= range; dy++) for (let dx = -range; dx <= range; dx++) {
    const s = sad(prev, m, m, cur, m + dx, m + dy, bw, bh, best) + (Math.abs(dx) + Math.abs(dy)) * 0.5; // slight pull toward no motion
    if (s < best) { best = s; bx = dx; by = dy; }
  }
  return { dx: bx, dy: by };
}

/** Where the patch of `from` at (x,y,size) moved to in `to`, searching within `range` pixels. */
export function matchPatch(from: Gray, x: number, y: number, size: number, to: Gray, range = 10): { x: number; y: number } {
  const x0 = Math.round(x - size / 2), y0 = Math.round(y - size / 2); let best = Infinity, bx = x0, by = y0;
  for (let dy = -range; dy <= range; dy++) for (let dx = -range; dx <= range; dx++) {
    const nx = x0 + dx, ny = y0 + dy; if (nx < 0 || ny < 0 || nx + size > to.w || ny + size > to.h || x0 < 0 || y0 < 0 || x0 + size > from.w || y0 + size > from.h) continue;
    const s = sad(from, x0, y0, to, nx, ny, size, size, best); if (s < best) { best = s; bx = nx; by = ny; }
  }
  return { x: bx + size / 2, y: by + size / 2 };
}

/** Corrections that cancel shake: raw cumulative path minus its moving average. Values in frame fractions after dividing by size. */
export function smoothPath(steps: { dx: number; dy: number }[], win: number): { dx: number[]; dy: number[] } {
  const px: number[] = [], py: number[] = []; let ax = 0, ay = 0;
  for (const s of steps) { ax += s.dx; ay += s.dy; px.push(ax); py.push(ay); }
  const out = { dx: [] as number[], dy: [] as number[] };
  for (let i = 0; i < px.length; i++) {
    let sx = 0, sy = 0, n = 0;
    for (let k = Math.max(0, i - win); k <= Math.min(px.length - 1, i + win); k++) { sx += px[k]; sy += py[k]; n++; }
    out.dx.push(sx / n - px[i]); out.dy.push(sy / n - py[i]);
  }
  return out;
}

/** Read greyscale frames of a video at `fps` from t0 to t1 at width w. */
export async function readFrames(url: string, t0: number, t1: number, fps: number, w = 96, onProgress?: (p: number) => void, signal?: AbortSignal): Promise<Gray[]> {
  const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
  await new Promise<void>((res, rej) => { v.onloadedmetadata = () => res(); v.onerror = () => rej(new Error('Cannot read this video.')); });
  const h = Math.max(8, Math.round((w * v.videoHeight) / v.videoWidth)), cv = new OffscreenCanvas(w, h), g = cv.getContext('2d', { willReadFrequently: true })!, out: Gray[] = [], n = Math.max(2, Math.floor((t1 - t0) * fps));
  for (let i = 0; i < n; i++) {
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    const t = Math.min(v.duration - 0.01, t0 + i / fps);
    await new Promise<void>((res) => { const done = () => { v.removeEventListener('seeked', done); res(); }; v.addEventListener('seeked', done); v.currentTime = t; setTimeout(done, 1500); });
    g.drawImage(v, 0, 0, w, h); out.push(toGray(g.getImageData(0, 0, w, h)));
    if (i % 3 === 0) { onProgress?.(i / n); await new Promise((r) => setTimeout(r, 0)); }
  }
  v.removeAttribute('src'); v.load(); return out;
}
