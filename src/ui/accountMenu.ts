import { h } from './dom';
import { icon } from './icons';
import { theme } from './theme';
import { MEE_APPS, THIS_APP } from '../apps';
import { BANNED_MESSAGE, getAccount, onAccount, saveProfile, signOutAccount, skipProfile, startAccount } from '../account';

const initial = (n: string) => (n.trim()[0] ?? '?').toUpperCase();
const closeModal = (m: HTMLElement) => { m.classList.add('out'); setTimeout(() => m.remove(), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 160); };
const modal = (...kids: (Node | null)[]) => { const m = h('div', { class: 'modal', onclick: (e: Event) => { if (e.target === m) closeModal(m); } }, h('div', { class: 'dialog' }, ...kids)); document.body.append(m); return m; };

const avatar = (u: { name: string; email: string; picture: string | null }, big = false) => h('span', { class: `av${big ? ' big' : ''}` }, u.picture ? h('img', { src: u.picture, alt: '', referrerPolicy: 'no-referrer' }) : initial(u.name || u.email));

function profileDialog() {
  const u = getAccount().user; if (!u) return;
  const f = (label: string, v: string, type = 'text', auto = '') => { const i = h('input', { type, value: v, autocomplete: auto }); return [h('label', { class: 'pf-field' }, h('span', {}, label), i), i] as const; };
  const [nl, n] = f('Name', u.name, 'text', 'name'), [pl, p] = f('Phone (optional)', u.phone, 'tel', 'tel'), [ol, o] = f('Organisation (optional)', u.organization, 'text', 'organization'), [jl, j] = f('Role (optional)', u.jobTitle, 'text', 'organization-title');
  const note = h('p', { class: 'pf-note', role: 'status' });
  const save = h('button', { class: 'btn primary', onclick: async () => {
    save.setAttribute('disabled', '');
    try {
      const shared = await saveProfile({ name: n.value, phone: p.value, organization: o.value, jobTitle: j.value });
      note.className = 'pf-note ok'; note.textContent = shared ? 'Saved. Every MeeBuilds Application shows the same details.' : 'Saved on this device. MeeBuilds could not be reached, so other apps will not show it yet.';
      save.textContent = 'Saved'; if (shared) setTimeout(() => closeModal(m), 900);
    } catch (e) { note.className = 'pf-note bad'; note.textContent = (e as Error).message; }
    save.removeAttribute('disabled');
  } }, 'Save');
  const m = modal(
    h('div', { class: 'pf-head' }, avatar(u, true), h('div', { class: 'pf-who' }, h('b', {}, u.name || u.email), h('small', {}, u.email)), h('button', { class: 'tbtn pf-x', 'aria-label': 'Close', onclick: () => { skipProfile(); closeModal(m); } }, '\u00d7')),
    h('p', { class: 'hint' }, 'Shared with MeeBI, MeeForms, MeeSite and the other MeeBuilds Applications. Change it here or there and it updates everywhere.'),
    h('div', { class: 'pf-grid' }, nl, pl, ol, jl), note,
    h('div', { class: 'pf-actions' }, save, h('button', { class: 'btn', onclick: () => { closeModal(m); void signOutAccount(); } }, 'Sign out')),
    h('div', { class: 'pf-danger' }, h('span', {}, 'Delete your MeeBuilds account'), h('a', { href: 'https://meeforms.meeket.in', target: '_blank', rel: 'noopener' }, 'Open MeeForms to delete it')));
  m.querySelector('.dialog')!.classList.add('profile');
}

function menu(anchor: HTMLElement) {
  document.querySelector('.acct-menu')?.remove();
  const s = getAccount(), u = s.user;
  const close = () => { box.remove(); removeEventListener('pointerdown', away, true); };
  const away = (e: Event) => { if (!box.contains(e.target as Node) && !anchor.contains(e.target as Node)) close(); };
  const apps = MEE_APPS.map((a) => a.id === THIS_APP ? h('span', { class: 'am-app here' }, h('b', {}, a.name), h('small', {}, 'You are here'))
    : h('a', { class: `am-app ${a.live ? '' : 'soon'}`, href: a.url, target: '_blank', rel: 'noopener' }, h('b', {}, a.name), h('small', {}, a.live ? a.blurb : 'Coming soon')));
  const box = h('div', { class: 'acct-menu', role: 'menu' },
    u ? h('div', { class: 'am-who has-av' }, avatar(u), h('span', { class: 'am-t' }, h('b', {}, u.name || u.email), h('small', {}, u.email))) : h('div', { class: 'am-who' }, h('b', {}, 'MeeBuilds account'), h('small', {}, 'Optional. One sign-in for every MeeBuilds Application.')),
    u ? h('div', { class: 'am-row' }, h('button', { class: 'btn small', onclick: () => { close(); profileDialog(); } }, 'Profile'), h('button', { class: 'btn small', onclick: () => { close(); void signOutAccount(); } }, 'Sign out'))
      : h('div', { class: 'am-row' }, h('button', { class: 'btn small primary', onclick: () => { close(); if (!window.open('/signin', '_blank')) location.href = '/signin'; } }, 'Sign in with Google')),
    h('h4', {}, 'Dark style'), h('div', { class: 'am-row' }, ...(['dark', 'midnight'] as const).map((d) => h('button', { class: `btn small ${theme.dark === d && !theme.light ? 'primary' : ''}`, onclick: () => { theme.setDark(d); close(); } }, d === 'dark' ? 'Dark' : 'Midnight'))),
    h('h4', {}, 'MeeBuilds Applications'), h('div', { class: 'am-apps' }, ...apps),
    h('div', { class: 'am-links' }, h('a', { href: '/privacy', target: '_blank' }, 'Privacy'), h('a', { href: '/terms', target: '_blank' }, 'Terms'), h('a', { href: '/about', target: '_blank' }, 'About')));
  document.body.append(box); addEventListener('pointerdown', away, true);
  const r = anchor.getBoundingClientRect(); box.style.top = `${r.bottom + 6}px`; box.style.right = `${Math.max(8, innerWidth - r.right)}px`;
}

/** The round button in the top bar: sign in, profile and the MeeBuilds Applications list. */
export function accountButton(): HTMLElement {
  const signIn = () => { if (!window.open('/signin', '_blank')) location.href = '/signin'; };
  // signed out: one tap goes straight to the Google sign-in page; the apps button opens the menu (apps, dark style)
  const b = h('button', { class: 'tbtn acct', title: 'Sign in', onclick: () => (getAccount().user ? menu(b) : signIn()) });
  const apps = h('button', { class: 'tbtn apps', title: 'MeeBuilds Applications and settings', 'aria-label': 'MeeBuilds Applications and settings', 'aria-haspopup': 'menu', onclick: () => menu(apps) }, icon('layouts', 18));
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
