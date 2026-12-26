// MeeBuilds sign-in: one Google account shared by every MeeBuilds Application (same Firebase project as MeeBI and MeeForms).
// Optional: the editor works without it. Firebase only holds the account and the shared profile (users/{uid});
// videos and projects never leave this device. Firebase's code loads only after someone has signed in or taps Sign in.
// The Firebase web config is public by design; security comes from sign-in plus the Firestore rules.
import type { Auth } from 'firebase/auth';

export const CONFIG = {
  apiKey: 'AIzaSyAYeRywXAaFFZSoK5vzqCne5L1n3x6U-E0', authDomain: 'meeket-in.firebaseapp.com', databaseURL: 'https://meeket-in-default-rtdb.firebaseio.com',
  projectId: 'meeket-in', storageBucket: 'meeket-in.firebasestorage.app', messagingSenderId: '308875272962', appId: '1:308875272962:web:b1ac7807b1ee408e84d81b', measurementId: 'G-D9QT2YJ41J',
};

export interface AuthUser { uid: string; email: string; name: string; picture: string | null }
export interface Profile { displayName?: string | null; email?: string | null; phone?: string | null; organization?: string | null; jobTitle?: string | null; banned?: boolean }
export interface Account extends AuthUser { phone: string; organization: string; jobTitle: string }

export const BANNED_MESSAGE = 'Your account has been banned from MeeBuilds due to a violation.';
/** Same test as MeeBI, MeeForms and MeeSite: banned flag, the name "banned", or an all-zero phone number. */
export function isBannedProfile(p: Profile | null | undefined): boolean {
  if (!p) return false;
  if (p.banned === true) return true;
  if (typeof p.displayName === 'string' && p.displayName.trim().toLowerCase() === 'banned') return true;
  if (typeof p.phone === 'string') { const d = p.phone.trim().replace(/^\+\d{1,4}[\s-]+/, '').replace(/\D/g, ''); if (d.length >= 4 && /^0+$/.test(d)) return true; }
  return false;
}
export const mergeAccount = (u: AuthUser, p: Profile | null): Account => ({ ...u, email: u.email || p?.email || '', name: p?.displayName?.trim() || u.name || (u.email ? u.email.split('@')[0] : ''), phone: p?.phone ?? '', organization: p?.organization ?? '', jobTitle: p?.jobTitle ?? '' });

const ERRORS: Record<string, string> = {
  'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups for this site and try again.',
  'auth/unauthorized-domain': 'This website address is not allowed for MeeBuilds sign-in yet. It must be added in Firebase under Authentication, Settings, Authorized domains.',
  'auth/network-request-failed': "Couldn't reach Google. Check your connection and try again.",
  'auth/operation-not-allowed': 'Google sign-in is not turned on in Firebase yet.',
};
export const isCancel = (e: unknown) => ['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes((e as { code?: string })?.code ?? '');
export const signInMessage = (e: unknown) => ERRORS[(e as { code?: string })?.code ?? ''] || (e as Error)?.message || 'Sign-in failed. Try again.';

const HINT = 'meecut.account', WELCOMED = 'meecut.welcomed';
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string | null) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* storage blocked */ } };

let loaded: Promise<{ auth: Auth; A: typeof import('firebase/auth'); db: import('firebase/firestore').Firestore; F: typeof import('firebase/firestore') }> | null = null;
const fb = () => loaded ??= (async () => {
  const [{ initializeApp, getApps }, A, F] = await Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/firestore')]);
  const app = getApps()[0] ?? initializeApp(CONFIG);
  return { auth: A.getAuth(app), A, db: F.getFirestore(app), F };
})().catch((e) => { loaded = null; throw e; });
const toUser = (u: import('firebase/auth').User): AuthUser => ({ uid: u.uid, email: u.email ?? '', name: u.displayName ?? '', picture: u.photoURL });

export interface AccountState { status: 'off' | 'restoring' | 'signedIn'; user?: Account; banned: boolean; needsProfile: boolean; profileShared: boolean }
let state: AccountState = { status: 'off', banned: false, needsProfile: false, profileShared: true };
const subs = new Set<(s: AccountState) => void>();
const set = (p: Partial<AccountState>) => { state = { ...state, ...p }; subs.forEach((f) => f(state)); };
export const getAccount = () => state;
export const onAccount = (f: (s: AccountState) => void) => { subs.add(f); return () => subs.delete(f); };

let watching = false, started = false, unwatch: (() => void) | null = null;
/** Follows users/{uid} live, so a name or phone edited in another MeeBuilds Application shows here at once, and a ban made elsewhere takes effect here. */
async function follow(uid: string) {
  unwatch?.(); unwatch = null;
  try {
    const { db, F } = await fb();
    unwatch = F.onSnapshot(F.doc(db, 'users', uid), (s) => {
      const p = s.exists() ? (s.data() as Profile) : null, u = state.user; if (!u || u.uid !== uid) return;
      if (isBannedProfile(p)) { void ban(); return; }
      if (p) set({ user: mergeAccount(u, p), needsProfile: false });
    }, () => { /* rules or network: not a ban */ });
  } catch { /* offline: the profile read above still showed something */ }
}
async function ban() { unwatch?.(); unwatch = null; write(HINT, null); write(WELCOMED, null); set({ status: 'off', user: undefined, banned: true, needsProfile: false }); try { const { auth, A } = await fb(); await A.signOut(auth); } catch { /* already out */ } }
async function loadProfile(u: AuthUser) {
  write(HINT, JSON.stringify(u));
  let p: Profile | null = null, shared = true;
  try { const { db, F } = await fb(); const s = await F.getDoc(F.doc(db, 'users', u.uid)); p = s.exists() ? (s.data() as Profile) : null; } catch { shared = false; }
  if (isBannedProfile(p)) { await ban(); return; }
  set({ status: 'signedIn', user: mergeAccount(u, p), banned: false, profileShared: shared, needsProfile: shared && !p && read(WELCOMED) !== u.uid });
  void follow(u.uid);
}
/** Picks up a sign-in from an earlier visit, or one just finished in the sign-in tab. Loads nothing for someone who never signed in. */
export function startAccount() {
  if (started) return; started = true;
  const sync = () => {
    if (!read(HINT) || watching) return;
    watching = true;
    try { const h = JSON.parse(read(HINT)!) as AuthUser; set({ status: 'restoring', user: mergeAccount(h, null) }); } catch { /* bad hint */ }
    fb().then(({ auth, A }) => A.onAuthStateChanged(auth, (u) => {
      if (u) { if (state.user?.uid !== u.uid || state.status !== 'signedIn') void loadProfile(toUser(u)); u.reload().catch((e: { code?: string }) => { if (e?.code === 'auth/user-disabled') void ban(); else if (['auth/user-not-found', 'auth/user-token-expired'].includes(e?.code ?? '')) void A.signOut(auth); }); }
      else { write(HINT, null); set({ status: 'off', user: undefined, needsProfile: false }); }
    })).catch(() => { watching = false; set({ status: 'off' }); });
  };
  sync(); addEventListener('storage', (e) => { if (e.key === HINT) sync(); }); addEventListener('focus', sync);
}

/** Runs on the sign-in page, which is served without the isolation headers so Google's pop-up can talk back. */
export async function signInWithGoogle(): Promise<AuthUser> {
  const { auth, A } = await fb(); const provider = new A.GoogleAuthProvider(); provider.setCustomParameters({ prompt: 'select_account' });
  const u = toUser((await A.signInWithPopup(auth, provider)).user); await loadProfile(u); return u;
}
export async function signOutAccount() { unwatch?.(); unwatch = null; write(HINT, null); set({ status: 'off', user: undefined, needsProfile: false }); try { const { auth, A } = await fb(); await A.signOut(auth); } catch { /* nothing to sign out */ } }
export function skipProfile() { const u = state.user; if (u) write(WELCOMED, u.uid); set({ needsProfile: false }); }
export async function saveProfile(d: { name: string; phone: string; organization: string; jobTitle: string }): Promise<boolean> {
  const u = state.user; if (!u) throw new Error('Sign in first.');
  const name = d.name.trim(); if (!name) throw new Error('Enter your name.');
  const { auth, A, db, F } = await fb(); let shared = true;
  if (auth.currentUser) await A.updateProfile(auth.currentUser, { displayName: name }).catch(() => undefined);
  try { await F.setDoc(F.doc(db, 'users', u.uid), { displayName: name, email: u.email || null, phone: d.phone.trim() || null, organization: d.organization.trim() || null, jobTitle: d.jobTitle.trim() || null, updatedBy: 'meecut', updatedAt: F.serverTimestamp() }, { merge: true }); } catch { shared = false; }
  write(WELCOMED, u.uid); write(HINT, JSON.stringify({ uid: u.uid, email: u.email, name, picture: u.picture }));
  set({ user: { ...u, name, phone: d.phone.trim(), organization: d.organization.trim(), jobTitle: d.jobTitle.trim() }, needsProfile: false, profileShared: shared });
  return shared;
}

/** For automated layout checks only (?debug): pretends someone is signed in, without Google or Firebase. */
export function debugSignedIn(u: Account) { set({ status: 'signedIn', user: u, banned: false, needsProfile: false, profileShared: true }); }
