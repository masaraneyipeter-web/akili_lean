import { Button, Dialog, DialogContent, DialogFooter, Field, Input, toast } from '@akili/ui';
import qrcode from 'qrcode-generator';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ApiError, confirmMfa, getMe, LIVE, signOut, startMfa } from './api';

/** The otpauth link as a QR code, drawn as SVG cells: no inline markup, so the staff CSP holds. */
function QrCode({ value, label }: { value: string; label: string }) {
  const { n, path } = useMemo(() => {
    const q = qrcode(0, 'M');
    q.addData(value);
    q.make();
    const count = q.getModuleCount();
    let d = '';
    for (let r = 0; r < count; r++) for (let c = 0; c < count; c++) if (q.isDark(r, c)) d += `M${c + 4} ${r + 4}h1v1h-1z`;
    return { n: count + 8, path: d };
  }, [value]);
  return (
    <svg viewBox={`0 0 ${n} ${n}`} role="img" aria-label={label} className="size-44 rounded-md bg-white" shapeRendering="crispEdges">
      <path d={path} fill="#000" />
    </svg>
  );
}

/**
 * Turns on two-factor sign-in for the signed-in person: scan the code (or type the key) into an authenticator
 * app, then enter the first 6-digit code. Once on, only an admin can reset it.
 */
export function TwoFactorDialog({ open, onOpenChange, onEnabled }: { open: boolean; onOpenChange: (o: boolean) => void; onEnabled?: () => void }) {
  const [setup, setSetup] = useState<{ secret: string; otpauthUrl: string } | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) { setSetup(null); setCode(''); setError(null); return; }
    let live = true;
    startMfa().then((s) => live && setSetup(s)).catch((e) => live && setError(e instanceof ApiError ? e.message : 'Could not start set-up. Try again.'));
    return () => { live = false; };
  }, [open]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await confirmMfa(code.trim());
      onEnabled?.();
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not check that code. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const key = setup?.secret.replace(/(.{4})/g, '$1 ').trim();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Turn on two-factor sign-in" description="You will need a code from your phone each time you sign in.">
        {!setup && !error && <p className="text-sm text-muted">Preparing…</p>}
        {setup && (
          <form onSubmit={submit} className="space-y-4" aria-describedby={error ? 'mfa-error' : undefined}>
            <ol className="list-decimal space-y-1 pl-5 text-sm">
              <li>Open an authenticator app on your phone, such as Google Authenticator or Microsoft Authenticator.</li>
              <li>Scan this code, or add an account and type the key below.</li>
              <li>Enter the 6-digit code the app shows.</li>
            </ol>
            <div className="flex flex-wrap items-center gap-4">
              <QrCode value={setup.otpauthUrl} label="QR code for your authenticator app" />
              <div className="min-w-0 text-sm">
                <p className="text-xs font-medium text-muted">Key</p>
                <p className="font-mono break-all select-all">{key}</p>
              </div>
            </div>
            <Field label="6-digit code">
              <Input inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
            </Field>
            {error && <p id="mfa-error" role="alert" className="text-sm text-critical">{error}</p>}
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button type="submit" variant="primary" disabled={busy || code.length !== 6}>{busy ? 'Checking…' : 'Turn on'}</Button>
            </DialogFooter>
          </form>
        )}
        {!setup && error && <p role="alert" className="text-sm text-critical">{error}</p>}
      </DialogContent>
    </Dialog>
  );
}

/**
 * Account security for a staff app's menu: whether two-factor is on, and the dialog to turn it on.
 * Render `dialog` outside the menu so it survives the menu closing.
 */
export function useAccountSecurity() {
  const [mfaEnabled, setMfaEnabled] = useState<boolean | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (LIVE) getMe().then((m) => setMfaEnabled(!!m.user.mfaEnabled)).catch(() => {});
  }, []);
  const dialog = (
    <TwoFactorDialog open={open} onOpenChange={setOpen}
      onEnabled={() => { setMfaEnabled(true); toast('Two-factor sign-in is on', { tone: 'good' }); }} />
  );
  return { live: LIVE, mfaEnabled, openTwoFactor: () => setOpen(true), dialog, signOut: () => signOut().then(() => location.reload()) };
}
