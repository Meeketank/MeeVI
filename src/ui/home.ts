import { store } from '../state';
import { h, pickFiles } from './dom';
import { duration, newProject, setAspect } from '../model/ops';
import { deleteProject, importProjectFile, listProjects, openProject, saveProject } from '../storage';
import { prepareFrame, renderFrame } from '../engine/render';
import type { Project } from '../model/types';
import { SIZE_GROUPS } from '../model/sizes';
import { parseFilm, filmProject } from '../model/film';
import { THEMES } from '../model/themes';
import { MEE_APPS, THIS_APP } from '../apps';
import { accountButton } from './accountMenu';
import { themeButton } from './theme';
import { askSize } from './sizeDialog';

let root: HTMLElement | null = null;
export const homeOpen = () => !!root;
/** Removes the cover painted by index.html while the editor and start screen were loading. */
export const dropBoot = () => { const b = document.getElementById('boot'); if (b) { b.classList.add('gone'); setTimeout(() => b.remove(), 300); } };

const ago = (t: number) => {
  const s = (Date.now() - t) / 1000;
  if (s < 60) return 'just now'; if (s < 3600) return `${Math.floor(s / 60)} min ago`; if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  const d = Math.floor(s / 86400); return d === 1 ? 'yesterday' : d < 30 ? `${d} days ago` : new Date(t).toLocaleDateString();
};
const len = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Small picture of the current project, saved with it so the home screen can show it. */
async function snapshot(p: Project): Promise<string | undefined> {
  if (!p.clips.length) return undefined;
  try {
    const t = Math.min(duration(p) / 2, 1.5), k = 240 / Math.max(p.w, p.h), cv = new OffscreenCanvas(p.w, p.h);
    await prepareFrame(p, store.pool, t); renderFrame(cv.getContext('2d')!, p, store.pool, t);
    const out = new OffscreenCanvas(Math.round(p.w * k), Math.round(p.h * k)); out.getContext('2d')!.drawImage(cv, 0, 0, out.width, out.height);
    const blob = await out.convertToBlob({ type: 'image/jpeg', quality: 0.7 });
    return await new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.readAsDataURL(blob); });
  } catch { return undefined; }
}

async function themePreview(p: Project): Promise<string> {
  const t = Math.min(duration(p) / 2, 2), k = 260 / Math.max(p.w, p.h), cv = new OffscreenCanvas(p.w, p.h);
  renderFrame(cv.getContext('2d')!, p, store.pool, t);
  const out = new OffscreenCanvas(Math.round(p.w * k), Math.round(p.h * k)); out.getContext('2d')!.drawImage(cv, 0, 0, out.width, out.height);
  return URL.createObjectURL(await out.convertToBlob({ type: 'image/png' }));
}

function enterEditor() { root?.classList.add('leaving'); const r = root; root = null; setTimeout(() => r?.remove(), 260); }

export async function showHome(splash = false) {
  if (root) return;
  store.pause();
  const cur = store.project;
  if (cur.clips.length) { const thumb = await snapshot(cur); await saveProject({ ...cur, thumb: thumb ?? cur.thumb }).catch(() => undefined); }
  const list = (await listProjects().catch(() => [] as Project[])).filter((p) => p.clips.length);

  const startNew = (aspect: string | { w: number; h: number }, tab = 'media') => { store.pool.files.clear(); store.setProject(newProject('Untitled', aspect)); store.tab = tab; store.emit(); enterEditor(); };
  const fromVideos = async () => {
    const files = await pickFiles('video/*,image/*,audio/*'); if (!files.length) return;
    store.pool.files.clear(); store.setProject(newProject('Untitled', '9:16')); enterEditor();
    await store.importFiles(files);
    const m = store.project.media.find((q) => q.w && q.h); if (m) store.commit(setAspect(store.project, m.w >= m.h * 1.2 ? '16:9' : m.h >= m.w * 1.2 ? '9:16' : '1:1'));
  };
  const open = async (p: Project) => { const miss = await openProject(p); enterEditor(); if (miss.length) store.say(`Some files are missing: ${miss.join(', ')}`); };
  const openFilm = async () => { const [f] = await pickFiles('.json,.meeforms-film.json', false); if (!f) return; try { store.pool.files.clear(); store.setProject(filmProject(parseFilm(await f.text()))); enterEditor(); } catch (e) { store.say((e as Error).message); } };
  const openFile = async () => { const [f] = await pickFiles('.meecut,.meevi,.meeve', false); if (!f) return; try { await open(await importProjectFile(f)); } catch (e) { store.say((e as Error).message); } };

  const dims = (w: number, hh: number) => { const big = Math.max(w, hh), k = 40 / big; return h('i', { style: { width: `${Math.max(8, w * k)}px`, height: `${Math.max(8, hh * k)}px` } }); };
  const sizeTile = (pr: { id: string; label: string; note: string; w: number; h: number }) => h('button', { class: 'size', title: `${pr.w} x ${pr.h} px`, onclick: () => startNew({ w: pr.w, h: pr.h }) }, h('div', { class: 'sz-box' }, dims(pr.w, pr.h)), h('b', {}, pr.label), h('small', {}, `${pr.note ? `${pr.note}  ·  ` : ''}${pr.w} x ${pr.h}`));
  const custom = h('button', { class: 'size custom', onclick: async () => { const r = await askSize(); if (r) startNew(r); } }, h('div', { class: 'sz-box' }, h('span', {}, '+')), h('b', {}, 'Custom size'), h('small', {}, 'px, cm, mm or inches'));
  const sizes = h('div', {}, ...SIZE_GROUPS.map((g, i) => h('div', { class: 'size-group' }, h('h4', {}, g.name), h('div', { class: 'size-grid' }, ...g.items.map(sizeTile), i === 0 ? custom : null))));

  const themeTile = (t: typeof THEMES[number]) => {
    const img = h('img', { alt: '' }) as HTMLImageElement, box = h('div', { class: 'theme-prev', style: { aspectRatio: `${t.w} / ${t.h}` } }, img);
    previews.push(async () => { img.src = await themePreview(t.build()); });
    return h('button', { class: 'theme', onclick: () => { store.pool.files.clear(); store.setProject(t.build()); store.tab = 'media'; store.seek(Math.min(1.5, duration(store.project) / 2)); store.emit(); enterEditor(); } }, h('div', { class: 'theme-frame' }, box), h('b', {}, t.name), h('small', {}, t.note));
  };
  const previews: (() => Promise<void>)[] = [];
  const blank = h('button', { class: 'theme blank', onclick: () => startNew('9:16') }, h('div', { class: 'theme-frame' }, h('div', { class: 'theme-prev blank-prev' }, h('span', {}, '+'))), h('b', {}, 'Blank'), h('small', {}, 'Start from scratch'));
  const themes = h('div', { class: 'theme-grid' }, blank, ...THEMES.map(themeTile));

  const quick = ([['templates', 'Templates', 'Titles, slideshows, countdowns'], ['ai', 'Auto captions', 'Speech to text on your device'], ['audio', '8D and 16D audio', 'Convert any sound file'], ['audio', 'Record', 'Voice-over, camera, screen']] as const).map(([tab, t, d]) =>
    h('button', { class: 'quick', onclick: () => startNew('9:16', tab) }, h('b', {}, t), h('small', {}, d)));

  const card = (p: Project) => {
    const media = h('div', { class: 'thumb' }, p.thumb ? h('img', { src: p.thumb, alt: '' }) : h('span', {}, '▶'));
    const del = h('button', { class: 'btn small danger', onclick: async (e: Event) => { e.stopPropagation(); const b = e.currentTarget as HTMLButtonElement; if (b.dataset.sure) { await deleteProject(p.id); b.closest('.recent')?.remove(); if (!root?.querySelector('.recent')) root?.querySelector('.recents')?.remove(); } else { b.dataset.sure = '1'; b.textContent = 'Sure?'; setTimeout(() => { b.textContent = 'Delete'; delete b.dataset.sure; }, 2500); } } }, 'Delete');
    return h('div', { class: 'recent', onclick: () => open(p) }, media, h('div', { class: 'info' }, h('b', {}, p.name), h('small', {}, `${len(duration(p))}  ·  ${p.clips.length} ${p.clips.length === 1 ? "clip" : "clips"}  ·  ${ago(p.updated)}`)), del);
  };

  const hero = h('div', { class: 'hero' },
    h('img', { class: 'big-logo', src: '/icon.svg', alt: '', width: 84, height: 84 }), h('h1', {}, 'MeeCut'), h('p', { class: 'tag' }, 'Free video editor and reels maker. No watermark, no sign-in needed, everything stays on your device.'),
    h('div', { class: 'cta' }, h('button', { class: 'btn primary xl', onclick: () => startNew('9:16') }, '＋ New project'), h('button', { class: 'btn xl', onclick: fromVideos }, 'Start with my videos'),
      list[0] ? h('button', { class: 'btn xl', onclick: () => open(list[0]) }, `Continue: ${list[0].name}`) : null));


  const footer = h('footer', { class: 'mee-foot', 'aria-label': 'Site' },
    h('div', { class: 'mf-top' },
      h('div', { class: 'mf-brand' }, h('img', { src: '/icon.svg', alt: '', width: 22, height: 22 }), 'MeeCut', h('p', {}, 'Free video editor and reels maker. Everything runs on your device. Developed by ', h('a', { href: 'https://linkedin.com/in/meeketank', target: '_blank', rel: 'noopener' }, 'Meeket Tank'), '.')),
      h('nav', { class: 'mf-apps', 'aria-label': 'MeeBuilds Applications' }, h('h4', {}, 'MeeBuilds Applications'),
        ...MEE_APPS.map((a) => a.id === THIS_APP
          ? h('span', { class: 'mf-app here', title: 'You are here' }, h('b', {}, a.name), h('small', {}, 'You are here'))
          : h('a', { class: `mf-app ${a.live ? '' : 'soon'}`, href: a.url, target: '_blank', rel: 'noopener', title: a.live ? a.blurb : `${a.blurb}. Not published yet.` }, h('b', {}, a.name, a.live ? ' ↗' : ''), h('small', {}, a.live ? a.blurb : 'Coming soon'))))),
    h('p', { class: 'mf-copy' }, `© ${new Date().getFullYear()} Meeket Tank · MeeBuilds Applications · `, h('a', { href: '/privacy' }, 'Privacy'), ' · ', h('a', { href: '/terms' }, 'Terms'), ' · ', h('a', { href: '/about' }, 'About')));

  root = h('div', { class: `home ${splash ? 'splash' : ''}` }, h('div', { class: 'home-acct' }, themeButton(), accountButton()), h('div', { class: 'blob a' }), h('div', { class: 'blob b' }), h('div', { class: 'blob c' }),
    h('div', { class: 'home-in' }, hero,
      h('section', {}, h('h3', {}, 'Start with a tool'), h('div', { class: 'quick-grid' }, ...quick)),
      h('section', {}, h('h3', {}, 'Start from a theme'), themes),
      h('section', {}, h('h3', {}, 'Choose a canvas size'), sizes),
      list.length ? h('section', { class: 'recents' }, h('h3', {}, 'Your past edits'), h('div', { class: 'recent-grid' }, ...list.map(card))) : h('section', {}, h('h3', {}, 'Your past edits'), h('p', { class: 'hint' }, 'Nothing yet. Edits save in this browser automatically, so they show up here next time.')),
      h('section', { class: 'row-links' }, h('button', { class: 'btn', onclick: openFile }, 'Open a .meecut project file'), h('button', { class: 'btn', onclick: openFilm }, 'Make a film from MeeForms results'),
        cur.clips.length ? h('button', { class: 'btn primary', onclick: enterEditor }, 'Back to editing') : null),
      footer),
    h('div', { class: 'splash-logo' }, h('img', { src: '/icon.svg', alt: '', width: 96, height: 96 })));
  document.body.append(root); dropBoot(); previews.forEach((f) => void f());
  if (splash) setTimeout(() => root?.classList.remove('splash'), 900);
  addEventListener('keydown', function esc(e) { if (!root) removeEventListener('keydown', esc); else if (e.key === 'Escape' && cur.clips.length) enterEditor(); });
}
