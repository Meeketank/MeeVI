import { h } from './dom';
import { icon } from './icons';
// Light or dark, and which dark style (Dark or Midnight) the dark side uses. Stored under the old key so saved choices carry over.
const KEY = 'meeve-theme';
const saved = localStorage.getItem(KEY);
const mq = matchMedia('(prefers-color-scheme: light)');
// No saved choice: follow the system, and keep following it until the person picks.
let light = saved ? saved === 'light' : mq.matches, dark: 'dark' | 'midnight' = saved === 'midnight' ? 'midnight' : 'dark';
const subs = new Set<() => void>();
const paint = () => { document.documentElement.dataset.theme = light ? 'light' : dark; subs.forEach((f) => f()); };
if (!saved) mq.addEventListener('change', (e) => { if (!localStorage.getItem(KEY)) { light = e.matches; paint(); } });
const apply = () => { const t = light ? 'light' : dark; document.documentElement.dataset.theme = t; localStorage.setItem(KEY, t); subs.forEach((f) => f()); };
export const theme = {
  get light() { return light; }, get dark() { return dark; },
  toggle() { light = !light; apply(); },
  setDark(d: 'dark' | 'midnight') { dark = d; light = false; apply(); },
  apply, on(f: () => void) { subs.add(f); },
};

/** The sun and moon button: shows where a tap goes (sun in dark and midnight, moon in light). */
export function themeButton(): HTMLButtonElement {
  const b = h('button', { class: 'tbtn', onclick: () => theme.toggle() });
  const draw = () => { b.title = theme.light ? 'Switch to dark mode' : 'Switch to light mode'; b.setAttribute('aria-label', b.title); b.replaceChildren(icon(theme.light ? 'moon' : 'sun', 18)); };
  theme.on(draw); draw(); return b;
}
