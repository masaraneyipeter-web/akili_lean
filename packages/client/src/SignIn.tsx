import { Button, Input, Label } from '@akili/ui';
import { useState, type FormEvent } from 'react';
import { acceptInvite, ApiError, signIn } from './api';

const inviteToken = () => (typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('invite'));

/** The sign-in screen shared by the staff apps (live mode only). An invitation link (?invite=) shows the set-password step instead. */
export function SignIn({ app, onSignedIn }: { app: string; onSignedIn: () => void }) {
  const [invite] = useState(inviteToken);
  if (invite) return <AcceptInvite app={app} token={invite} onSignedIn={onSignedIn} />;
  return <PasswordSignIn app={app} onSignedIn={onSignedIn} />;
}

function AcceptInvite({ app, token, onSignedIn }: { app: string; token: string; onSignedIn: () => void }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password !== confirm) return setError('The two passwords do not match.');
    setBusy(true);
    setError(null);
    try {
      await acceptInvite(token, password);
      history.replaceState(null, '', location.pathname); // the token works once; keep it out of history
      onSignedIn();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not finish setting up your account. Try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="grid min-h-dvh place-items-center bg-bg p-6 text-fg">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-xl border border-border bg-surface p-6 shadow-sm" aria-describedby={error ? 'invite-error' : 'invite-hint'}>
        <div>
          <p className="text-xs font-semibold tracking-wide text-muted uppercase">AKILI</p>
          <h1 className="text-xl font-semibold">Set up your account</h1>
          <p id="invite-hint" className="mt-1 text-sm text-muted">Choose a password for {app}. Use at least 12 characters.</p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="new-password">New password</Label>
          <Input id="new-password" type="password" autoComplete="new-password" minLength={12} required value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="confirm-password">Repeat the password</Label>
          <Input id="confirm-password" type="password" autoComplete="new-password" minLength={12} required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </div>
        {error && <p id="invite-error" role="alert" className="text-sm text-critical">{error}</p>}
        <Button type="submit" className="w-full" disabled={busy}>{busy ? 'Setting up…' : 'Set password and sign in'}</Button>
      </form>
    </main>
  );
}

function PasswordSignIn({ app, onSignedIn }: { app: string; onSignedIn: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [needCode, setNeedCode] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await signIn(email.trim(), password, needCode ? code.trim() : undefined);
      onSignedIn();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'mfa_required') setNeedCode(true);
      else setError(err instanceof ApiError ? err.message : 'Sign-in failed. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="grid min-h-dvh place-items-center bg-bg p-6 text-fg">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-xl border border-border bg-surface p-6 shadow-sm" aria-describedby={error ? 'signin-error' : undefined}>
        <div>
          <p className="text-xs font-semibold tracking-wide text-muted uppercase">AKILI</p>
          <h1 className="text-xl font-semibold">Sign in to {app}</h1>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="email">Work email</Label>
          <Input id="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <Input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {needCode && (
          <div className="space-y-1.5">
            <Label htmlFor="code">6-digit code from your authenticator app</Label>
            <Input id="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" required value={code} onChange={(e) => setCode(e.target.value)} autoFocus />
          </div>
        )}
        {error && <p id="signin-error" role="alert" className="text-sm text-critical">{error}</p>}
        <Button type="submit" className="w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</Button>
      </form>
    </main>
  );
}
