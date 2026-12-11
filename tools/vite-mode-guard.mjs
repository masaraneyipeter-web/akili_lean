// A production build of a staff app must talk to a platform: it never falls back to the demo fixtures.
//   vite build                 needs VITE_AKILI_API ("/" behind Caddy, or an absolute origin)
//   vite build --mode demo     the fixture demo (pnpm build:demo), on purpose
// `vite` (the dev server) runs in demo mode when no API is set, as before.
import { loadEnv } from 'vite';

export function requirePlatformForProduction({ command, mode }, root = process.cwd()) {
  if (command !== 'build' || mode === 'demo') return;
  const api = (process.env.VITE_AKILI_API ?? loadEnv(mode, root, 'VITE_').VITE_AKILI_API ?? '').trim();
  if (!api) {
    throw new Error(
      'VITE_AKILI_API is not set. A production build will not fall back to demo data.\n' +
      '  Production: VITE_AKILI_API=/ pnpm build   (the platform behind the same domain)\n' +
      '  Demo:       pnpm build:demo');
  }
}
