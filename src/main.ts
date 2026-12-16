import './style.css';
import { mountApp } from './ui/app';
mountApp(document.getElementById('app')!);
if (new URLSearchParams(location.search).has('debug')) import('./state').then((m) => { (window as unknown as Record<string, unknown>).__meeve = m.store; });
if (new URLSearchParams(location.search).has('debug')) import('./ai/speech').then((m) => { (window as unknown as Record<string, unknown>).__speech = m; });
