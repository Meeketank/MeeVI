import { h } from './dom';
import { icon } from './icons';
import { theme } from './theme';
import { MEE_APPS, THIS_APP } from '../apps';
import { BANNED_MESSAGE, getAccount, onAccount, saveProfile, signOutAccount, skipProfile, startAccount } from '../account';

const initial = (n: string) => (n.trim()[0] ?? '?').toUpperCase();
const modal = (...kids: (Node | null)[]) => { const m = h('div', { class: 'modal', onclick: (e: Event) => { if (e.target === m) m.remove(); } }, h('div', { class: 'dialog' }, ...kids)); document.body.append(m); return m; };

function profileDialog() {
  const u = getAccount().user; if (!u) return;
  const f = (label: string, v: string, type = 'text') => { const i = h('input', { type, value: v }); return [h('label', { class: 'field wide stack' }, h('span', {}, label), i), i] as const; };
  const [nl, n] = f('Name', u.name), [pl, p] = f('Phone', u.phone, 'tel'), [ol, o] = f('Organisation', u.organization), [jl, j] = f('Role', u.jobTitle);
  const note = h('p', { class: 'hint', role: 'status' });
  const m = modal(h('h2', {}, 'Your MeeGroup profile'), h('p', { class: 'hint' }, 'These details are shared with MeeBI, MeeForms, MeeSite and the other MeeApps. All of them are optional except your name.'),
    h('label', { class: 'field wide stack' }, h('span', {}, 'Email'), h('input', { value: u.email, disabled: true })), nl, pl, ol, jl, note,
    h('div', { class: 'row2' }, h('button', { class: 'btn primary', onclick: async () => {
      try { const shared = await saveProfile({ name: n.value, phone: p.value, organization: o.value, jobTitle: j.value }); if (shared) m.remove(); else note.textContent = 'Saved on this device. MeeGroup could not be reached, so other apps will not show it yet.'; }
      catch (e) { note.textContent = (e as Error).message; }
    } }, 'Save'), h('button', { class: 'btn', onclick: () => { skipProfile(); m.remove(); } }, 'Close')));
}

function menu(anchor: HTMLElement) {
  document.querySelector('.acct-menu')?.remove();
  const s = getAccount(), u = s.user;
  const close = () => { box.remove(); removeEventListener('pointerdown', away, true); };
  const away = (e: Event) => { if (!box.contains(e.target as Node) && !anchor.contains(e.target as Node)) close(); };
  const apps = MEE_APPS.map((a) => a.id === THIS_APP ? h('span', { class: 'am-app here' }, h('b', {}, a.name), h('small', {}, 'You are here'))
    : h('a', { class: `am-app ${a.live ? '' : 'soon'}`, href: a.url, target: '_blank', rel: 'noopener' }, h('b', {}, a.name), h('small', {}, a.live ? a.blurb : 'Coming soon')));
  const box = h('div', { class: 'acct-menu', role: 'menu' },
    u ? h('div', { class: 'am-who' }, h('b', {}, u.name || u.email), h('small', {}, u.email)) : h('div', { class: 'am-who' }, h('b', {}, 'MeeGroup account'), h('small', {}, 'Optional. One sign-in for every MeeApp.')),
    u ? h('div', { class: 'am-row' }, h('button', { class: 'btn small', onclick: () => { close(); profileDialog(); } }, 'Profile'), h('button', { class: 'btn small', onclick: () => { close(); void signOutAccount(); } }, 'Sign out'))
      : h('div', { class: 'am-row' }, h('button', { class: 'btn small primary', onclick: () => { close(); if (!window.open('/signin', '_blank')) location.href = '/signin'; } }, 'Sign in with Google')),
    h('h4', {}, 'Dark style'), h('div', { class: 'am-row' }, ...(['dark', 'midnight'] as const).map((d) => h('button', { class: `btn small ${theme.dark === d && !theme.light ? 'primary' : ''}`, onclick: () => { theme.setDark(d); close(); } }, d === 'dark' ? 'Dark' : 'Midnight'))),
    h('h4', {}, 'MeeApps'), h('div', { class: 'am-apps' }, ...apps),
    h('div', { class: 'am-links' }, h('a', { href: '/privacy', target: '_blank' }, 'Privacy'), h('a', { href: '/terms', target: '_blank' }, 'Terms'), h('a', { href: '/about', target: '_blank' }, 'About')));
  document.body.append(box); addEventListener('pointerdown', away, true);
  const r = anchor.getBoundingClientRect(); box.style.top = `${r.bottom + 6}px`; box.style.right = `${Math.max(8, innerWidth - r.right)}px`;
}

/** The round button in the top bar: sign in, profile and the MeeApps list. */
export function accountButton(): HTMLElement {
  const signIn = () => { if (!window.open('/signin', '_blank')) location.href = '/signin'; };
  // signed out: one tap goes straight to the Google sign-in page; the apps button opens the menu (apps, dark style)
  const b = h('button', { class: 'tbtn acct', title: 'Sign in', onclick: () => (getAccount().user ? menu(b) : signIn()) });
  const apps = h('button', { class: 'tbtn apps', title: 'MeeApps and settings', 'aria-label': 'MeeApps and settings', 'aria-haspopup': 'menu', onclick: () => menu(apps) }, icon('layouts', 18));
  const wrap = h('span', { class: 'acct-wrap' }, apps, b);
  const draw = () => {
    const s = getAccount();
    b.title = s.user ? 'Account' : 'Sign in';
    if (s.user) { b.className = 'tbtn acct on'; b.replaceChildren(s.user.picture ? h('img', { src: s.user.picture, alt: '', referrerPolicy: 'no-referrer' }) : h('span', {}, initial(s.user.name || s.user.email))); }
    else { b.className = 'tbtn acct'; b.replaceChildren(icon('user', 18), h('span', { class: 'lbl' }, 'Sign in')); }
  };
  let shownBan = false, asked = false;
  onAccount((s) => {
    draw();
    if (s.banned && !shownBan) { shownBan = true; modal(h('h2', {}, 'Account banned'), h('p', {}, BANNED_MESSAGE), h('p', { class: 'hint' }, 'You can still edit videos without an account.')); }
    if (s.needsProfile && !asked) { asked = true; profileDialog(); }
  });
  draw(); startAccount();
  return wrap;
}
