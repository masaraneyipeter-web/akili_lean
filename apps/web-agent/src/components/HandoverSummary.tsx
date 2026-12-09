import type { Conversation, HandoverPackage } from '@akili/testing';
import {
  AiBadge,
  Badge,
  Button,
  Kbd,
  SentimentTrend,
  Tooltip,
  clockTime,
  cn,
  formatSpan,
  pct,
  timeAgo,
  useNow,
} from '@akili/ui';
import {
  AlertTriangle,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  CircleSlash,
  History,
  KeyRound,
  Lightbulb,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useDesk } from '../store';

/**
 * The Handover Context Package, rendered for ten-second absorption
 * (Part VIII §8.5.3). Four layers, fixed slot order, no prose paragraphs,
 * negative information explicit, side effects unmissable.
 */
export function HandoverSummary({ conv, onUseNextAction }: { conv: Conversation; onUseNextAction: (text: string) => void }) {
  const p = conv.handover!;
  const open = useDesk((s) => s.handoverOpen[conv.id] ?? false);
  const toggle = useDesk((s) => s.toggleHandover);
  const reviewed = useDesk((s) => s.handoverReviewed[conv.id]);
  const markReviewed = useDesk((s) => s.markReviewed);
  const [drill, setDrill] = useState(false);
  const openedAt = useRef(Date.now());
  useEffect(() => {
    if (open) openedAt.current = Date.now();
  }, [open]);

  const sideEffects = p.tools.filter((t) => t.sideEffect);
  const blocked = p.tools.filter((t) => t.blockedReason);

  if (!open) {
    return (
      <button
        onClick={() => toggle(conv.id, true)}
        className="flex w-full cursor-pointer items-center gap-2 border-b border-ai-border bg-ai-soft/50 px-4 py-2 text-left text-xs hover:bg-ai-soft"
        aria-expanded={false}
      >
        <AiBadge label="Handover" />
        <span className="min-w-0 flex-1 truncate text-fg">
          <b>Wants:</b> {p.summary.wants} · <b>Outstanding:</b> {p.summary.outstanding[0]}
        </span>
        {reviewed && (
          <span className="inline-flex items-center gap-1 text-good">
            <Check className="size-3" /> reviewed
          </span>
        )}
        <ChevronDown className="size-4 text-muted" />
      </button>
    );
  }

  return (
    <section aria-label="Handover summary" className="max-h-[40vh] shrink-0 overflow-y-auto border-b border-ai-border bg-gradient-to-b from-ai-soft/70 to-surface">
      {/* Layer 1 — Glance (0–2 s) */}
      <div className="flex items-start gap-3 px-4 pt-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <AiBadge label={`AI → you · ${clockTime(p.generatedAt)}`} />
            <Badge tone={p.preEmptive ? 'serious' : 'outline'}>{p.preEmptive ? 'Pre-emptive' : 'End of turn'}</Badge>
            <code className="text-[11px] text-faint">{p.reasonCode}</code>
            <Tooltip content={`Package ${p.version} · ${p.hash} · generator ${p.promptVersion}`}>
              <span className={cn('inline-flex items-center gap-1 text-[11px]', p.completeness === 1 ? 'text-good' : 'text-warn')}>
                <Check className="size-3" />
                {p.completeness === 1 ? 'Complete context' : `Partial context ${pct(p.completeness)}`}
              </span>
            </Tooltip>
          </div>
          <p className="mt-1.5 text-[13px] font-medium leading-snug text-fg">
            <span className="text-muted">Why the AI stopped: </span>
            {p.reasonText}
          </p>
        </div>
        <Button
          size="icon-sm"
          variant="ghost"
          onClick={() => {
            markReviewed(conv.id);
            toggle(conv.id, false);
          }}
          aria-label="Collapse handover summary"
          title="Collapse (Ctrl+Shift+H)"
        >
          <ChevronUp />
        </Button>
      </div>

      {(sideEffects.length > 0 || blocked.length > 0) && (
        <div className="mx-4 mt-2 space-y-1">
          {sideEffects.map((t) => (
            <div key={t.id} className="flex items-center gap-2 rounded-md border border-serious/30 bg-serious-soft px-2.5 py-1.5 text-xs text-serious" role="alert">
              <Zap className="size-3.5 shrink-0" />
              <b>Already done by AI:</b> {t.result} <span className="opacity-80">({t.tool} · {clockTime(t.at)})</span> — don’t repeat it.
            </div>
          ))}
        </div>
      )}

      {/* Layer 2 — Scan (2–6 s): five slots, fixed order */}
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-4 px-4 pb-3 pt-2.5">
        <dl className="grid grid-cols-[92px_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[13px] leading-snug">
          <Slot label="Wants">{p.summary.wants}</Slot>
          <Slot label="Established">
            <ul className="space-y-0.5">
              {p.summary.established.map((e) => (
                <li key={e.fact} className="flex gap-1.5">
                  <Check className="mt-0.5 size-3.5 shrink-0 text-good" aria-hidden />
                  <span>
                    {e.fact} <span className="text-xs text-faint">· {e.provenance}</span>
                  </span>
                </li>
              ))}
            </ul>
          </Slot>
          <Slot label="Attempted">{p.summary.attempted.join(' · ')}</Slot>
          <Slot label="Failed">
            {p.summary.failed.map((f) => (
              <span key={f} className="flex gap-1.5 text-critical">
                <CircleSlash className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                {f}
              </span>
            ))}
          </Slot>
          <Slot label="Outstanding">
            <span className="font-medium">{p.summary.outstanding.join(' · ')}</span>
          </Slot>
        </dl>
        <div className="flex w-56 flex-col gap-2">
          <div className="rounded-lg border border-border bg-surface p-2.5">
            <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-faint">Sentiment trajectory</div>
            <SentimentTrend series={p.sentiment} width={140} height={28} />
            {p.sentimentInflections?.map((i) => (
              <div key={i.index} className="mt-1 text-[11px] text-muted">
                ↘ Turn {i.index + 1}: {i.note}
              </div>
            ))}
          </div>
          <div className="rounded-lg border border-primary/25 bg-primary-soft/60 p-2.5">
            <div className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-primary-soft-fg">
              <Lightbulb className="size-3" /> Suggested next action
            </div>
            <p className="text-xs font-medium leading-snug text-fg">{p.nextAction.text}</p>
            <p className="mt-1 text-[11px] text-muted">
              {p.nextAction.basis} · confidence {p.nextAction.confidence.toFixed(2)}
            </p>
            <Button size="xs" variant="secondary" className="mt-2" onClick={() => onUseNextAction(p.nextAction.text)}>
              Draft a reply from this
            </Button>
          </div>
        </div>
      </div>

      {/* Layer 3 — Drill (6–10 s): expand in place, no navigation */}
      <div className="border-t border-border/70">
        <button
          onClick={() => {
            setDrill((d) => !d);
            markReviewed(conv.id);
          }}
          aria-expanded={drill}
          className="flex w-full cursor-pointer items-center gap-2 px-4 py-1.5 text-xs font-medium text-muted hover:text-fg"
        >
          {drill ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
          Details — {p.tools.length} tool calls · {p.knowledgeOffered.length} articles offered · auth · prior escalations
          <span className="ml-auto flex items-center gap-1 text-faint">
            <Kbd>Ctrl</Kbd>
            <Kbd>⇧</Kbd>
            <Kbd>H</Kbd>
          </span>
        </button>
        {drill && <Drill p={p} />}
      </div>
    </section>
  );
}

function Slot({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="pt-px text-[11px] font-semibold uppercase tracking-wide text-faint">{label}</dt>
      <dd className="text-fg">{children}</dd>
    </>
  );
}

function Drill({ p }: { p: HandoverPackage }) {
  const now = useNow();
  return (
    <div className="grid grid-cols-2 gap-3 px-4 pb-3 text-xs animate-fade-in">
      <div className="col-span-2 rounded-lg border border-border bg-surface">
        <div className="flex items-center gap-1.5 border-b border-border px-3 py-1.5 font-semibold text-fg">
          <Wrench className="size-3.5 text-muted" /> Tool call ledger
        </div>
        <table className="w-full">
          <tbody>
            {p.tools.map((t) => (
              <tr key={t.id} className={cn('border-b border-border last:border-0', t.sideEffect && 'bg-serious-soft/60')}>
                <td className="px-3 py-1.5 font-mono text-[11px] text-fg">{t.tool}</td>
                <td className="px-1">
                  <Badge tone={t.tier >= 3 ? 'serious' : 'outline'}>Tier {t.tier}</Badge>
                </td>
                <td className="px-2 text-muted">{Object.entries(t.params).map(([k, v]) => `${k}=${v}`).join(', ')}</td>
                <td className="px-2">
                  {t.blockedReason ? (
                    <span className="inline-flex items-center gap-1 text-critical">
                      <X className="size-3" /> {t.blockedReason}
                    </span>
                  ) : (
                    <span className="text-fg">{t.result}</span>
                  )}
                </td>
                <td className="px-2 text-right whitespace-nowrap">
                  {t.sideEffect ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-serious">
                      <AlertTriangle className="size-3" /> side effect
                    </span>
                  ) : (
                    <span className="text-faint">no side effect</span>
                  )}
                </td>
                <td className="px-3 text-right tabular text-faint">{t.latencyMs ? `${t.latencyMs} ms` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Box icon={<BookOpen />} title="Knowledge already offered">
        {p.knowledgeOffered.map((k) => (
          <div key={k.title} className="flex items-center justify-between gap-2">
            <span className="truncate">
              {k.title} <span className="text-faint">v{k.version}</span>
            </span>
            {k.alreadyTried ? <Badge tone="warn">customer tried it</Badge> : <Badge>offered</Badge>}
          </div>
        ))}
      </Box>
      <Box icon={<KeyRound />} title="Authentication">
        <div>
          <b className="text-good">{p.auth.level === 'verified' ? 'Verified' : p.auth.level}</b> by {p.auth.method}
          {p.auth.at && ` at ${clockTime(p.auth.at)}`}
        </div>
        {p.auth.expiresAt && <div className="text-muted">Expires in {formatSpan(p.auth.expiresAt - now)} · do not re-verify</div>}
        {p.auth.stepUpNeeded && <div className="text-muted">Step-up: {p.auth.stepUpNeeded}</div>}
      </Box>
      <Box icon={<Lightbulb />} title="Intents & language">
        {p.intents.map((i) => (
          <div key={i.name} className="flex justify-between">
            <span className={cn(i.primary && 'font-medium text-fg')}>{i.name}</span>
            <span className="tabular text-muted">{i.confidence.toFixed(2)}</span>
          </div>
        ))}
        <div className="mt-1 text-muted">
          {p.language.detected}
          {p.language.dialect && ` · ${p.language.dialect}`} · {p.language.tier} {p.language.modality} · {p.language.translation ? 'translated' : 'no translation'}
        </div>
      </Box>
      <Box icon={<History />} title="Prior escalations">
        {p.priorEscalations.length === 0 ? (
          <span className="text-muted">None for this customer</span>
        ) : (
          p.priorEscalations.map((e) => (
            <div key={e.at}>
              {timeAgo(e.at)} · {e.reason} → {e.outcome}
              {e.sameIntent ? <Badge tone="warn" className="ml-1">same intent</Badge> : <span className="text-faint"> · different intent</span>}
            </div>
          ))
        )}
      </Box>
    </div>
  );
}

function Box({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-border bg-surface p-2.5">
      <div className="mb-1 flex items-center gap-1.5 font-semibold text-fg [&_svg]:size-3.5 [&_svg]:text-muted">
        {icon}
        {title}
      </div>
      <div className="space-y-0.5 text-muted [&_b]:text-fg">{children}</div>
    </div>
  );
}
