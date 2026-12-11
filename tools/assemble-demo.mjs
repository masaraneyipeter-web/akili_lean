// Collects every app's production build under one origin so the cross-tab
// demo bus (BroadcastChannel + localStorage) works:
//   dist-demo/index.html     demo hub
//   dist-demo/agent/         web-agent
//   dist-demo/supervisor/    web-supervisor
//   dist-demo/admin/         web-admin
//   dist-demo/widget/        widget-web (demo surface)
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'dist-demo');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const apps = { agent: 'web-agent', supervisor: 'web-supervisor', admin: 'web-admin', widget: 'widget-web' };
for (const [slot, pkg] of Object.entries(apps)) {
  const src = join(root, 'apps', pkg, 'dist');
  if (!existsSync(src)) {
    console.warn(`! ${pkg} has no build (run pnpm build:demo) — skipped`);
    continue;
  }
  cpSync(src, join(out, slot), { recursive: true });
  console.log(`✓ ${pkg} → dist-demo/${slot}/`);
}
cpSync(join(root, 'tools', 'demo-hub'), out, { recursive: true });
console.log('✓ demo hub → dist-demo/index.html');
