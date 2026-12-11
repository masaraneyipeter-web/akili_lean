import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { requirePlatformForProduction } from '../../tools/vite-mode-guard.mjs';

export default defineConfig((env) => {
  requirePlatformForProduction(env, __dirname);
  return {
  base: './',
  plugins: [react(), tailwindcss()],
  server: { port: 5175, strictPort: true, host: true, proxy: { '/v1': { target: process.env.AKILI_DEV_API ?? 'http://localhost:4000', ws: true } } },
  preview: { port: 5175 },
  build: { target: 'chrome111', sourcemap: false, chunkSizeWarningLimit: 1200 },
  };
});
