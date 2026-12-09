import type { LiveConversation } from '@akili/testing';
import { AgentStateBadge, Button, cn, Dialog, DialogContent, DialogFooter, Field, OccupancyMeter, Select, Textarea, toast } from '@akili/ui';
import { AlertOctagon, Check, Globe } from 'lucide-react';
import { useState } from 'react';
import { SUPERVISOR } from '../lib/constants';
import { ROUTABLE } from '../lib/derive';
import { useLive, type LiveAgent } from '../store/live';

function RadioCard({ checked, onSelect, title, desc, name }: { checked: boolean; onSelect: () => void; title: string; desc: string; name: string }) {
  return (
    <label className={cn('flex cursor-pointer gap-2.5 rounded-lg border px-3 py-2.5 transition-colors', checked ? 'border-primary bg-primary-soft' : 'border-border hover:bg-surface-2')}>
      <input type="radio" name={name} checked={checked} onChange={onSelect} className="mt-1 accent-[var(--primary)]" />
      <span>
        <span className="block text-sm font-medium text-fg">{title}</span>
        <span className="block text-xs text-muted">{desc}</span>
      </span>
    </label>
  );
}

export function PullBackDialog({ conv, open, onOpenChange }: { conv: LiveConversation; open: boolean; onOpenChange: (o: boolean) => void }) {
  const pullBack = useLive((s) => s.pullBack);
  const [target, setTarget] = useState<'queue' | 'me'>('queue');
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Pull this conversation back from the AI?" description={`${conv.customerName} · ${conv.aiAgent ?? 'AI agent'} stops replying immediately.`}>
        <div className="space-y-2" role="radiogroup" aria-label="Where should it go">
          <RadioCard
            name="pb"
            checked={target === 'queue'}
            onSelect={() => setTarget('queue')}
            title={`Route to ${conv.queue} with priority`}
            desc="Next available agent with the right skill and language. The full handover package goes with it."
          />
          <RadioCard name="pb" checked={target === 'me'} onSelect={() => setTarget('me')} title={`Take it myself (${SUPERVISOR.name})`} desc="Opens in your agent workspace; you become the owner." />
        </div>
        <p className="mt-3 text-xs text-muted">
          The customer sees a short transition message (“I’m bringing in a colleague…”). They are never asked to repeat themselves. The pull-back is recorded in the audit log with your name.
        </p>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              pullBack(conv.id, target);
              toast(target === 'me' ? `You now own ${conv.customerName}’s conversation` : `Pulled back from AI · routed to ${conv.queue}`, {
                tone: 'good',
                body: target === 'me' ? 'Open the Agent Desktop to reply.' : 'Priority boosted by 20. The customer has been told a person is joining.',
              });
              onOpenChange(false);
            }}
          >
            Pull back from AI
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ReassignDialog({ conv, agents, open, onOpenChange }: { conv: LiveConversation; agents: LiveAgent[]; open: boolean; onOpenChange: (o: boolean) => void }) {
  const reassign = useLive((s) => s.reassign);
  const [agentId, setAgentId] = useState('');
  const langPrefix = conv.language.split('-')[0];
  const candidates = agents
    .filter((a) => ROUTABLE.has(a.state) && a.id !== conv.agentId && a.orgIds.includes(conv.organizationId))
    .map((a) => ({ a, lang: a.languages.includes(langPrefix), free: 1 - a.capacityUsed }))
    .sort((x, y) => Number(y.lang) - Number(x.lang) || Number(x.a.occupancy >= 0.85) - Number(y.a.occupancy >= 0.85) || y.free - x.free);
  return (
    <Dialog open={open} onOpenChange={(o) => (onOpenChange(o), o || setAgentId(''))}>
      <DialogContent title={conv.agentName ? `Reassign from ${conv.agentName}` : 'Assign to an agent'} description={`${conv.customerName} · ${conv.queue} · needs ${conv.language}`}>
        <ul className="space-y-1.5" role="radiogroup" aria-label="Agent">
          {candidates.map(({ a, lang, free }) => {
            const alarm = a.occupancy >= 0.85;
            return (
              <li key={a.id}>
                <label className={cn('flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2', agentId === a.id ? 'border-primary bg-primary-soft' : 'border-border hover:bg-surface-2')}>
                  <input type="radio" name="agent" checked={agentId === a.id} onChange={() => setAgentId(a.id)} className="accent-[var(--primary)]" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-fg">{a.name}</span>
                    <span className="mt-0.5 flex items-center gap-3">
                      <AgentStateBadge state={a.state} />
                      <span className={cn('inline-flex items-center gap-1 text-xs', lang ? 'text-good' : 'text-muted')}>
                        {lang ? <Check className="size-3" aria-hidden /> : <Globe className="size-3" aria-hidden />}
                        {lang ? `Speaks ${langPrefix}` : `No ${langPrefix} skill`}
                      </span>
                    </span>
                  </span>
                  <span className="flex flex-col items-end gap-0.5">
                    <OccupancyMeter value={a.occupancy} width={40} />
                    <span className="text-[11px] text-muted tabular">{Math.round(free * 100)}% capacity free</span>
                  </span>
                </label>
                {alarm && agentId === a.id && (
                  <p className="mt-1 flex items-center gap-1 pl-1 text-xs text-critical">
                    <AlertOctagon className="size-3" aria-hidden /> {a.name.split(' ')[0]} is above the 85% occupancy alarm — consider someone else.
                  </p>
                )}
              </li>
            );
          })}
          {candidates.length === 0 && <li className="text-sm text-muted">No routable agents serve this organisation right now.</li>}
        </ul>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!agentId}
            onClick={() => {
              const to = agents.find((a) => a.id === agentId);
              reassign(conv.id, agentId);
              toast(`Reassigned to ${to?.name}`, { tone: 'good', body: 'The handover package and transcript move with it.' });
              onOpenChange(false);
              setAgentId('');
            }}
          >
            Reassign
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const QA_REASONS = ['AI accuracy', 'Handover quality', 'Compliance', 'Customer experience', 'Coaching opportunity'];

export function FlagQaDialog({ conv, open, onOpenChange }: { conv: LiveConversation; open: boolean; onOpenChange: (o: boolean) => void }) {
  const flagQa = useLive((s) => s.flagQa);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Flag for QA review" description="Adds this conversation to the QA sample with your note. Agents see the flag only after review.">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!reason) return;
            flagQa(conv.id, reason);
            toast('Flagged for QA', {
              tone: 'good',
              body: `${conv.customerName} · ${reason}`,
              undo: () => useLive.setState((s) => ({ conversations: s.conversations.map((c) => (c.id === conv.id ? { ...c, qaFlag: undefined } : c)) })),
            });
            onOpenChange(false);
            setReason('');
            setNote('');
          }}
        >
          <Field label="Category (required)" htmlFor="qa-reason">
            <Select id="qa-reason" value={reason} onChange={(e) => setReason(e.target.value)} required>
              <option value="" disabled>
                Choose a category…
              </option>
              {QA_REASONS.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </Select>
          </Field>
          <Field label="Note for the reviewer" htmlFor="qa-note" className="mt-3">
            <Textarea id="qa-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What should the reviewer look at?" />
          </Field>
          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={!reason}>
              Flag for QA
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
