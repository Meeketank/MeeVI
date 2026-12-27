import { describe, expect, it } from 'vitest';
import { importProjectFile } from './storage';

const file = (head: unknown, rawLen?: number) => {
  const h = new TextEncoder().encode(JSON.stringify(head)); const len = new Uint8Array(4);
  new DataView(len.buffer).setUint32(0, rawLen ?? h.length); return new Blob([len, h]);
};
describe('importProjectFile rejects hostile files', () => {
  it('huge header length', async () => { await expect(importProjectFile(file({}, 0xffffffff))).rejects.toThrow(/not a MeeCut/); });
  it('tiny file', async () => { await expect(importProjectFile(new Blob([new Uint8Array(2)]))).rejects.toThrow(/not a MeeCut/); });
  it('wrong magic', async () => { await expect(importProjectFile(file({ magic: 'X', project: { media: [] }, sizes: {} }))).rejects.toThrow(/not a MeeCut/); });
  it('size past end of file', async () => { await expect(importProjectFile(file({ magic: 'MEECUT1', project: { media: [{ id: 'a' }] }, sizes: { a: 1e9 }, types: {} }))).rejects.toThrow(/damaged/); });
});
