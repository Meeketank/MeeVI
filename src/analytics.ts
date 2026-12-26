// Google Analytics through Firebase, for page views and general usage counts only. Nothing from a video, project or file is sent.
// Loaded after the page is idle, and skipped where the browser does not support it or blocks it.
import { CONFIG } from './account';

export function startAnalytics() {
  const run = async () => {
    try {
      const [{ initializeApp, getApps }, A] = await Promise.all([import('firebase/app'), import('firebase/analytics')]);
      if (!(await A.isSupported())) return;
      A.getAnalytics(getApps()[0] ?? initializeApp(CONFIG));
    } catch { /* blocked or offline: the editor works the same */ }
  };
  const idle = (window as unknown as { requestIdleCallback?: (f: () => void) => void }).requestIdleCallback;
  idle ? idle(() => void run()) : setTimeout(() => void run(), 3000);
}
