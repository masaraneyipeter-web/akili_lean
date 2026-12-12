// Production bundle: workspace packages (@akili/*) are TypeScript source, so they are bundled;
// every npm dependency stays external and is installed in the image.
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const external = Object.keys(pkg.dependencies).filter((d) => !d.startsWith('@akili/'));

await build({
  entryPoints: ['src/main.ts', 'src/migrate.ts', 'src/seed.ts', 'src/provision.ts', 'src/set-ai-cap.ts', 'src/set-human-check-widget.ts'],
  outdir: 'dist',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  sourcemap: true,
  external,
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
});
console.log('built dist/');
