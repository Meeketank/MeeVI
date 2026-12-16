import { h } from './dom';
import { startRecording, type Recorder } from '../engine/record';
import { store } from '../state';

/** Full-screen scrolling script. Optionally records the camera while you read. */
export function openTeleprompter() {
  const text = h('textarea', { rows: 8, placeholder: 'Paste your script here', value: 'Hey everyone! Paste your script here and press Start. The words scroll while you look at the camera.' });
  const speed = h('input', { type: 'range', min: 10, max: 200, value: 60 }), size = h('input', { type: 'range', min: 24, max: 96, value: 48 });
  const mirror = h('input', { type: 'checkbox' }), rec = h('input', { type: 'checkbox', checked: true });
  const setup = h('div', { class: 'dialog' }, h('h2', {}, 'Teleprompter'), text,
    h('label', { class: 'field wide' }, h('span', {}, 'Speed'), speed), h('label', { class: 'field wide' }, h('span', {}, 'Text size'), size),
    h('label', { class: 'check' }, mirror, 'Mirror text (for a glass teleprompter)'), h('label', { class: 'check' }, rec, 'Record the camera while reading'));
  const modal = h('div', { class: 'modal' }, setup);
  const close = h('button', { class: 'btn' }, 'Close'), start = h('button', { class: 'btn primary' }, 'Start');
  setup.append(h('div', { class: 'row2' }, start, close));
  close.onclick = () => modal.remove();
  start.onclick = async () => {
    let r: Recorder | null = null; const at = store.playhead;
    if (rec.checked) { try { r = await startRecording('camera'); } catch (e) { store.say(`Camera not available: ${(e as Error).message}`); } }
    const body = h('div', { class: 'tp-body', style: { fontSize: `${size.value}px`, transform: mirror.checked ? 'scaleX(-1)' : 'none' } }, text.value);
    const stop = h('button', { class: 'btn danger' }, 'Stop'), pause = h('button', { class: 'btn' }, 'Pause');
    const screen = h('div', { class: 'tp' }, h('div', { class: 'tp-bar' }, pause, stop, h('span', { class: 'hint' }, 'Space pauses. Esc stops.')), h('div', { class: 'tp-view' }, body, h('div', { class: 'tp-line' })));
    modal.replaceChildren(screen);
    let y = screen.clientHeight * 0.4, paused = false, last = performance.now(), raf = 0;
    const loop = (t: number) => { if (!paused) y -= ((t - last) / 1000) * Number(speed.value); last = t; body.style.top = `${y}px`; if (y < -body.scrollHeight) { finish(); return; } raf = requestAnimationFrame(loop); };
    const finish = async () => { cancelAnimationFrame(raf); removeEventListener('keydown', key); modal.remove(); if (r) { const blob = await r.stop(); await store.addBlob(blob, `Teleprompter ${new Date().toLocaleTimeString()}`, 'video', at); } };
    const key = (e: KeyboardEvent) => { if (e.code === 'Space') { e.preventDefault(); paused = !paused; pause.textContent = paused ? 'Resume' : 'Pause'; } if (e.key === 'Escape') finish(); };
    addEventListener('keydown', key); stop.onclick = finish; pause.onclick = () => { paused = !paused; pause.textContent = paused ? 'Resume' : 'Pause'; };
    raf = requestAnimationFrame(loop);
  };
  document.body.append(modal);
}
