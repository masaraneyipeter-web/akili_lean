import { LIVE, MISCONFIGURED, setUnauthorizedHandler, SignIn } from '@akili/client';
import { applyInitialTheme, Toaster, TooltipProvider } from '@akili/ui';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { router } from './router';

applyInitialTheme();

const queryClient = new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false, retry: false } } });

/** Live mode: sign in, load the floor and report facts from the platform, then show the app. Demo mode renders straight away. */
function Boot() {
  const [phase, setPhase] = useState<'loading' | 'signin' | 'ready' | 'error'>(LIVE ? 'loading' : 'ready');
  const [error, setError] = useState('');
  useEffect(() => {
    if (!LIVE) return;
    setUnauthorizedHandler(() => setPhase('signin'));
    import('./live')
      .then((m) => m.startLive())
      .then(() => setPhase('ready'))
      .catch((e: { status?: number; message?: string }) => {
        if (e.status === 401) setPhase('signin');
        else if (e.status === 403) { setError('This account cannot open the Supervisor. Sign in as a supervisor or administrator.'); setPhase('error'); }
        else { setError(e.message ?? 'Could not load the floor'); setPhase('error'); }
      });
  }, []);
  if (MISCONFIGURED) return <p className="grid min-h-dvh place-items-center p-6 text-center text-sm text-critical" role="alert">This build has no server address (VITE_AKILI_API), so it cannot start. Rebuild it with the platform address.</p>;
  if (phase === 'signin') return <SignIn app="the Supervisor" onSignedIn={() => location.reload()} />;
  if (phase === 'loading') return <p className="grid min-h-dvh place-items-center text-sm text-muted" role="status">Loading the floor…</p>;
  if (phase === 'error') return <p className="grid min-h-dvh place-items-center text-sm text-critical" role="alert">{error}</p>;
  return <RouterProvider router={router} />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={250}>
        <Boot />
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  </StrictMode>,
);
