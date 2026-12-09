import { defineConfig } from 'vite';

// The production widget (ADR-016): one self-contained IIFE, no framework, served as /widget.js.
export default defineConfig({
  build: {
    target: ['chrome90', 'safari14', 'firefox90'],
    outDir: 'dist-widget',
    emptyOutDir: true,
    sourcemap: false,
    lib: { entry: 'src/widget.ts', name: 'AkiliWidget', formats: ['iife'], fileName: () => 'widget.js' },
  },
});
