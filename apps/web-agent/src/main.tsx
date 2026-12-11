import { LIVE, MISCONFIGURED, setUnauthorizedHandler, SignIn } from '@akili/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { Toaster, TooltipProvider } from '@akili/ui';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { router } from './router';

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false } } });

/** Live mode: sign in, load the desk from the platform, then show it. Demo mode renders straight away. */
function Boot() {
  const [phase, setPhase] = useState<'loading' | 'signin' | 'ready' | 'error'>(LIVE ? 'loading' : 'ready');
  const [error, setError] = useState('');
  const start = () => {
    setPhase('loading');
    import('./live')
      .then((m) => m.startLive())
      .then(() => setPhase('ready'))
      .catch((e: { status?: number; message?: string }) => {
        if (e.status === 401) setPhase('signin');
        else { setError(e.message ?? 'Could not load the desk'); setPhase('error'); }
      });
  };
  useEffect(() => {
    if (!LIVE) return;
    setUnauthorizedHandler(() => setPhase('signin'));
    start();
  }, []);
  if (MISCONFIGURED) return <p className="grid min-h-dvh place-items-center p-6 text-center text-sm text-critical" role="alert">This build has no server address (VITE_AKILI_API), so it cannot start. Rebuild it with the platform address.</p>;
  if (phase === 'signin') return <SignIn app="the Agent Desktop" onSignedIn={() => location.reload()} />;
  if (phase === 'loading') return <p className="grid min-h-dvh place-items-center text-sm text-muted" role="status">Loading your desk…</p>;
  if (phase === 'error') return <p className="grid min-h-dvh place-items-center text-sm text-critical" role="alert">{error}</p>;
  return <RouterProvider router={router} />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={350}>
        <Boot />
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  </StrictMode>,
);
