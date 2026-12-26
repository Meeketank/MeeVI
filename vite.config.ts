import { defineConfig } from 'vite';
export default defineConfig({ build: { target: 'es2022', rollupOptions: { input: { main: 'index.html', signin: 'signin.html' } } }, test: { include: ['src/**/*.test.ts'] } } as never);
