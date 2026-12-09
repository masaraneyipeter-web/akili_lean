import { clockTime, cn, Menu, MenuContent, MenuItem, MenuTrigger } from '@akili/ui';
import { Bot, Check, FileText, MessageCircle, MoreVertical, Paperclip, SendHorizontal, ShieldCheck, Star, UserRound, X, Zap } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useChat, type Item } from './engine';

const BRAND = '#6a4ce2';

export function Launcher() {
  const { open, setOpen } = useChat();
  if (open) return null;
  return (
    <button
      onClick={() => setOpen(true)}
      aria-label="Open chat"
      className="fixed bottom-5 right-5 z-40 grid size-14 cursor-pointer place-items-center rounded-full text-white shadow-pop transition hover:scale-105"
      style={{ background: BRAND }}
    >
      <MessageCircle className="size-6" />
    </button>
  );
}

export function ChatPanel() {
  const { open, setOpen, items, aiTyping, agentTyping, stage, agentName, end, restart } = useChat();
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' });
  }, [items.length, aiTyping, agentTyping]);
  if (!open) return null;
  const human = stage === 'human';

  return (
    <section
      role="dialog"
      aria-label="Chat with Nyota"
      className="fixed bottom-5 right-5 z-50 flex h-[min(640px,calc(100vh-40px))] w-[380px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-pop animate-slide-up max-[480px]:inset-0 max-[480px]:h-auto max-[480px]:w-auto max-[480px]:max-w-none max-[480px]:rounded-none max-[480px]:border-0"
    >
      <header className="flex items-center gap-3 px-4 py-3 text-white" style={{ background: BRAND }}>
        <span className="relative grid size-9 place-items-center rounded-full bg-white/20">
          {human ? <UserRound className="size-5" /> : <Bot className="size-5" />}
          <span className="absolute -bottom-0.5 -right-0.5 size-3 rounded-full border-2 border-[#6a4ce2] bg-[#3ddc84]" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold">{human ? agentName?.replace(' (simulated)', '') : 'Nyota Help'}</div>
          <div className="truncate text-xs text-white/80">
            {human ? 'Nyota support team · a person' : stage === 'handover' ? 'Connecting you to a person…' : 'AI assistant · a person can join any time'}
          </div>
        </div>
        <Menu>
          <MenuTrigger className="grid size-8 cursor-pointer place-items-center rounded-full hover:bg-white/15" aria-label="Chat options">
            <MoreVertical className="size-4" />
          </MenuTrigger>
          <MenuContent align="end">
            <MenuItem onSelect={() => useChat.getState().say('I’d like to talk to a person')}>Talk to a person</MenuItem>
            <MenuItem onSelect={end}>End chat</MenuItem>
            <MenuItem onSelect={restart}>Start a new chat (demo)</MenuItem>
          </MenuContent>
        </Menu>
        <button onClick={() => setOpen(false)} className="grid size-8 cursor-pointer place-items-center rounded-full hover:bg-white/15" aria-label="Minimise chat">
          <X className="size-4" />
        </button>
      </header>

      <div ref={scroller} className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-bg px-3 py-4" role="log" aria-live="polite">
        {items.map((it, i) => (
          <Row key={i} it={it} prev={items[i - 1]} />
        ))}
        {(aiTyping || agentTyping) && (
          <div className="flex items-end gap-2">
            <Glyph ai={aiTyping} />
            <span className="inline-flex gap-1 rounded-2xl rounded-bl-md bg-surface px-3.5 py-3 shadow-card" aria-label={aiTyping ? 'Assistant is typing' : 'Agent is typing'}>
              {[0, 1, 2].map((d) => (
                <span key={d} className="size-1.5 animate-pulse-soft rounded-full bg-faint" style={{ animationDelay: `${d * 160}ms` }} />
              ))}
            </span>
          </div>
        )}
      </div>

      <Composer />
      <div className="border-t border-border bg-surface py-1.5 text-center text-[10px] text-faint">
        Powered by akili · <span className="text-ai">AI responses are labelled</span>
      </div>
    </section>
  );
}

function Glyph({ ai }: { ai: boolean }) {
  return ai ? (
    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-ai-soft text-ai ring-1 ring-ai-border" aria-hidden>
      <Bot className="size-4" />
    </span>
  ) : (
    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-[11px] font-semibold text-primary-fg" aria-hidden>
      T
    </span>
  );
}

function Row({ it, prev }: { it: Item; prev?: Item }) {
  const say = useChat((s) => s.say);
  const last = useChat((s) => s.items[s.items.length - 1] === it);

  if (it.kind === 'otp') return <OtpCard />;
  if (it.kind === 'queue')
    return (
      <div className="mx-auto w-[88%] rounded-xl border border-border bg-surface p-3 text-center text-xs text-muted shadow-card">
        <div className="font-semibold text-fg">You’re next in line</div>
        Estimated wait under 1 minute. You can keep typing — your messages will be passed on.
      </div>
    );
  if (it.kind === 'tip') return <TipCard />;
  if (it.kind === 'csat') return <Csat />;
  if (it.kind === 'tool')
    return (
      <div className={cn('ml-9 flex items-start gap-2 rounded-xl border px-3 py-2 text-xs', it.t.sideEffect ? 'border-[#f18a59]/40 bg-serious-soft' : 'border-border bg-surface')}>
        {it.t.sideEffect ? <Zap className="mt-0.5 size-3.5 shrink-0 text-serious" /> : <Check className="mt-0.5 size-3.5 shrink-0 text-good" />}
        <span>
          <span className="font-semibold text-fg">{it.t.label}</span>
          <span className="block text-muted">{it.t.detail}</span>
        </span>
      </div>
    );

  const m = it.m;
  if (m.role === 'system') {
    return (
      <div className={cn('mx-auto flex max-w-[92%] items-start gap-2 rounded-xl px-3 py-2 text-xs', m.kind === 'disclosure' ? 'border border-ai-border bg-ai-soft text-fg' : 'text-center text-muted')}>
        {m.kind === 'disclosure' && <ShieldCheck className="mt-px size-3.5 shrink-0 text-ai" />}
        <span>{m.text}</span>
      </div>
    );
  }
  const mine = m.role === 'customer';
  const ai = m.role === 'ai_agent';
  const grouped = prev?.kind === 'msg' && prev.m.role === m.role;
  return (
    <div className={cn('flex flex-col', mine ? 'items-end' : 'items-start', grouped && '-mt-2')}>
      {!mine && !grouped && (
        <div className="mb-1 ml-9 flex items-center gap-1.5 text-[11px] text-muted">
          <span className="font-medium text-fg">{ai ? 'Nyota assistant' : m.author}</span>
          {ai ? (
            <span className="rounded bg-ai-soft px-1 text-[10px] font-semibold text-ai ring-1 ring-ai-border">AI</span>
          ) : (
            <span className="rounded bg-primary-soft px-1 text-[10px] font-semibold text-primary-soft-fg">Team</span>
          )}
        </div>
      )}
      <div className={cn('flex max-w-full items-end gap-2', mine && 'flex-row-reverse')}>
        {!mine && (grouped ? <span className="w-7 shrink-0" /> : <Glyph ai={ai} />)}
        <div
          dir="auto"
          className={cn(
            'max-w-[260px] whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-[13.5px] leading-relaxed shadow-card',
            mine ? 'rounded-br-md text-white' : ai ? 'rounded-bl-md bg-surface text-fg ring-1 ring-ai-border' : 'rounded-bl-md bg-primary-soft text-fg',
          )}
          style={mine ? { background: BRAND } : undefined}
        >
          {m.text}
          {m.attachments?.map((a) => (
            <div key={a.name} className="mt-1 flex items-center gap-1 text-xs opacity-90">
              <Paperclip className="size-3" /> {a.name}
            </div>
          ))}
          {m.citations && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {m.citations.map((c) => (
                <a key={c.articleId} href="#" onClick={(e) => e.preventDefault()} className="inline-flex items-center gap-1 rounded-md bg-ai-soft px-1.5 py-0.5 text-[11px] text-ai hover:underline">
                  <FileText className="size-3" /> {c.title}
                </a>
              ))}
            </div>
          )}
        </div>
      </div>
      <span className={cn('mt-0.5 text-[10px] text-faint', mine ? 'mr-1' : 'ml-9')}>{clockTime(m.at)}</span>
      {last && m.quickReplies && (
        <div className="ml-9 mt-2 flex flex-wrap gap-1.5">
          {m.quickReplies.map((q) => (
            <button
              key={q}
              onClick={() => say(q)}
              className="cursor-pointer rounded-full border bg-surface px-3 py-1.5 text-xs font-medium hover:text-white"
              style={{ borderColor: BRAND, color: BRAND }}
              onMouseEnter={(e) => ((e.currentTarget.style.background = BRAND), (e.currentTarget.style.color = 'white'))}
              onMouseLeave={(e) => ((e.currentTarget.style.background = ''), (e.currentTarget.style.color = BRAND))}
            >
              {q}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function OtpCard() {
  const submit = useChat((s) => s.submitOtp);
  const [code, setCode] = useState('');
  return (
    <form
      className="ml-9 rounded-xl border border-border bg-surface p-3 shadow-card"
      onSubmit={(e) => {
        e.preventDefault();
        if (code.length === 6) submit(code);
      }}
    >
      <label htmlFor="otp" className="text-xs font-semibold text-fg">
        Enter the code sent to +234 ••• ••• 1847
      </label>
      <div className="mt-2 flex gap-2">
        <input
          id="otp"
          autoFocus
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          className="h-9 w-full rounded-lg border border-border bg-surface px-3 text-center font-mono text-base tracking-[0.4em] text-fg focus:border-focus focus:outline-none"
          placeholder="••••••"
        />
        <button type="submit" disabled={code.length !== 6} className="h-9 cursor-pointer rounded-lg px-3 text-sm font-semibold text-white disabled:opacity-40" style={{ background: BRAND }}>
          Verify
        </button>
      </div>
      <p className="mt-1.5 text-[11px] text-faint">Demo: any 6 digits work.</p>
    </form>
  );
}

function TipCard() {
  const simulate = useChat((s) => s.simulateAgent);
  return (
    <div className="mx-auto w-[92%] rounded-xl border border-dashed border-ai-border bg-ai-soft p-3 text-xs text-fg">
      <b>Demo tip:</b> this chat is waiting in the Agent Desktop as an offer. Open it in another tab of this browser and press <b>Accept</b> — or let us simulate the agent.
      <button onClick={simulate} className="mt-2 block cursor-pointer font-semibold text-ai hover:underline">
        Simulate an agent instead →
      </button>
    </div>
  );
}

function Csat() {
  const { rating, rate, restart } = useChat();
  return (
    <div className="mx-auto w-[92%] rounded-xl border border-border bg-surface p-3 text-center shadow-card">
      <div className="text-xs font-semibold text-fg">{rating ? 'Thank you for your feedback' : 'How did we do?'}</div>
      <div className="mt-2 flex justify-center gap-1" role="radiogroup" aria-label="Rate this chat">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} onClick={() => rate(n)} className="cursor-pointer p-0.5">
            <Star className={cn('size-6', rating && n <= rating ? 'fill-[#fbb315] text-[#fbb315]' : 'text-border-strong')} />
          </button>
        ))}
      </div>
      <button onClick={restart} className="mt-2 cursor-pointer text-xs font-medium text-ai hover:underline">
        Start a new chat
      </button>
    </div>
  );
}

function Composer() {
  const { say, stage } = useChat();
  const [text, setText] = useState('');
  const [file, setFile] = useState<{ name: string; size: string } | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  const ended = stage === 'ended';
  const submit = () => {
    if (!text.trim() && !file) return;
    say(text.trim() || '(attachment)', file ? [file] : undefined);
    setText('');
    setFile(null);
  };
  return (
    <div className="border-t border-border bg-surface p-2.5">
      {stage !== 'human' && stage !== 'handover' && !ended && (
        <button
          onClick={() => say('I’d like to talk to a person')}
          className="mb-2 inline-flex cursor-pointer items-center gap-1 rounded-full border border-border px-2.5 py-1 text-[11px] font-medium text-muted hover:text-fg"
        >
          <UserRound className="size-3" /> Talk to a person
        </button>
      )}
      {file && (
        <div className="mb-2 flex items-center gap-1.5 text-xs text-muted">
          <Paperclip className="size-3" /> {file.name} <span className="text-faint">{file.size}</span>
          <button className="cursor-pointer text-faint hover:text-fg" onClick={() => setFile(null)} aria-label="Remove attachment">
            <X className="size-3" />
          </button>
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="flex items-center gap-1.5"
      >
        <input
          ref={ref}
          type="file"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) setFile({ name: f.name, size: `${Math.max(1, Math.round(f.size / 1024))} KB` });
            e.target.value = '';
          }}
        />
        <button type="button" disabled={ended} onClick={() => ref.current?.click()} className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-full text-muted hover:bg-surface-2 disabled:opacity-40" aria-label="Attach a file">
          <Paperclip className="size-4" />
        </button>
        <input
          value={text}
          disabled={ended}
          onChange={(e) => setText(e.target.value)}
          placeholder={ended ? 'Chat ended' : 'Type a message…'}
          aria-label="Message"
          className="h-9 min-w-0 flex-1 rounded-full border border-border bg-bg px-3.5 text-sm text-fg placeholder:text-faint focus:border-focus focus:outline-none"
        />
        <button type="submit" disabled={ended || (!text.trim() && !file)} className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-full text-white disabled:opacity-40" style={{ background: BRAND }} aria-label="Send">
          <SendHorizontal className="size-4" />
        </button>
      </form>
    </div>
  );
}
