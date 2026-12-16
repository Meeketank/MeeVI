// Copies third-party wasm runtimes next to the app so nothing loads from a CDN.
import { cpSync, mkdirSync, existsSync } from 'node:fs';
const copy = (from, to, filter) => { if (!existsSync(from)) return; mkdirSync(to, { recursive: true }); cpSync(from, to, { recursive: true, filter }); };
copy('node_modules/@mediapipe/tasks-vision/wasm', 'public/vendor/mediapipe');
copy('node_modules/@huggingface/transformers/node_modules/onnxruntime-web/dist', 'public/vendor/ort', (s) => /ort-wasm-simd-threaded[\w.]*\.(wasm|mjs)$/.test(s) || !s.includes('.'));
