import { CheckCircle2, Info, TriangleAlert, X } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { cn } from '../lib/cn';

type Toast = { id: number; title: string; body?: string; tone: 'info' | 'good' | 'warn'; undo?: () => void };
let toasts: Toast[] = [];
let seq = 0;
const subs = new Set<() => void>();
const emit = () => subs.forEach((s) => s());

export function toast(title: string, opts: { body?: string; tone?: Toast['tone']; undo?: () => void; ms?: number } = {}) {
  const t: Toast = { id: ++seq, title, body: opts.body, tone: opts.tone ?? 'info', undo: opts.undo };
  toasts = [...toasts.slice(-2), t];
  emit();
  setTimeout(() => dismiss(t.id), opts.ms ?? (opts.undo ? 5000 : 3500));
}
function dismiss(id: number) {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

/** Polite live region; at most three visible, never steals focus. */
export function Toaster() {
  const list = useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => toasts,
  );
  return (
    <div aria-live="polite" className="pointer-events-none fixed bottom-10 right-4 z-[70] flex w-80 flex-col gap-2">
      {list.map((t) => {
        const Icon = t.tone === 'good' ? CheckCircle2 : t.tone === 'warn' ? TriangleAlert : Info;
        return (
          <div key={t.id} className="pointer-events-auto flex items-start gap-2.5 rounded-lg border border-border bg-surface p-3 shadow-pop animate-slide-up">
            <Icon className={cn('mt-0.5 size-4 shrink-0', t.tone === 'good' ? 'text-good' : t.tone === 'warn' ? 'text-warn' : 'text-info')} />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium text-fg">{t.title}</div>
              {t.body && <div className="mt-0.5 text-xs text-muted">{t.body}</div>}
            </div>
            {t.undo && (
              <button
                className="cursor-pointer text-xs font-semibold text-primary hover:underline"
                onClick={() => {
                  t.undo?.();
                  dismiss(t.id);
                }}
              >
                Undo
              </button>
            )}
            <button className="cursor-pointer text-faint hover:text-fg" aria-label="Dismiss" onClick={() => dismiss(t.id)}>
              <X className="size-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
