import { store } from '../state';
import { theme, themeButton } from './theme';
import { accountButton } from './accountMenu';
import { h, download, pickFiles } from './dom';
import { icon } from './icons';
import { buildTimeline } from './timeline';
import { buildPreview } from './preview';
import { buildInspector } from './inspector';
import { baseTabs, type Tab } from './panels';
import { extraTabs } from './tabs';
import { openExport } from './exportDialog';
import { openTeleprompter } from './teleprompter';
import { kitFromHash } from '../model/kit';
import { kitProject } from '../model/kitProject';
import { ASPECTS, deleteClip, deleteClips, newProject, setAspect, splitClip, duplicateClip, pasteClip, setSize } from '../model/ops';
import { askSize } from './sizeDialog';
import { showHome, dropBoot } from './home';
import { installContextMenu } from './ctxmenu';
import { exportProjectFile, importProjectFile, listProjects, listVersions, asVersion, openProject, startAutosave, deleteProject } from '../storage';

export function mountApp(root: HTMLElement) {
  const tabs: Tab[] = [...baseTabs, ...extraTabs];
  let saved = '';
  const status = h('span', { class: 'saved' });
  startAutosave(() => { saved = `Saved ${new Date().toLocaleTimeString()}`; status.textContent = saved; });

  const name = h('input', { class: 'pname', value: store.project.name, onchange: (e: Event) => store.commit({ ...store.project, name: (e.target as HTMLInputElement).value || 'Untitled' }) });
  const aspect = h('select', { class: 'aspect', title: 'Canvas size', onchange: async (e: Event) => {
    const sel = e.target as HTMLSelectElement;
    if (sel.value === '__custom') { const r = await askSize({ w: store.project.w, h: store.project.h }); if (r) store.commit(setSize(store.project, r.w, r.h)); lastSize = ''; syncAspect(); return; }
    store.commit(setAspect(store.project, sel.value)); } });
  let lastSize = '';
  const syncAspect = () => {
    const p = store.project; if (lastSize === `${p.w}x${p.h}`) return; lastSize = `${p.w}x${p.h}`;
    const hit = Object.entries(ASPECTS).find(([, v]) => v.w === p.w && v.h === p.h)?.[0];
    aspect.replaceChildren(...Object.entries(ASPECTS).map(([k, v]) => h('option', { value: k }, v.label)), ...(hit ? [] : [h('option', { value: '__current' }, `Custom ${p.w} x ${p.h}`)]), h('option', { value: '__custom' }, 'Custom size...'));
    aspect.value = hit ?? '__current';
  };
  const undo = h('button', { class: 'tbtn', title: 'Undo (Ctrl+Z)', onclick: () => store.undo() }, icon('undo', 18));
  const redo = h('button', { class: 'tbtn', title: 'Redo (Ctrl+Shift+Z)', onclick: () => store.redo() }, icon('redo', 18));
  const themeBtn = themeButton(); // Midnight is picked in the account menu
  theme.apply();

  const projects = async () => {
    const list = await listProjects();
    const modal = h('div', { class: 'modal', onclick: (e: Event) => { if (e.target === modal) modal.remove(); } }, h('div', { class: 'dialog' }, h('h2', {}, 'Projects'),
      h('div', { class: 'row2' },
        h('button', { class: 'btn primary', onclick: () => { store.setProject(newProject('Untitled', { w: store.project.w, h: store.project.h })); store.pool.files.clear(); modal.remove(); } }, 'New project'),
        h('button', { class: 'btn', onclick: async () => { const [f] = await pickFiles('.meecut,.meevi,.meeve'); if (!f) return; try { const p = await importProjectFile(f); await openProject(p); modal.remove(); } catch (e) { store.say((e as Error).message); } } }, 'Open .meecut file'),
        h('button', { class: 'btn', onclick: async () => download(await exportProjectFile(store.project), `${store.project.name}.meecut`) }, 'Save project file')),
      h('p', { class: 'hint' }, 'Drafts save to this browser automatically. The project file includes your media so you can open it on another device.'),
      ...(list.length ? list.map((p) => h('div', { class: 'proj' }, h('b', {}, p.name), h('small', {}, `${p.media.length} files, ${new Date(p.updated).toLocaleString()}`),
        h('button', { class: 'btn small', onclick: async () => { const miss = await openProject(p); modal.remove(); if (miss.length) store.say(`Missing files: ${miss.join(', ')}`); } }, 'Open'),
        h('button', { class: 'btn small danger', onclick: async (e: Event) => { await deleteProject(p.id); (e.target as HTMLElement).closest('.proj')?.remove(); } }, 'Delete'))) : [h('p', { class: 'hint' }, 'No saved drafts yet.')]),
      h('button', { class: 'btn', onclick: async () => {
        const vs = await listVersions(store.project.id);
        if (!vs.length) { store.say('No earlier versions yet. A copy is kept every few minutes while you edit.'); return; }
        const m2 = h('div', { class: 'modal', onclick: (e: Event) => { if (e.target === m2) m2.remove(); } }, h('div', { class: 'dialog' }, h('h2', {}, 'Earlier versions'),
          h('p', { class: 'hint' }, 'Restoring replaces what is on screen. Undo brings it back.'),
          ...vs.map((v) => h('div', { class: 'proj' }, h('b', {}, new Date(v.updated).toLocaleString()), h('small', {}, `${v.clips.length} clips`), h('button', { class: 'btn small', onclick: () => { store.commit(asVersion(v, store.project.id)); m2.remove(); modal.remove(); } }, 'Restore'))),
          h('button', { class: 'btn', onclick: () => m2.remove() }, 'Close')));
        document.body.append(m2);
      } }, 'Earlier versions of this project'),
      h('button', { class: 'btn', onclick: () => modal.remove() }, 'Close')));
    document.body.append(modal);
  };

  const shortcuts = () => {
    const rows: [string, string][] = [['Space', 'Play or pause'], ['S', 'Split selected clip at playhead'], ['Delete', 'Delete clip (Shift: ripple delete)'], ['Ctrl+D', 'Duplicate clip'], ['Ctrl+Z / Ctrl+Shift+Z', 'Undo and redo'], ['Left, Right', 'Step one frame (Shift: one second)'], ['Home', 'Go to start'], ['M', 'Add a marker'], ['+ and -', 'Zoom the timeline'], ['Ctrl+wheel', 'Zoom the timeline'], ['Drag on preview', 'Move the selected clip'], ['Corner handle', 'Resize the selected clip']];
    const m = h('div', { class: 'modal', onclick: (e: Event) => { if (e.target === m) m.remove(); } }, h('div', { class: 'dialog' }, h('h2', {}, 'Keyboard shortcuts'), h('div', { class: 'keys' }, ...rows.flatMap(([k, d]) => [h('kbd', {}, k), h('span', {}, d)])), h('button', { class: 'btn', onclick: () => m.remove() }, 'Close')));
    document.body.append(m);
  };
  const top = h('header', { class: 'top' }, h('button', { class: 'logo', title: 'Home', onclick: () => showHome() }, h('img', { src: '/icon.svg', alt: '', width: 30, height: 30 }), 'MeeCut'), name, aspect, undo, redo, status,
    h('span', { class: 'sp' }), h('button', { class: 'btn', title: 'Scrolling script with camera recording', onclick: openTeleprompter }, 'Teleprompter'), h('button', { class: 'tbtn', title: 'Keyboard shortcuts', onclick: shortcuts }, '?'), themeBtn, h('button', { class: 'btn', onclick: projects }, 'Projects'), h('button', { class: 'btn primary', onclick: openExport }, 'Export'), accountButton());

  const tabBar = h('nav', { class: 'tabs' }), panel = h('div', { class: 'left' });
  const drawTabs = () => {
    tabBar.replaceChildren(...tabs.map((t) => h('button', { class: `tab ${store.tab === t.id ? 'on' : ''}`, onclick: () => { store.tab = t.id; drawLeft(); drawTabs(); } }, h('i', { class: `ic c-${t.id}` }, icon(t.id, 20)), h('span', {}, t.label))));
  };
  const built = new Map<string, HTMLElement>();
  const drawLeft = () => { const t = tabs.find((x) => x.id === store.tab) ?? tabs[0]; let el = built.get(t.id); if (!el) { el = t.build(); built.set(t.id, el); } panel.replaceChildren(el); };

  const toast = h('div', { class: 'toast' });
  const main = h('div', { class: 'main' }, h('aside', { class: 'side' }, tabBar, panel), buildPreview(), h('aside', { class: 'insp' }, buildInspector()));
  // phone layout: a bottom bar of tools. Tapping a tool opens it as a sheet; the pencil opens the selected clip's settings.
  const closeSheets = () => document.body.classList.remove('sheet', 'insp-open');
  const mnav = h('nav', { class: 'mnav', 'aria-label': 'Tools' });
  const drawMnav = () => {
    const open = document.body.classList.contains('sheet'), editing = document.body.classList.contains('insp-open');
    mnav.replaceChildren(
      h('button', { class: `mn edit ${editing ? 'on' : ''} ${store.clip ? 'has' : ''}`, onclick: () => { const on = !document.body.classList.contains('insp-open'); closeSheets(); if (on) document.body.classList.add('insp-open'); drawMnav(); } }, h('i', {}, icon('edit', 20)), h('span', {}, 'Edit')),
      ...tabs.map((t) => h('button', { class: `mn ${open && store.tab === t.id ? 'on' : ''}`, onclick: () => { const same = document.body.classList.contains('sheet') && store.tab === t.id; closeSheets(); if (!same) { store.tab = t.id; drawLeft(); drawTabs(); document.body.classList.add('sheet'); } drawMnav(); } }, h('i', {}, icon(t.id, 20)), h('span', {}, t.label))));
  };
  const mob = h('div', { class: 'sheet-scrim', onclick: () => { closeSheets(); drawMnav(); } });
  root.append(top, main, buildTimeline(), mnav, mob, toast);
  drawTabs(); drawLeft(); drawMnav();
  let hadClip = false;
  store.subscribe(() => { syncAspect(); if (!!store.clip !== hadClip) { hadClip = !!store.clip; drawMnav(); } undo.toggleAttribute('disabled', !store.hist.canUndo); redo.toggleAttribute('disabled', !store.hist.canRedo); toast.textContent = store.toast; toast.classList.toggle('show', !!store.toast); name.value = store.project.name; });
  store.emit(); store.draw();

  installContextMenu();
  // drop files anywhere
  addEventListener('dragover', (e) => e.preventDefault());
  addEventListener('drop', (e) => { e.preventDefault(); if (e.dataTransfer?.files.length) store.importFiles(e.dataTransfer.files); });

  addEventListener('keydown', (e) => {
    const tag = (e.target as HTMLElement).tagName; if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const mod = e.ctrlKey || e.metaKey, p = store.project, c = store.clip;
    if (e.code === 'Space') { e.preventDefault(); store.toggle(); }
    else if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? store.redo() : store.undo(); }
    else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); store.redo(); }
    else if (e.key === 's' && !mod && c) store.commit(splitClip(p, c.id, store.playhead));
    else if ((e.key === 'Delete' || e.key === 'Backspace') && c) { e.preventDefault(); const l = [...new Set([c.id, ...store.multi])]; store.multi.clear(); store.commit(l.length > 1 ? deleteClips(p, l) : deleteClip(p, c.id, e.shiftKey)); }
    else if (mod && e.key.toLowerCase() === 'c' && c) { store.clipboard = c; store.say('Copied.'); }
    else if (mod && e.key.toLowerCase() === 'x' && c) { store.clipboard = c; store.commit(deleteClip(p, c.id)); }
    else if (mod && e.key.toLowerCase() === 'v' && store.clipboard) { e.preventDefault(); const r = pasteClip(p, store.clipboard, store.playhead); store.commit(r.project); store.select(r.clip.id); }
    else if (e.key === 'd' && mod && c) { e.preventDefault(); store.commit(duplicateClip(p, c.id)); }
    else if (e.key === 'ArrowLeft') store.seek(store.playhead - (e.shiftKey ? 1 : 1 / p.fps));
    else if (e.key === 'ArrowRight') store.seek(store.playhead + (e.shiftKey ? 1 : 1 / p.fps));
    else if (e.key === 'Home') store.seek(0);
    else if (e.key === 'm') store.commit({ ...p, markers: [...p.markers, store.playhead].sort((a, b) => a - b) });
    else if (e.key === '=' || e.key === '+') { store.zoom = Math.min(600, store.zoom * 1.25); store.emit(); }
    else if (e.key === '-') { store.zoom = Math.max(10, store.zoom / 1.25); store.emit(); }
  });
  addEventListener('beforeunload', (e) => { if (store.project.clips.length) { e.preventDefault(); } });

  // start on the home screen; past edits are opened from there
  // opened from MeeForms "Start a business": a promo project in the business colours instead of the home screen
  const kit = kitFromHash(location.hash);
  if (kit) { store.setProject(kitProject(kit)); store.tab = 'media'; store.emit(); history.replaceState(null, '', location.pathname + location.search); }
  else if (!new URLSearchParams(location.search).has('nohome')) { void showHome(true).finally(dropBoot); return; }
  dropBoot();
}
