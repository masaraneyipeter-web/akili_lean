import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  server: { port: 5173, strictPort: true, host: true },
  preview: { port: 5173 },
  build: { target: 'chrome111', sourcemap: false, chunkSizeWarningLimit: 900 },
});
