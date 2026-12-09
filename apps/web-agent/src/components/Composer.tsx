import { cannedResponses, customerById, type CannedResponse, type Conversation } from '@akili/testing';
import { AiBadge, Badge, Button, Kbd, Segmented, Tooltip, cn, formatSpan, toast, useNow } from '@akili/ui';
import { AlertTriangle, FileText, Lock, Paperclip, Send, Sparkles, Clock, ShieldCheck, X, LayoutTemplate } from 'lucide-react';
import { api, LIVE } from '@akili/client';
import { useQuery } from '@tanstack/react-query';
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { useDesk } from '../store';

export type ComposerHandle = { insert: (text: string) => void };

const PROHIBITED: { re: RegExp; why: string }[] = [
  { re: /\bguarantee(d)?\b/i, why: 'Avoid guaranteeing an outcome — say what you will do and by when.' },
  { re: /\b(pin|cvv|password)\b/i, why: 'Never ask a customer for a PIN, CVV or password.' },
];

const WA_TEMPLATES = [
  { id: 'order_update', name: 'order_update', body: 'Hello {{1}}, here is an update on your order {{2}}: {{3}}' },
  { id: 'invoice_ready', name: 'invoice_ready', body: 'Hello {{1}}, your invoice for order {{2}} is ready. Reply to this message to receive it.' },
  { id: 'follow_up', name: 'follow_up', body: 'Hello {{1}}, we are following up on your request. Reply to continue the conversation.' },
];

export const Composer = forwardRef<ComposerHandle, { conv: Conversation }>(function Composer({ conv }, ref) {
  const now = useNow();
  const me = useDesk((s) => s.me);
  const draft = useDesk((s) => s.drafts[conv.id] ?? '');
  const setDraft = useDesk((s) => s.setDraft);
  const send = useDesk((s) => s.send);
  const popAt = useDesk((s) => s.popAt[conv.id]);
  const degradation = useDesk((s) => s.degradation);
  const [mode, setMode] = useState<'reply' | 'internal'>('reply');
  const [attach, setAttach] = useState<string[]>([]);
  const [pickerIdx, setPickerIdx] = useState(0);
  const [, force] = useState(0);
  const ta = useRef<HTMLTextAreaElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const cust = customerById(conv.customerId);

  // Email: pre-load the AI draft, visibly marked as AI-drafted and unsent.
  useEffect(() => {
    if (conv.aiDraft && !useDesk.getState().drafts[conv.id]) setDraft(conv.id, conv.aiDraft.text);
  }, [conv.id, conv.aiDraft, setDraft]);
  useEffect(() => setMode('reply'), [conv.id]);

  useEffect(() => {
    const onMode = (e: Event) => {
      setMode((e as CustomEvent).detail);
      ta.current?.focus();
    };
    const onSuggest = () => insert(conv.handover?.nextAction.text ? fill(cannedResponses[1].text) : fill(cannedResponses[0].text));
    const onInsert = (e: Event) => insert(fill((e as CustomEvent<string>).detail));
    document.addEventListener('akili:composer-mode', onMode);
    document.addEventListener('akili:insert-suggestion', onSuggest);
    document.addEventListener('akili:insert', onInsert);
    return () => {
      document.removeEventListener('akili:composer-mode', onMode);
      document.removeEventListener('akili:insert-suggestion', onSuggest);
      document.removeEventListener('akili:insert', onInsert);
    };
  });

  // Deliberate friction after a pop: read the summary before typing "how can I help?"
  const locked = popAt ? now - popAt < 800 : false;
  useEffect(() => {
    if (popAt && Date.now() - popAt < 800) {
      const t = setTimeout(() => force((n) => n + 1), 820);
      return () => clearTimeout(t);
    }
  }, [popAt]);

  const fill = (text: string) =>
    text.replace(/\{\{customer\.first_name\}\}/g, cust.name.split(' ')[0]).replace(/\{\{agent\.first_name\}\}/g, me.name.split(' ')[0]);

  const insert = (text: string) => {
    const cur = useDesk.getState().drafts[conv.id] ?? '';
    setDraft(conv.id, cur && !cur.startsWith('/') ? `${cur.trimEnd()}\n${text}` : text);
    requestAnimationFrame(() => {
      ta.current?.focus();
      const m = /\{\{[^}]+\}\}/.exec(ta.current?.value ?? '');
      if (m && ta.current) ta.current.setSelectionRange(m.index, m.index + m[0].length);
    });
  };
  useImperativeHandle(ref, () => ({ insert: (t: string) => insert(fill(t)) }));

  const slash = draft.startsWith('/') && !draft.includes('\n') ? draft.slice(1).toLowerCase() : null;
  const matches = useMemo(
    () => (slash === null ? [] : cannedResponses.filter((c) => c.shortcut.includes(slash) || c.title.toLowerCase().includes(slash))),
    [slash],
  );
  const pick = (c: CannedResponse) => {
    setDraft(conv.id, fill(c.text));
    requestAnimationFrame(() => {
      const m = /\{\{[^}]+\}\}/.exec(ta.current?.value ?? '');
      ta.current?.focus();
      if (m && ta.current) ta.current.setSelectionRange(m.index, m.index + m[0].length);
    });
  };

  const unfilled = (draft.match(/\{\{[^}]+\}\}/g) ?? []).length;
  const warnings = mode === 'reply' ? PROHIBITED.filter((p) => p.re.test(draft)) : [];
  const waClosed = conv.channel === 'whatsapp' && conv.whatsappWindowClosesAt !== undefined && conv.whatsappWindowClosesAt < now;
  const canSend = draft.trim().length > 0 && unfilled === 0 && !locked && slash === null;

  const doSend = () => {
    if (!canSend) {
      if (unfilled) toast('Fill the placeholders first', { tone: 'warn', body: `${unfilled} placeholder${unfilled > 1 ? 's are' : ' is'} still empty.` });
      return;
    }
    send(conv.id, draft, { internal: mode === 'internal' });
    if (mode === 'internal') setMode('reply');
    setAttach([]);
  };

  if (waClosed && mode === 'reply') {
    return <TemplatePicker conv={conv} onInternal={() => setMode('internal')} />;
  }

  const email = conv.channel === 'email';
  const isAiDraft = email && conv.aiDraft && draft === conv.aiDraft.text;

  return (
    <div className="shrink-0 border-t border-border bg-surface px-4 pb-3 pt-2">
      {email && conv.aiDraft && mode === 'reply' && (
        <div className="mb-2 flex items-start gap-2 rounded-lg border border-ai-border bg-ai-soft px-3 py-2 text-xs">
          <AiBadge label="AI draft · unsent" />
          <div className="min-w-0 flex-1 text-fg">
            Drafted by the AI {formatSpan(now - conv.aiDraft.createdAt)} ago. Every claim is cited — check them before sending. Your edits are measured to tune the AI.
            <div className="mt-1 flex flex-wrap gap-1">
              {conv.aiDraft.citations.map((c) => (
                <span key={c.articleId} className="inline-flex items-center gap-1 rounded border border-ai-border bg-surface px-1.5 py-0.5 text-[11px] text-ai">
                  <FileText className="size-3" />
                  {c.title} {c.anchor} · v{c.version}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
      <div className="mb-1.5 flex items-center gap-2">
        <Segmented
          label="Composer mode"
          size="xs"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'reply', label: email ? 'Reply to customer' : 'Reply' },
            {
              value: 'internal',
              label: (
                <span className="inline-flex items-center gap-1">
                  <Lock className="size-3" /> Internal note
                </span>
              ),
            },
          ]}
        />
        {email && mode === 'reply' && (
          <span className="truncate text-xs text-muted">
            To {cust.maskedEmail} · Re: {conv.subject}
          </span>
        )}
        <span className="ml-auto text-[11px] text-faint">
          <Kbd>/</Kbd> canned · <Kbd>Ctrl</Kbd>
          <Kbd>⇧</Kbd>
          <Kbd>S</Kbd> suggestion
        </span>
      </div>

      <div
        className={cn(
          'relative rounded-lg border transition-colors focus-within:ring-2',
          mode === 'internal' ? 'border-note-border bg-note-soft focus-within:ring-note/30' : 'border-border bg-surface focus-within:border-focus focus-within:ring-focus/20',
          isAiDraft && 'border-ai-border',
        )}
      >
        {mode === 'internal' && (
          <div className="flex items-center gap-1.5 border-b border-note-border px-3 py-1 text-[11px] font-semibold text-note">
            <Lock className="size-3" /> Internal note — only your team can see this
          </div>
        )}
        {slash !== null && (
          <div className="absolute bottom-full left-0 z-20 mb-1 w-96 overflow-hidden rounded-lg border border-border bg-surface shadow-pop" role="listbox" aria-label="Canned responses">
            <div className="border-b border-border px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-faint">Canned responses</div>
            {matches.length === 0 && <div className="px-3 py-2 text-xs text-muted">No match for “{slash}”</div>}
            {matches.map((c, i) => (
              <button
                key={c.id}
                role="option"
                aria-selected={i === pickerIdx}
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(c);
                }}
                className={cn('flex w-full cursor-pointer flex-col items-start px-3 py-2 text-left', i === pickerIdx ? 'bg-surface-2' : 'hover:bg-surface-2')}
              >
                <span className="flex w-full items-center gap-2 text-xs font-medium text-fg">
                  /{c.shortcut} <span className="text-muted">{c.title}</span>
                  <Badge className="ml-auto">{c.scope}</Badge>
                </span>
                <span className="mt-0.5 line-clamp-1 text-xs text-muted">{c.text}</span>
              </button>
            ))}
          </div>
        )}
        <textarea
          ref={ta}
          dir="auto"
          value={draft}
          disabled={locked}
          onChange={(e) => {
            setDraft(conv.id, e.target.value);
            setPickerIdx(0);
          }}
          onKeyDown={(e) => {
            if (slash !== null && matches.length) {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setPickerIdx((i) => (i + 1) % matches.length);
                return;
              }
              if (e.key === 'ArrowUp') {
                e.preventDefault();
                setPickerIdx((i) => (i - 1 + matches.length) % matches.length);
                return;
              }
              if (e.key === 'Enter' || e.key === 'Tab') {
                e.preventDefault();
                pick(matches[pickerIdx]);
                return;
              }
            }
            if (e.key === 'Escape' && slash !== null) setDraft(conv.id, '');
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              doSend();
            }
          }}
          rows={email ? 6 : 2}
          placeholder={locked ? 'Read the handover summary first…' : mode === 'internal' ? 'Write an internal note…' : email ? 'Write your reply…' : `Message ${cust.name.split(' ')[0]}…  (type / for canned responses)`}
          aria-label={mode === 'internal' ? 'Internal note' : 'Reply to customer'}
          className="block w-full resize-none bg-transparent px-3 py-2.5 text-[13.5px] leading-relaxed text-fg placeholder:text-faint focus:outline-none disabled:cursor-wait"
        />
        {(attach.length > 0 || unfilled > 0 || warnings.length > 0) && (
          <div className="flex flex-wrap items-center gap-1.5 px-3 pb-2">
            {attach.map((a) => (
              <span key={a} className="inline-flex items-center gap-1 rounded border border-border bg-surface-2 px-1.5 py-0.5 text-[11px]">
                <Paperclip className="size-3" /> {a}
                <button aria-label={`Remove ${a}`} className="cursor-pointer text-faint hover:text-fg" onClick={() => setAttach((l) => l.filter((x) => x !== a))}>
                  <X className="size-3" />
                </button>
              </span>
            ))}
            {unfilled > 0 && (
              <Badge tone="warn">
                <AlertTriangle /> {unfilled} placeholder{unfilled > 1 ? 's' : ''} to fill before sending
              </Badge>
            )}
            {warnings.map((w) => (
              <Badge key={w.why} tone="serious">
                <ShieldCheck /> {w.why}
              </Badge>
            ))}
          </div>
        )}
        <div className="flex items-center gap-1 border-t border-border/60 px-2 py-1.5">
          <input
            ref={file}
            type="file"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) setAttach((l) => [...l, f.name]);
              e.target.value = '';
            }}
          />
          <Tooltip content="Attach a file">
            <Button size="icon-sm" variant="ghost" aria-label="Attach a file" onClick={() => file.current?.click()}>
              <Paperclip />
            </Button>
          </Tooltip>
          <Tooltip content="Canned responses ( / )">
            <Button size="icon-sm" variant="ghost" aria-label="Canned responses" onClick={() => insert('/')}>
              <LayoutTemplate />
            </Button>
          </Tooltip>
          {degradation < 2 ? (
            <Button size="sm" variant="ai" onClick={() => document.dispatchEvent(new CustomEvent('akili:insert-suggestion'))}>
              <Sparkles /> Insert suggestion
            </Button>
          ) : (
            <span className="px-1 text-[11px] text-faint">Suggestions on request only (L{degradation})</span>
          )}
          <span className="ml-auto" />
          {degradation >= 4 && <span className="mr-2 text-[11px] font-medium text-warn">Offline — will queue and send on reconnect</span>}
          {email && mode === 'reply' && (
            <>
              <Button size="sm" variant="ghost" onClick={() => toast('Scheduled for 08:00 tomorrow', { body: 'Next business-hours slot for Mlima Insurance (SAST).' })}>
                <Clock /> Send later
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={!canSend}
                onClick={() => toast('Submitted for approval', { tone: 'good', body: 'Routed to the Mlima supervisor queue as an approval work item.' })}
              >
                Submit for approval
              </Button>
            </>
          )}
          <Button size="sm" variant={mode === 'internal' ? 'secondary' : 'primary'} disabled={!canSend} onClick={doSend} className={cn(mode === 'internal' && 'border-note-border text-note')}>
            {mode === 'internal' ? <Lock /> : <Send />}
            {mode === 'internal' ? 'Add note' : 'Send'}
            <Kbd className={cn(mode === 'reply' && 'border-white/30 bg-white/15 text-white')}>Ctrl ↵</Kbd>
          </Button>
        </div>
      </div>
    </div>
  );
});

interface LiveTemplate { name: string; language: string; body: string; category: string }

/** Live mode: the number's approved templates from the platform, with a field per {{n}} parameter. */
function LiveTemplatePicker({ conv, onInternal }: { conv: Conversation; onInternal: () => void }) {
  const send = useDesk((s) => s.send);
  const q = useQuery({
    queryKey: ['wa-templates', conv.channelConnectionId],
    enabled: !!conv.channelConnectionId,
    queryFn: () => api<{ items: LiveTemplate[] }>('GET', `/v1/channels/${conv.channelConnectionId}/templates`).then((r) => r.items),
  });
  const items = q.data ?? [];
  const [sel, setSel] = useState(0);
  const [params, setParams] = useState<Record<string, string>>({});
  const t = items[sel];
  const slots = t ? [...new Set([...t.body.matchAll(/\{\{(\d+)\}\}/g)].map((m) => m[1]!))].sort((a, b) => Number(a) - Number(b)) : [];
  const preview = t ? t.body.replace(/\{\{(\d+)\}\}/g, (_, n: string) => params[`${sel}:${n}`] || `{{${n}}}`) : '';
  const ready = !!t && slots.every((n) => (params[`${sel}:${n}`] ?? '').trim());
  return (
    <div className="border-t border-border bg-surface px-4 pb-3 pt-2.5">
      <div className="mb-2 flex items-start gap-2 rounded-lg border border-warn/30 bg-warn-soft px-3 py-2 text-xs text-warn">
        <Clock className="mt-px size-3.5 shrink-0" />
        <span>
          <b>The WhatsApp 24-hour window has closed.</b> Only templates approved by Meta can be sent until the customer replies.
        </span>
      </div>
      {q.isLoading ? (
        <p className="text-xs text-muted">Loading approved templates…</p>
      ) : !items.length ? (
        <p className="text-xs text-muted">This number has no approved templates. Ask an admin to add them, or leave an internal note.</p>
      ) : (
        <div className="flex items-start gap-3">
          <div className="w-56 space-y-1" role="radiogroup" aria-label="Approved templates">
            {items.map((x, i) => (
              <button
                key={`${x.name}:${x.language}`}
                role="radio"
                aria-checked={sel === i}
                onClick={() => setSel(i)}
                className={cn('flex w-full cursor-pointer items-center gap-2 rounded-md border px-2.5 py-1.5 text-left font-mono text-xs', sel === i ? 'border-primary bg-primary-soft text-primary-soft-fg' : 'border-border hover:bg-surface-2')}
              >
                {x.name} <span className="ml-auto text-faint">{x.language}</span>
              </button>
            ))}
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            {slots.map((n) => (
              <label key={n} className="flex items-center gap-2 text-xs text-muted">
                <span className="w-10 font-mono">{`{{${n}}}`}</span>
                <input
                  className="h-7 flex-1 rounded-md border border-border bg-surface px-2 text-[13px] text-fg"
                  value={params[`${sel}:${n}`] ?? ''}
                  onChange={(e) => setParams((p) => ({ ...p, [`${sel}:${n}`]: e.target.value }))}
                  aria-label={`Template parameter ${n}`}
                />
              </label>
            ))}
            <div className="rounded-lg border border-border bg-surface-2 p-3 text-[13px] text-fg">
              <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-faint">Preview</div>
              {preview}
            </div>
          </div>
        </div>
      )}
      <div className="mt-2 flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={onInternal}>
          <Lock /> Internal note instead
        </Button>
        <Button
          size="sm"
          variant="primary"
          disabled={!ready}
          onClick={() => t && send(conv.id, preview, { template: { name: t.name, language: t.language, params: slots.map((n) => params[`${sel}:${n}`]!.trim()) } })}
        >
          <Send /> Send template
        </Button>
      </div>
    </div>
  );
}

function TemplatePicker({ conv, onInternal }: { conv: Conversation; onInternal: () => void }) {
  if (LIVE) return <LiveTemplatePicker conv={conv} onInternal={onInternal} />;
  return <DemoTemplatePicker conv={conv} onInternal={onInternal} />;
}

function DemoTemplatePicker({ conv, onInternal }: { conv: Conversation; onInternal: () => void }) {
  const send = useDesk((s) => s.send);
  const cust = customerById(conv.customerId);
  const [sel, setSel] = useState(WA_TEMPLATES[1].id);
  const t = WA_TEMPLATES.find((x) => x.id === sel)!;
  const preview = t.body.replace('{{1}}', cust.name.split(' ')[0]).replace('{{2}}', 'BB-20517').replace('{{3}}', 'it has been dispatched');
  return (
    <div className="border-t border-border bg-surface px-4 pb-3 pt-2.5">
      <div className="mb-2 flex items-start gap-2 rounded-lg border border-warn/30 bg-warn-soft px-3 py-2 text-xs text-warn">
        <Clock className="mt-px size-3.5 shrink-0" />
        <span>
          <b>The WhatsApp 24-hour window has closed.</b> Free-text replies would be rejected by WhatsApp, so only pre-approved templates can be sent. When the customer replies, the window reopens.
        </span>
      </div>
      <div className="flex items-start gap-3">
        <div className="w-56 space-y-1" role="radiogroup" aria-label="Approved templates">
          {WA_TEMPLATES.map((x) => (
            <button
              key={x.id}
              role="radio"
              aria-checked={sel === x.id}
              onClick={() => setSel(x.id)}
              className={cn('flex w-full cursor-pointer items-center gap-2 rounded-md border px-2.5 py-1.5 text-left font-mono text-xs', sel === x.id ? 'border-primary bg-primary-soft text-primary-soft-fg' : 'border-border hover:bg-surface-2')}
            >
              {x.name}
            </button>
          ))}
        </div>
        <div className="min-w-0 flex-1 rounded-lg border border-border bg-surface-2 p-3 text-[13px] text-fg">
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-faint">Preview</div>
          {preview}
        </div>
      </div>
      <div className="mt-2 flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={onInternal}>
          <Lock /> Internal note instead
        </Button>
        <Button
          size="sm"
          variant="primary"
          onClick={() => {
            send(conv.id, preview, { template: true });
            toast('Template sent', { tone: 'good', body: `“${t.name}” sent via WhatsApp.` });
          }}
        >
          <Send /> Send template
        </Button>
      </div>
    </div>
  );
}
