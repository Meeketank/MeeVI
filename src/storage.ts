import { store } from './state';
import type { Project } from './model/types';

const DB = 'meeve', V = 1;
function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, V);
    r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('projects', { keyPath: 'id' }); d.createObjectStore('media'); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
const wrap = <T>(r: IDBRequest<T>) => new Promise<T>((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

export async function saveProject(p: Project) { const d = await open(); await wrap(d.transaction('projects', 'readwrite').objectStore('projects').put(p)); }
export async function listProjects(): Promise<Project[]> {
  const d = await open(); const all = await wrap(d.transaction('projects').objectStore('projects').getAll() as IDBRequest<Project[]>);
  return all.filter((p) => !p.id.startsWith(VER)).sort((a, b) => b.updated - a.updated);
}

// Version history: older copies live in the same store under ids "v:<project>:<time>" (no database upgrade needed), newest 10 kept, one per 3 minutes.
const VER = 'v:', KEEP = 10, EVERY = 3 * 60_000;
export async function listVersions(pid: string): Promise<Project[]> {
  const d = await open(); const all = await wrap(d.transaction('projects').objectStore('projects').getAll() as IDBRequest<Project[]>);
  return all.filter((p) => p.id.startsWith(`${VER}${pid}:`)).sort((a, b) => b.updated - a.updated);
}
async function snapshotVersion(p: Project) {
  const old = await listVersions(p.id);
  if (!p.clips.length || (old[0] && Date.now() - old[0].updated < EVERY)) return;
  await saveProject({ ...p, id: `${VER}${p.id}:${Date.now()}`, updated: Date.now(), thumb: undefined });
  for (const v of old.slice(KEEP - 1)) await deleteProject(v.id);
}
/** Open an older copy as the current project (the media is shared, so nothing is copied). */
export const asVersion = (v: Project, pid: string): Project => ({ ...v, id: pid, updated: Date.now() });
export async function deleteProject(id: string) { const d = await open(); await wrap(d.transaction('projects', 'readwrite').objectStore('projects').delete(id)); if (!id.startsWith('v:')) for (const v of await listVersions(id)) await deleteProject(v.id); }
async function putMedia(id: string, blob: Blob) { const d = await open(); await wrap(d.transaction('media', 'readwrite').objectStore('media').put(blob, id)); }
async function getMedia(id: string) { const d = await open(); return wrap(d.transaction('media').objectStore('media').get(id) as IDBRequest<Blob | undefined>); }

/** Load a project's media into the pool, reporting any file that has gone missing. */
export async function openProject(p: Project): Promise<string[]> {
  store.pool.files.clear();
  const missing: string[] = [];
  for (const m of p.media) {
    const b = await getMedia(m.id);
    if (!b) { missing.push(m.name); continue; }
    try { await store.pool.add(b, m.name, m.id); } catch { missing.push(m.name); }
  }
  store.setProject(p);
  return missing;
}

let timer: ReturnType<typeof setTimeout> | undefined;
export function startAutosave(onSaved: () => void) {
  store.dirty = () => { clearTimeout(timer); timer = setTimeout(async () => { try { await saveProject(store.project); await snapshotVersion(store.project).catch(() => undefined); onSaved(); } catch { /* storage full: keep editing */ } }, 800); };
  store.persistMedia = (id) => { const f = store.pool.files.get(id); if (f) putMedia(id, f.blob).catch(() => store.say('Not enough browser storage to keep this file for next time.')); };
}

/** .meecut file: 4-byte header length, JSON header, then raw media blobs. */
export async function exportProjectFile(p: Project): Promise<Blob> {
  const parts: Blob[] = [], sizes: Record<string, number> = {};
  for (const m of p.media) { const f = store.pool.files.get(m.id); if (f) { parts.push(f.blob); sizes[m.id] = f.blob.size; } }
  const head = new TextEncoder().encode(JSON.stringify({ magic: 'MEECUT1', project: p, sizes, types: Object.fromEntries(p.media.map((m) => [m.id, store.pool.files.get(m.id)?.blob.type ?? ''])) }));
  const len = new Uint8Array(4); new DataView(len.buffer).setUint32(0, head.length);
  return new Blob([len, head, ...parts], { type: 'application/x-meecut' });
}
export async function importProjectFile(file: Blob): Promise<Project> {
  const buf = await file.arrayBuffer();
  if (buf.byteLength < 4) throw new Error('This is not a MeeCut project file.');
  const n = new DataView(buf).getUint32(0);
  if (n > buf.byteLength - 4 || n > 64 * 1024 * 1024) throw new Error('This is not a MeeCut project file.'); // untrusted header length
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) as { magic: string; project: Project; sizes: Record<string, number>; types: Record<string, string> };
  if (!head || !['MEECUT1', 'MEEVE1'].includes(head.magic) || !Array.isArray(head.project?.media) || typeof head.sizes !== 'object') throw new Error('This is not a MeeCut project file.');
  let off = 4 + n;
  for (const m of head.project.media) {
    const size = head.sizes[m.id]; if (size === undefined) continue;
    if (!Number.isSafeInteger(size) || size < 0 || off + size > buf.byteLength) throw new Error('This project file is damaged.');
    await putMedia(m.id, new Blob([buf.slice(off, off + size)], { type: head.types[m.id] })); off += size;
  }
  const p = { ...head.project, id: `p_${Date.now().toString(36)}`, updated: Date.now() };
  await saveProject(p);
  return p;
}
