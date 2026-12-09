import type { Message } from '@akili/testing';
import { Badge, cn } from '@akili/ui';
import { clock24 } from '../lib/format';
import { ArrowRightLeft, BookOpen, Bot, FileText, Headset, Paperclip, ShieldCheck } from 'lucide-react';

function Confidence({ v }: { v: number }) {
  const low = v < 0.7;
  return (
    <span className={cn('tabular', low ? 'font-medium text-warn' : 'text-muted')} title="Turn-level confidence reported by the AI agent">
      {low && <span className="sr-only">Low </span>}conf {v.toFixed(2)}
    </span>
  );
}

function MessageRow({ m }: { m: Message }) {
  if (m.role === 'system') {
    if (m.kind === 'disclosure')
      return (
        <li className="flex justify-center">
          <span className="inline-flex max-w-[85%] items-start gap-1.5 rounded-full border border-border bg-surface-2 px-3 py-1 text-[11px] text-muted">
            <ShieldCheck className="mt-px size-3.5 shrink-0 text-good" aria-hidden />
            <span>
              <span className="font-semibold text-fg">AI disclosure delivered</span> · <span dir="auto">{m.text}</span>
            </span>
          </span>
        </li>
      );
    return (
      <li className="flex items-center gap-2 py-1 text-[11px] font-medium text-muted" role="separator" aria-label={m.text}>
        <span className="h-px flex-1 bg-border" aria-hidden />
        <ArrowRightLeft className="size-3.5 shrink-0 text-info" aria-hidden />
        <span className="max-w-[70%] text-center">{m.text}</span>
        <span className="tabular text-faint">{clock24(m.at)}</span>
        <span className="h-px flex-1 bg-border" aria-hidden />
      </li>
    );
  }
  const isCustomer = m.role === 'customer';
  const isAi = m.role === 'ai_agent';
  const isDraft = isAi && m.kind === 'note';
  return (
    <li className={cn('flex', isCustomer ? 'justify-start' : 'justify-end')}>
      <div className={cn('max-w-[78%] min-w-0', !isCustomer && 'items-end')}>
        <div className={cn('mb-1 flex flex-wrap items-center gap-1.5 text-[11px]', !isCustomer && 'justify-end')}>
          {isAi && (
            <>
              <Bot className="size-3.5 text-ai" aria-hidden />
              <span className="font-semibold text-ai">{m.author ?? 'AI agent'}</span>
              <Badge tone="ai" className="px-1 py-0 text-[10px]">
                AI
              </Badge>
              {m.confidence !== undefined && <Confidence v={m.confidence} />}
              {m.kind === 'transition' && <Badge tone="info">Handover message</Badge>}
              {isDraft && <Badge tone="note">Draft · not sent</Badge>}
            </>
          )}
          {m.role === 'human_agent' && (
            <>
              <Headset className="size-3.5 text-primary" aria-hidden />
              <span className="font-semibold text-fg">{m.author ?? 'Agent'}</span>
              <span className="text-muted">Agent</span>
              {m.status && <span className="text-faint">· {m.status}</span>}
            </>
          )}
          {isCustomer && <span className="font-semibold text-fg">{m.author ?? 'Customer'}</span>}
          <span className="tabular text-faint">{clock24(m.at)}</span>
        </div>
        <div
          dir="auto"
          className={cn(
            'whitespace-pre-line rounded-lg border px-3 py-2 text-[13px] leading-relaxed text-fg',
            isCustomer && 'rounded-tl-sm border-border bg-surface-2',
            isAi && !isDraft && 'rounded-tr-sm border-ai-border bg-ai-soft',
            isDraft && 'rounded-tr-sm border-dashed border-note-border bg-note-soft',
            m.role === 'human_agent' && 'rounded-tr-sm border-primary/25 bg-primary-soft',
          )}
        >
          {m.text}
        </div>
        {(m.citations?.length || m.attachments?.length) && (
          <div className={cn('mt-1 flex flex-wrap gap-1', !isCustomer && 'justify-end')}>
            {m.citations?.map((c) => (
              <Badge key={c.articleId + c.anchor} tone="outline" title="Knowledge citation">
                <BookOpen aria-hidden />
                {c.title} · v{c.version} {c.anchor}
              </Badge>
            ))}
            {m.attachments?.map((a) => (
              <Badge key={a.name} tone="outline">
                {a.name.endsWith('.pdf') ? <FileText aria-hidden /> : <Paperclip aria-hidden />}
                {a.name} · {a.size}
              </Badge>
            ))}
          </div>
        )}
      </div>
    </li>
  );
}

export function Transcript({ messages }: { messages: Message[] }) {
  return (
    <ol className="space-y-3" aria-label="Transcript" aria-live="polite" aria-relevant="additions">
      {messages.map((m) => (
        <MessageRow key={m.id} m={m} />
      ))}
    </ol>
  );
}
