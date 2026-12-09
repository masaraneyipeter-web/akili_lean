import type { HandoverTrigger } from '@akili/testing';
import { Badge, Card, Switch, cn } from '@akili/ui';
import { Handshake, Lock, LockKeyhole, SlidersHorizontal, Zap } from 'lucide-react';
import { NumberInput } from '../components/form';
import { Page } from '../components/page';
import { VersionBar, useVersioned } from '../components/versioning';

const confBadge = (c: HandoverTrigger['configurability']) =>
  c === 'locked' ? (
    <Badge tone="critical">
      <Lock aria-hidden />
      Not configurable
    </Badge>
  ) : c === 'partial' ? (
    <Badge tone="warn">
      <LockKeyhole aria-hidden />
      Partly configurable
    </Badge>
  ) : (
    <Badge tone="good">
      <SlidersHorizontal aria-hidden />
      Configurable
    </Badge>
  );

export function HandoverPage() {
  const { form, patch, dirty, reset } = useVersioned('handover', 'hp_tenant');
  if (!form) return null;
  const set = (n: number, p: Partial<HandoverTrigger>) => patch({ triggers: form.triggers.map((t) => (t.n === n ? { ...t, ...p } : t)) });
  return (
    <Page title="Handover triggers" description="When the AI hands a conversation to a person. Sixteen triggers, evaluated in a fixed order; guardrail and explicit-request checks run before any response is generated.">
      <VersionBar kind="handover" id="hp_tenant" form={form} dirty={dirty} onReset={reset} />
      <Card className="mb-4 p-4">
        <div className="flex items-start gap-3">
          <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-critical-soft text-critical">
            <Lock className="size-4" aria-hidden />
          </span>
          <div className="min-w-0">
            <div className="text-[13px] font-semibold text-fg">Four triggers can never be switched off</div>
            <p className="mt-0.5 text-xs text-muted">These protect customers and are part of the AI behaviour contract. They apply to every tenant, organisation and channel; only the guardrail detector’s sensitivity can be tuned.</p>
            <ul className="mt-2 grid gap-1.5 md:grid-cols-2">
              {[1, 2, 3, 6].map((n) => {
                const t = form.triggers.find((x) => x.n === n)!;
                return (
                  <li key={n} className="flex items-start gap-2 text-xs">
                    <span className="mt-px inline-flex size-5 shrink-0 items-center justify-center rounded bg-surface-2 text-[11px] font-semibold text-fg">{n}</span>
                    <span>
                      <span className="font-medium text-fg">{t.name}.</span> <span className="text-muted">{t.lockReason}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </Card>
      <Card>
        <ol className="divide-y divide-border">
          {form.triggers.map((t) => {
            const canToggle = t.configurability === 'full';
            return (
              <li key={t.n} className={cn('grid gap-3 px-4 py-3.5 lg:grid-cols-[minmax(0,1fr)_minmax(0,320px)]', !t.enabled && 'bg-surface-2/50')}>
                <div className="flex min-w-0 gap-3">
                  <span className={cn('mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-md text-xs font-semibold', t.configurability === 'locked' ? 'bg-critical-soft text-critical' : 'bg-surface-2 text-fg')}>{t.n}</span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[13px] font-semibold text-fg">{t.name}</span>
                      {confBadge(t.configurability)}
                      <Badge tone={t.timing === 'Pre-emptive' ? 'serious' : 'outline'}>
                        {t.timing === 'Pre-emptive' && <Zap aria-hidden />}
                        {t.timing}
                      </Badge>
                    </div>
                    <div className="mt-0.5 text-xs text-muted">
                      <span className="text-fg">{t.threshold}</span> · {t.source}
                    </div>
                    {t.lockReason && (
                      <div className="mt-1.5 flex items-start gap-1.5 text-xs text-muted">
                        <Lock className="mt-0.5 size-3 shrink-0 text-fg" aria-hidden />
                        {t.lockReason}
                      </div>
                    )}
                    {t.scope && !t.lockReason && <div className="mt-1 text-xs text-faint">Scope: {t.scope}</div>}
                  </div>
                </div>
                <div className="flex flex-col items-start gap-2 lg:items-end">
                  <div className="flex items-center gap-3">
                    <span className="text-xs tabular text-muted">{t.fires30d.toLocaleString()} handovers · 30 d</span>
                    {canToggle ? (
                      <Switch aria-label={`${t.name} enabled`} checked={t.enabled} onCheckedChange={(v) => set(t.n, { enabled: v })} />
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-fg" title="Always on">
                        <Lock className="size-3" aria-hidden />
                        Always on
                      </span>
                    )}
                  </div>
                  {t.params.length > 0 && (
                    <div className="flex flex-wrap justify-end gap-x-4 gap-y-1.5">
                      {t.params.map((p) => (
                        <label key={p.key} className="flex items-center gap-1.5 text-xs text-muted">
                          {p.label}
                          {p.key === 'sensitivity' ? (
                            <select
                              aria-label={p.label}
                              className="h-7 rounded-md border border-border bg-surface px-1.5 text-xs text-fg"
                              value={p.value}
                              disabled={!t.enabled}
                              onChange={(e) => set(t.n, { params: t.params.map((x) => (x.key === p.key ? { ...x, value: Number(e.target.value) } : x)) })}
                            >
                              <option value={1}>Low</option>
                              <option value={2}>Standard</option>
                              <option value={3}>High</option>
                            </select>
                          ) : (
                            <NumberInput label={p.label} value={p.value} min={p.min} max={p.max} step={p.step} suffix={p.unit} onChange={(v) => set(t.n, { params: t.params.map((x) => (x.key === p.key ? { ...x, value: v } : x)) })} />
                          )}
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </Card>
      <p className="mt-3 flex items-center gap-1.5 text-xs text-muted">
        <Handshake className="size-3.5" aria-hidden />
        Every trigger emits <code className="font-mono">akili.ai.handover.requested</code> with a reason code; firing rates per reason are reported in AI operations.
      </p>
    </Page>
  );
}
