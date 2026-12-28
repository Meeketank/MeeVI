import { store } from '../state';
import { h } from './dom';
import { deleteClip, deleteClips, duplicateClip, pasteClip, splitClip } from '../model/ops';

type Item = [string, () => void] | null; // null is a divider

/** MeeCut's own right-click menu. The browser's menu (search, translate, inspect) never shows, except inside text boxes where paste must keep working. */
export function installContextMenu() {
  let open: HTMLElement | null = null;
  const close = () => { open?.remove(); open = null; };
  const show = (x: number, y: number, items: Item[]) => {
    close();
    const m = h('div', { class: 'ctx', role: 'menu' }, ...items.map((it) => it ? h('button', { role: 'menuitem', onclick: () => { close(); it[1](); } }, it[0]) : h('hr', {})));
    document.body.append(m); open = m;
    m.style.left = `${Math.max(4, Math.min(x, innerWidth - m.offsetWidth - 4))}px`; m.style.top = `${Math.max(4, Math.min(y, innerHeight - m.offsetHeight - 4))}px`;
    (m.querySelector('button') as HTMLElement | null)?.focus();
  };
  addEventListener('contextmenu', (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('input, textarea, select, [contenteditable="true"], .ctx')) { if (t.closest('.ctx')) e.preventDefault(); return; }
    e.preventDefault();
    const p = store.project, hasClip = !!store.clipboard;
    const paste: Item = hasClip ? ['Paste at playhead', () => { const r = pasteClip(p, store.clipboard!, store.playhead); store.commit(r.project); store.select(r.clip.id); }] : null;
    const clipEl = t.closest<HTMLElement>('.clip');
    if (clipEl) {
      const id = clipEl.dataset.id!; if (store.selected !== id) store.select(id);
      const c = store.clip; if (!c) return;
      show(e.clientX, e.clientY, [
        ['Split at playhead', () => store.commit(splitClip(p, c.id, store.playhead))], ['Duplicate', () => store.commit(duplicateClip(p, c.id))], null,
        ['Copy', () => { store.clipboard = c; store.say('Copied.'); }], ['Cut', () => { store.clipboard = c; store.commit(deleteClip(p, c.id)); }], paste, null,
        ['Delete', () => { const l = [...new Set([c.id, ...store.multi])]; store.multi.clear(); store.commit(l.length > 1 ? deleteClips(p, l) : deleteClip(p, c.id)); }],
        ['Ripple delete', () => store.commit(deleteClip(p, c.id, true))],
      ].filter((i, k, a) => i || (a[k - 1] && a[k + 1])) as Item[]);
    } else if (t.closest('.stage-wrap')) {
      show(e.clientX, e.clientY, [[store.playing ? 'Pause' : 'Play', () => store.toggle()], paste, ['Reset zoom', () => dispatchEvent(new Event('meecut-fit'))]].filter(Boolean) as Item[]);
    } else if (t.closest('.tl')) {
      show(e.clientX, e.clientY, [[store.playing ? 'Pause' : 'Play', () => store.toggle()], ['Add marker here', () => store.commit({ ...p, markers: [...p.markers, store.playhead].sort((a, b) => a - b) })], paste, null,
        ['Zoom in', () => { store.zoom = Math.min(600, store.zoom * 1.25); store.emit(); }], ['Zoom out', () => { store.zoom = Math.max(10, store.zoom / 1.25); store.emit(); }]].filter((i, k, a) => i || (a[k - 1] && a[k + 1])) as Item[]);
    }
  });
  addEventListener('pointerdown', (e) => { if (open && !(e.target as HTMLElement).closest('.ctx')) close(); }, true);
  addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); }, true);
  addEventListener('blur', close); addEventListener('resize', close);

  // Pinch and Ctrl+wheel zoom only what is under the finger (preview or timeline), never the whole page.
  addEventListener('wheel', (e) => { if (e.ctrlKey || e.metaKey) e.preventDefault(); }, { passive: false });
  for (const g of ['gesturestart', 'gesturechange', 'gestureend']) addEventListener(g, (e) => e.preventDefault());
}
