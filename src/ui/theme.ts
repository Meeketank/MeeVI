// Light or dark, and which dark style (Dark or Midnight) the dark side uses. Stored under the old key so saved choices carry over.
const KEY = 'meeve-theme';
const saved = localStorage.getItem(KEY);
let light = saved === 'light', dark: 'dark' | 'midnight' = saved === 'midnight' ? 'midnight' : 'dark';
const subs = new Set<() => void>();
const apply = () => { const t = light ? 'light' : dark; document.documentElement.dataset.theme = t; localStorage.setItem(KEY, t); subs.forEach((f) => f()); };
export const theme = {
  get light() { return light; }, get dark() { return dark; },
  toggle() { light = !light; apply(); },
  setDark(d: 'dark' | 'midnight') { dark = d; light = false; apply(); },
  apply, on(f: () => void) { subs.add(f); },
};
