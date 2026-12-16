/** Minimal GIF89a writer: fixed 6x7x6 colour cube palette, LZW, looping. */
export function paletteIndex(r: number, g: number, b: number): number {
  return Math.round((r / 255) * 5) * 42 + Math.round((g / 255) * 6) * 6 + Math.round((b / 255) * 5);
}
function lzw(idx: Uint8Array, minCode = 8): number[] {
  const out: number[] = []; let cur = 0, bits = 0;
  const emit = (code: number, size: number) => { cur |= code << bits; bits += size; while (bits >= 8) { out.push(cur & 255); cur >>= 8; bits -= 8; } };
  const clear = 1 << minCode, eoi = clear + 1;
  let size = minCode + 1, next = eoi + 1, dict = new Map<number, number>();
  emit(clear, size);
  let prefix = idx[0];
  for (let i = 1; i < idx.length; i++) {
    const k = idx[i], key = prefix * 256 + k, hit = dict.get(key);
    if (hit !== undefined) { prefix = hit; continue; }
    emit(prefix, size);
    if (next < 4096) { dict.set(key, next++); if (next > (1 << size) && size < 12) size++; }
    else { emit(clear, size); dict = new Map(); size = minCode + 1; next = eoi + 1; }
    prefix = k;
  }
  emit(prefix, size); emit(eoi, size); if (bits) out.push(cur & 255);
  return out;
}
export class GifWriter {
  private b: number[] = [];
  constructor(private w: number, private h: number) {
    const u16 = (n: number) => [n & 255, n >> 8];
    this.b.push(...[71, 73, 70, 56, 57, 97], ...u16(w), ...u16(h), 0xf7, 0, 0);
    for (let r = 0; r < 6; r++) for (let g = 0; g < 7; g++) for (let bl = 0; bl < 6; bl++) this.b.push(Math.round((r * 255) / 5), Math.round((g * 255) / 6), Math.round((bl * 255) / 5));
    for (let i = 252; i < 256; i++) this.b.push(0, 0, 0);
    this.b.push(0x21, 0xff, 11, ...[..."NETSCAPE2.0"].map((c) => c.charCodeAt(0)), 3, 1, 0, 0, 0);
  }
  addFrame(rgba: Uint8ClampedArray, delayCs: number) {
    const idx = new Uint8Array(this.w * this.h);
    for (let i = 0, j = 0; i < idx.length; i++, j += 4) idx[i] = paletteIndex(rgba[j], rgba[j + 1], rgba[j + 2]);
    const u16 = (n: number) => [n & 255, n >> 8];
    this.b.push(0x21, 0xf9, 4, 0, ...u16(delayCs), 0, 0, 0x2c, 0, 0, 0, 0, ...u16(this.w), ...u16(this.h), 0, 8);
    const data = lzw(idx);
    for (let i = 0; i < data.length; i += 255) { const n = Math.min(255, data.length - i); this.b.push(n); for (let k = 0; k < n; k++) this.b.push(data[i + k]); }
    this.b.push(0);
  }
  finish(): Blob { this.b.push(0x3b); return new Blob([new Uint8Array(this.b)], { type: 'image/gif' }); }
}
