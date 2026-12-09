import { LIVE } from '@akili/client';
import type { AgentState } from '@akili/testing';
import { Button, cn, Dialog, DialogContent, DialogFooter, Field, Select, Textarea, toast } from '@akili/ui';
import { Info, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { useLive, type LiveAgent } from '../store/live';

const REASONS: Record<'coaching' | 'offline_forced', string[]> = {
  coaching: ['Live coaching session', 'Quality follow-up', 'Wellbeing check-in', 'New process walkthrough'],
  offline_forced: ['Connection unstable', 'Wellbeing — mandatory break', 'End of shift overrun', 'Security event'],
};

export function SetStateDialog({ agent, onClose }: { agent: LiveAgent | null; onClose: () => void }) {
  const setAgentState = useLive((s) => s.setAgentState);
  const [state, setState] = useState<'coaching' | 'offline_forced'>('coaching');
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const active = agent?.active.length ?? 0;

  const submit = () => {
    if (!agent || !reason) return;
    const prev = { state: agent.state, since: agent.stateSince, reason: agent.stateReason };
    const res = setAgentState(agent.id, state as AgentState, note ? `${reason} — ${note}` : reason);
    toast(res === 'deferred' ? `Coaching queued for ${agent.name}` : `${agent.name} set to ${state === 'coaching' ? 'Coaching' : LIVE ? 'Offline' : 'Offline (forced)'}`, {
      tone: 'good',
      body: res === 'deferred' ? `Applies when their ${active} active conversation${active === 1 ? '' : 's'} finish. Reason: ${reason}` : `Reason recorded: ${reason}`,
      undo: LIVE
        ? undefined
        : res === 'applied' && state === 'coaching'
          ? () => useLive.setState((s) => ({ agents: s.agents.map((a) => (a.id === agent.id ? { ...a, state: prev.state, stateSince: prev.since, stateReason: prev.reason } : a)) }))
          : res === 'deferred'
            ? () => useLive.setState((s) => ({ agents: s.agents.map((a) => (a.id === agent.id ? { ...a, pending: undefined } : a)) }))
            : undefined,
    });
    onClose();
  };

  return (
    <Dialog
      open={!!agent}
      onOpenChange={(o) => {
        if (!o) {
          onClose();
          setReason('');
          setNote('');
          setState('coaching');
        }
      }}
    >
      {agent && (
        <DialogContent title={`Set state · ${agent.name}`} description="Supervisor-initiated changes are recorded with your name and the reason.">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <fieldset>
              <legend className="mb-1.5 text-xs font-medium text-muted">New state</legend>
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="New state">
                {(
                  [
                    ['coaching', 'Coaching', LIVE ? 'Not routable. Applies now.' : 'Not routable. Deferred until active work ends.'],
                    ['offline_forced', 'Offline (forced)', LIVE ? 'Not routable. Applies now.' : 'Not routable. Active work returns to queue.'],
                  ] as const
                ).map(([v, label, desc]) => (
                  <label
                    key={v}
                    className={cn(
                      'flex cursor-pointer flex-col gap-0.5 rounded-lg border px-3 py-2.5 transition-colors',
                      state === v ? 'border-primary bg-primary-soft' : 'border-border hover:bg-surface-2',
                    )}
                  >
                    <span className="flex items-center gap-2 text-sm font-medium text-fg">
                      <input
                        type="radio"
                        name="state"
                        value={v}
                        checked={state === v}
                        onChange={() => {
                          setState(v);
                          setReason('');
                        }}
                        className="accent-[var(--primary)]"
                      />
                      {label}
                    </span>
                    <span className="pl-5 text-xs text-muted">{desc}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <Field label="Reason (required)" htmlFor="state-reason" className="mt-4">
              <Select id="state-reason" value={reason} onChange={(e) => setReason(e.target.value)} required aria-required="true">
                <option value="" disabled>
                  Choose a reason…
                </option>
                {REASONS[state].map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </Select>
            </Field>
            <Field label="Note for the audit log (optional)" htmlFor="state-note" className="mt-3">
              <Textarea id="state-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Follow-up on yesterday’s disputes QA review" />
            </Field>

            {active > 0 && (
              <div className={cn('mt-4 flex gap-2 rounded-md px-3 py-2 text-xs', state === 'offline_forced' ? 'bg-warn-soft text-warn' : 'bg-info-soft text-info')}>
                {state === 'offline_forced' ? <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden /> : <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />}
                <span>
                  {agent.name.split(' ')[0]} has {active} active conversation{active === 1 ? '' : 's'}.{' '}
                  {LIVE
                    ? 'The change applies now. Their open conversations stay assigned to them; no new work will be offered.'
                    : state === 'offline_forced'
                      ? 'They will be returned to their queues with a priority boost, and customers will not be told to start again.'
                      : 'Coaching will start as soon as they finish; no new work will be offered meanwhile.'}
                </span>
              </div>
            )}

            <DialogFooter>
              <Button variant="ghost" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" variant={state === 'offline_forced' ? 'danger' : 'primary'} disabled={!reason}>
                {state === 'offline_forced' ? 'Force offline' : 'Set coaching'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      )}
    </Dialog>
  );
}

const TEMPLATES = ['Can you take a short break after this conversation?', 'I’m watching this one — ping me if you need help.', 'Please pick up Nyota · Cards next; it is behind on SLA.'];

export function MessageAgentDialog({ agent, onClose }: { agent: LiveAgent | null; onClose: () => void }) {
  const [text, setText] = useState('');
  return (
    <Dialog
      open={!!agent}
      onOpenChange={(o) => {
        if (!o) {
          onClose();
          setText('');
        }
      }}
    >
      {agent && (
        <DialogContent title={`Message ${agent.name}`} description="Appears in the agent’s desktop notification tray. Customers never see it.">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!text.trim()) return;
              toast(`Message sent to ${agent.name}`, { tone: 'good', body: text.length > 80 ? `${text.slice(0, 80)}…` : text });
              setText('');
              onClose();
            }}
          >
            <div className="mb-3 flex flex-wrap gap-1.5">
              {TEMPLATES.map((t) => (
                <button key={t} type="button" onClick={() => setText(t)} className="cursor-pointer rounded-full border border-border px-2.5 py-1 text-xs text-muted hover:bg-surface-2 hover:text-fg">
                  {t}
                </button>
              ))}
            </div>
            <Field label="Message" htmlFor="agent-msg">
              <Textarea id="agent-msg" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a short note…" autoFocus />
            </Field>
            <DialogFooter>
              <Button variant="ghost" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={!text.trim()}>
                Send
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      )}
    </Dialog>
  );
}
