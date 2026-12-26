import { signInWithGoogle, signInMessage, isCancel, getAccount, BANNED_MESSAGE } from './account';

const app = document.getElementById('app')!;
const btnStyle = 'display:inline-block;padding:12px 20px;border-radius:10px;border:0;background:#2563eb;color:#fff;font:600 15px Inter,system-ui,sans-serif;cursor:pointer;text-decoration:none';
const show = (html: string) => { app.innerHTML = html; };
const draw = (msg = '') => {
  show(`<img src="/icon.svg" width="64" height="64" alt="" style="border-radius:16px"><h1 style="margin:14px 0 6px">Sign in to MeeCut</h1>
  <p style="color:#94a3b8;line-height:1.6;margin:0 0 18px">One MeeBuilds account works in MeeBI, MeeForms, MeeSite and every other MeeBuilds Application. Signing in is optional. Your videos stay on your device.</p>
  <button id="go" style="${btnStyle}">Continue with Google</button><p id="msg" role="alert" style="color:#fca5a5;min-height:1.4em;margin:14px 0 0"></p>
  <p style="margin-top:18px"><a href="/" style="color:#93c5fd">Back to MeeCut</a></p>`);
  document.getElementById('msg')!.textContent = msg;
  document.getElementById('go')!.onclick = async () => {
    (document.getElementById('go') as HTMLButtonElement).disabled = true;
    try {
      const u = await signInWithGoogle(); const s = getAccount();
      if (s.banned) { draw(BANNED_MESSAGE); return; }
      show(`<h1 style="margin:0 0 8px">You are signed in</h1><p style="color:#94a3b8;margin:0 0 18px"></p><a href="/" style="${btnStyle}">Back to MeeCut</a>`);
      app.querySelector('p')!.textContent = u.email;
      setTimeout(() => window.close(), 1200); // closes only when this tab was opened from the editor
    } catch (e) { draw(isCancel(e) ? '' : signInMessage(e)); }
  };
};
draw();
