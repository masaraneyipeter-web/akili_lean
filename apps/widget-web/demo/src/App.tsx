import { AppSwitcher, ThemeToggle } from '@akili/ui';
import { ArrowRight, CreditCard, FlaskConical, Repeat, ShieldCheck, Smartphone, Wallet } from 'lucide-react';
import { ChatPanel, Launcher } from './ChatPanel';
import { useChat } from './engine';

/**
 * A fictional customer website ("Nyota Pay Help") hosting the DEMO chat surface.
 * ADR-016: not shippable, no Shadow DOM, no offline queue, no size budget.
 */
export function App() {
  const setOpen = useChat((s) => s.setOpen);
  return (
    <div className="min-h-full bg-[#f7f5ff] text-fg dark:bg-bg">
      <div className="flex items-center justify-center gap-2 border-b border-dashed border-ai-border bg-ai-soft px-4 py-1.5 text-center text-xs text-ai">
        <FlaskConical className="size-3.5 shrink-0" />
        <span>
          <b>Demo chat surface — not the production widget (ADR-016).</b> The page around it is a fictional customer site. Open the Agent Desktop in another tab to take the handover.
        </span>
        <span className="ml-2 inline-flex items-center">
          <AppSwitcher current="widget" />
          <ThemeToggle />
        </span>
      </div>

      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-5">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-xl bg-[#6a4ce2] text-white">
            <Wallet className="size-5" />
          </span>
          <span className="text-lg font-bold tracking-tight">
            Nyota<span className="text-[#6a4ce2]">Pay</span> <span className="font-medium text-muted">Help</span>
          </span>
        </div>
        <nav className="hidden items-center gap-6 text-sm text-muted md:flex">
          <span>Wallet</span>
          <span>Cards</span>
          <span>Transfers</span>
          <span className="rounded-full bg-surface px-3 py-1.5 font-medium text-fg shadow-card">Signed in as Amina O.</span>
        </nav>
      </header>

      <main className="mx-auto max-w-5xl px-6 pb-24">
        <section className="rounded-3xl bg-gradient-to-br from-[#6a4ce2] to-[#4b2fbf] px-8 py-12 text-white shadow-pop">
          <h1 className="max-w-xl text-3xl font-bold tracking-tight md:text-4xl">How can we help, Amina?</h1>
          <p className="mt-2 max-w-lg text-white/80">Answers in seconds from our assistant, 24/7 — and a real person whenever you want one.</p>
          <button
            onClick={() => setOpen(true)}
            className="mt-6 inline-flex cursor-pointer items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-[#4b2fbf] shadow-card hover:bg-white/90"
          >
            Chat with us <ArrowRight className="size-4" />
          </button>
        </section>

        <section className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { Icon: CreditCard, t: 'A payment I don’t recognise', d: 'Freeze your card and dispute a debit' },
            { Icon: Repeat, t: 'Transfers', d: 'Why a transfer is taking longer' },
            { Icon: Smartphone, t: 'App & login', d: 'OTP, PIN and device changes' },
            { Icon: ShieldCheck, t: 'Security', d: 'Keeping your wallet safe' },
          ].map(({ Icon, t, d }) => (
            <button
              key={t}
              onClick={() => {
                setOpen(true);
                if (t.startsWith('A payment')) setTimeout(() => useChat.getState().say(t), 300);
              }}
              className="cursor-pointer rounded-2xl border border-border bg-surface p-5 text-left shadow-card transition hover:-translate-y-0.5 hover:shadow-pop"
            >
              <Icon className="size-5 text-[#6a4ce2]" />
              <div className="mt-3 font-semibold text-fg">{t}</div>
              <div className="mt-1 text-sm text-muted">{d}</div>
            </button>
          ))}
        </section>

        <section className="mt-10 rounded-2xl border border-border bg-surface p-6 shadow-card">
          <h2 className="font-semibold text-fg">Try this demo script</h2>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-muted">
            <li>Open the chat and tap “A payment I don’t recognise”.</li>
            <li>Enter any 6 digits as the code — the AI verifies you and looks up the debit (read-only).</li>
            <li>Say yes to freezing the card — a reversible action, shown as done.</li>
            <li>Ask for your money back. Refunds need a person, so the AI hands over with the full context.</li>
            <li>In the Agent Desktop tab, accept the offer and reply — it appears here.</li>
          </ol>
        </section>
      </main>

      <ChatPanel />
      <Launcher />
    </div>
  );
}
