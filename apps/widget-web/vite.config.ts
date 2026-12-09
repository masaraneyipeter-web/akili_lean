import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// ADR-016: this builds the DEMO chat surface only (apps/widget-web/demo).
// It is explicitly NOT the production widget — see demo/README.md.
export default defineConfig({
  root: 'demo',
  base: './',
  plugins: [react(), tailwindcss()],
  server: { port: 5176, strictPort: true, host: true },
  preview: { port: 5176 },
  build: { target: 'chrome111', outDir: '../dist', emptyOutDir: true, chunkSizeWarningLimit: 900 },
});
