import { h } from './dom';
import { clampSide, fromPx, MAX_SIDE, MIN_SIDE, toPx, type Unit } from '../model/sizes';

/** Ask for a canvas size in px, cm, mm or inches. Resolves to pixel size, or null if cancelled. */
export function askSize(start = { w: 1080, h: 1920 }, title = 'Custom size'): Promise<{ w: number; h: number } | null> {
  return new Promise((done) => {
    let unit: Unit = 'px', dpi = 150, lock = false, ratio = start.w / start.h, wpx = start.w, hpx = start.h;
    const wIn = h('input', { type: 'number', step: 'any', min: 0 }), hIn = h('input', { type: 'number', step: 'any', min: 0 });
    const uSel = h('select', {}, ...(['px', 'cm', 'mm', 'in'] as const).map((u) => h('option', { value: u }, u === 'in' ? 'inches' : u)));
    const dpiIn = h('input', { type: 'number', min: 36, max: 600, step: 1, value: dpi }), dpiRow = h('label', { class: 'field wide' }, h('span', {}, 'Resolution'), dpiIn, h('small', { class: 'hint' }, 'dots per inch, for cm, mm and inches'));
    const info = h('div', { class: 'hint' }), preview = h('div', { class: 'size-prev' }, h('i', {}));
    const fmt = (n: number) => String(Math.round(n * 100) / 100);
    const show = () => {
      wIn.value = fmt(fromPx(wpx, unit, dpi)); hIn.value = fmt(fromPx(hpx, unit, dpi)); dpiRow.style.display = unit === 'px' ? 'none' : '';
      const w = clampSide(wpx), hh = clampSide(hpx), k = 70 / Math.max(w, hh), box = preview.firstElementChild as HTMLElement;
      box.style.width = `${w * k}px`; box.style.height = `${hh * k}px`;
      const g = (a: number, b: number): number => (b ? g(b, a % b) : a), d = g(w, hh);
      info.textContent = `${w} x ${hh} px  ·  ratio ${w / d}:${hh / d}${w !== Math.round(wpx) || hh !== Math.round(hpx) ? `  ·  adjusted to fit ${MIN_SIDE}-${MAX_SIDE} px` : ''}`;
    };
    // keep typing smooth: only rewrite the other box
    wIn.oninput = () => { wpx = toPx(Number(wIn.value) || 0, unit, dpi); if (lock) { hpx = wpx / ratio; hIn.value = fmt(fromPx(hpx, unit, dpi)); } info2(); };
    hIn.oninput = () => { hpx = toPx(Number(hIn.value) || 0, unit, dpi); if (lock) { wpx = hpx * ratio; wIn.value = fmt(fromPx(wpx, unit, dpi)); } info2(); };
    const info2 = () => { const keep = [wIn.value, hIn.value]; show(); wIn.value = keep[0]; hIn.value = keep[1]; };
    uSel.onchange = () => { unit = uSel.value as Unit; show(); };
    dpiIn.oninput = () => { dpi = Math.max(36, Number(dpiIn.value) || 150); if (unit !== 'px') info2(); };
    const lockBox = h('input', { type: 'checkbox', onchange: () => { lock = lockBox.checked; ratio = wpx / hpx; } });
    const swap = h('button', { class: 'btn small', onclick: () => { [wpx, hpx] = [hpx, wpx]; ratio = wpx / hpx; show(); } }, 'Swap');
    const close = (v: { w: number; h: number } | null) => { m.remove(); done(v); };
    const m = h('div', { class: 'modal', onclick: (e: Event) => { if (e.target === m) close(null); } }, h('div', { class: 'dialog' }, h('h2', {}, title),
      h('label', { class: 'field wide' }, h('span', {}, 'Unit'), uSel), h('label', { class: 'field wide' }, h('span', {}, 'Width'), wIn), h('label', { class: 'field wide' }, h('span', {}, 'Height'), hIn), dpiRow,
      h('div', { class: 'row2' }, h('label', { class: 'check' }, lockBox, 'Keep the ratio'), swap), preview, info,
      h('div', { class: 'row2' }, h('button', { class: 'btn primary', onclick: () => close({ w: clampSide(wpx), h: clampSide(hpx) }) }, 'Use this size'), h('button', { class: 'btn', onclick: () => close(null) }, 'Cancel'))));
    document.body.append(m); show();
  });
}
