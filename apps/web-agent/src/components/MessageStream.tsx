import type { Conversation, Message } from '@akili/testing';
import { Badge, Tooltip, clockTime, cn } from '@akili/ui';
import { ArrowRightLeft, Bot, Check, CheckCheck, Clock3, FileText, Lock, Paperclip, ShieldCheck } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useDesk } from '../store';
import { useUi } from '../ui-store';

/** The forensic layer: full transcript, AI turns marked with glyph, colour and confidence. */
export function MessageStream({ conv }: { conv: Conversation }) {
  const typing = useDesk((s) => s.typing[conv.id]);
  const ref = useRef<HTMLDivElement>(null);
  const count = conv.messages.length;
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [count, conv.id, typing]);

  return (
    <div ref={ref} className="min-h-[96px] flex-1 overflow-y-auto px-5 py-4" aria-live="polite" aria-relevant="additions" role="log" aria-label="Conversation">
      <ol className="mx-auto flex max-w-3xl flex-col gap-2.5">
        {conv.messages.map((m, i) => (
          <MessageRow key={m.id} m={m} prev={conv.messages[i - 1]} email={conv.channel === 'email'} />
        ))}
        {typing && (
          <li className="flex items-center gap-2 text-xs text-muted">
            <span className="inline-flex gap-1 rounded-2xl rounded-bl-sm bg-surface-2 px-3 py-2.5" aria-label="Customer is typing">
              {[0, 1, 2].map((i) => (
                <span key={i} className="size-1.5 animate-pulse-soft rounded-full bg-faint" style={{ animationDelay: `${i * 160}ms` }} />
              ))}
            </span>
          </li>
        )}
      </ol>
    </div>
  );
}

function MessageRow({ m, prev, email }: { m: Message; prev?: Message; email: boolean }) {
  const searchKb = useUi((s) => s.searchKb);
  if (m.role === 'system') {
    const Icon = m.kind === 'disclosure' ? ShieldCheck : m.kind === 'handover_marker' ? ArrowRightLeft : null;
    return (
      <li className="my-1 flex items-center gap-3 text-[11px] text-muted" dir="auto">
        <span className="h-px flex-1 bg-border" />
        <span className={cn('inline-flex max-w-[80%] items-center gap-1.5 text-center', m.kind === 'handover_marker' && 'font-semibold text-ai')}>
          {Icon && <Icon className="size-3.5 shrink-0" />}
          {m.kind === 'disclosure' && <span className="font-semibold">AI disclosure delivered:</span>}
          <span>{m.text}</span>
          <span className="text-faint">{clockTime(m.at)}</span>
        </span>
        <span className="h-px flex-1 bg-border" />
      </li>
    );
  }

  if (m.internal) {
    return (
      <li className="rounded-lg border border-note-border bg-note-soft px-3 py-2 text-[13px]">
        <div className="mb-0.5 flex items-center gap-1.5 text-[11px] font-semibold text-note">
          <Lock className="size-3" /> Internal note · {m.author} · {clockTime(m.at)} · not visible to the customer
        </div>
        <div className="whitespace-pre-wrap text-fg" dir="auto">
          {m.text}
        </div>
      </li>
    );
  }

  const customer = m.role === 'customer';
  const ai = m.role === 'ai_agent';
  const grouped = prev && prev.role === m.role && !prev.internal && m.at - prev.at < 120_000;
  const lowConf = ai && m.confidence !== undefined && m.confidence < 0.7;

  if (email) {
    return (
      <li className={cn('rounded-lg border bg-surface', ai ? 'border-ai-border' : 'border-border')}>
        <div className="flex items-center gap-2 border-b border-border px-3 py-2 text-xs">
          <span className="font-semibold text-fg">{m.author ?? (customer ? 'Customer' : 'You')}</span>
          <span className="text-muted">{customer ? 'wrote' : 'replied'}</span>
          <span className="ml-auto text-faint">{clockTime(m.at)}</span>
        </div>
        <div className="whitespace-pre-wrap px-3 py-2.5 text-[13px] leading-relaxed text-fg" dir="auto">
          {m.text}
        </div>
        {m.attachments && <Attachments list={m.attachments} />}
      </li>
    );
  }

  return (
    <li className={cn('flex flex-col', customer ? 'items-start' : 'items-end', grouped ? '-mt-1.5' : '')}>
      {!grouped && (
        <div className={cn('mb-0.5 flex items-center gap-1.5 px-1 text-[11px] text-muted', !customer && 'flex-row-reverse')}>
          {ai && <Bot className="size-3.5 text-ai" aria-hidden />}
          <span className={cn('font-medium', ai ? 'text-ai' : 'text-fg')}>{m.author ?? (customer ? 'Customer' : 'Agent')}</span>
          {ai && <span className="sr-only">(AI agent)</span>}
          <span className="text-faint">{clockTime(m.at)}</span>
          {ai && m.confidence !== undefined && (
            <Tooltip content={`Model ${m.model ?? '—'} · prompt ${m.promptVersion ?? '—'} · confidence ${m.confidence.toFixed(2)}`}>
              <span>
                <Badge tone={lowConf ? 'warn' : 'outline'} className="px-1 py-0 text-[10px]">
                  conf {m.confidence.toFixed(2)}
                </Badge>
              </span>
            </Tooltip>
          )}
          {m.kind === 'transition' && <Badge tone="ai" className="px-1 py-0 text-[10px]">transition message</Badge>}
          {m.kind === 'template' && <Badge tone="info" className="px-1 py-0 text-[10px]">template</Badge>}
        </div>
      )}
      <div
        dir="auto"
        className={cn(
          'max-w-[78%] whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-[13.5px] leading-relaxed',
          customer && 'rounded-tl-md bg-surface-2 text-fg',
          ai && 'rounded-tr-md border border-ai-border bg-ai-soft text-fg',
          m.role === 'human_agent' && 'rounded-tr-md bg-primary text-primary-fg',
          lowConf && 'border-dashed',
        )}
      >
        {m.text}
        {m.citations && m.citations.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1">
            {m.citations.map((c) => (
              <button
                key={c.articleId + c.anchor}
                onClick={() => searchKb(c.title)}
                className="inline-flex cursor-pointer items-center gap-1 rounded border border-ai-border bg-surface px-1.5 py-0.5 text-[11px] text-ai hover:underline"
              >
                <FileText className="size-3" />
                {c.title} {c.anchor}
              </button>
            ))}
          </div>
        )}
      </div>
      {m.role === 'human_agent' && m.status && (
        <span className="mt-0.5 inline-flex items-center gap-1 px-1 text-[10px] text-faint">
          {m.status === 'failed' ? (
            <span className="text-critical" title={m.deliveryError}>
              Not delivered{m.deliveryError ? ` — ${m.deliveryError}` : ''}
            </span>
          ) : m.status === 'sending' ? (
            <>
              <Clock3 className="size-3" /> queued
            </>
          ) : m.status === 'read' ? (
            <>
              <CheckCheck className="size-3 text-info" /> read
            </>
          ) : m.status === 'delivered' ? (
            <>
              <CheckCheck className="size-3" /> delivered
            </>
          ) : (
            <>
              <Check className="size-3" /> sent
            </>
          )}
        </span>
      )}
    </li>
  );
}

function Attachments({ list }: { list: { name: string; size: string }[] }) {
  return (
    <div className="flex flex-wrap gap-2 border-t border-border px-3 py-2">
      {list.map((a) => (
        <span key={a.name} className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface-2 px-2 py-1 text-xs text-fg">
          <Paperclip className="size-3.5 text-muted" />
          {a.name} <span className="text-faint">{a.size}</span>
        </span>
      ))}
    </div>
  );
}
