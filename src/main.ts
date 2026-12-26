import './handoff';
import './style.css';
import { mountApp } from './ui/app';
const root = document.getElementById('app')!; root.replaceChildren(); // drop the crawlable intro once the editor loads
mountApp(root);
if (new URLSearchParams(location.search).has('debug')) import('./state').then((m) => { (window as unknown as Record<string, unknown>).__meeve = m.store; });
if (new URLSearchParams(location.search).has('debug')) import('./ai/speech').then((m) => { (window as unknown as Record<string, unknown>).__speech = m; });
if (!new URLSearchParams(location.search).has('debug')) import('./analytics').then((m) => m.startAnalytics());
if (new URLSearchParams(location.search).has('debug')) import('./account').then((m) => { (window as unknown as Record<string, unknown>).__account = m; });
