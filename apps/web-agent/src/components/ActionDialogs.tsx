import { LIVE } from '@akili/client';
import { agents, customerById, queues } from '@akili/testing';
import { useNavigate } from '@tanstack/react-router';
import {
  AgentStateDot,
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  Field,
  Input,
  OccupancyMeter,
  Select,
  Textarea,
  agentStateMeta,
  cn,
  toast,
} from '@akili/ui';
import { Lock, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useDesk } from '../store';
import { useUi } from '../ui-store';

export function ActionDialogs() {
  const { dialog, dialogFor, close } = useUi();
  return (
    <>
      <BreakDialog open={dialog === 'break'} onClose={close} />
      <TransferDialog open={dialog === 'transfer'} id={dialogFor} onClose={close} />
      <ParkDialog open={dialog === 'park'} id={dialogFor} onClose={close} />
      <RejectDialog open={dialog === 'reject'} id={dialogFor} onClose={close} />
      <EscalateDialog open={dialog === 'escalate'} id={dialogFor} onClose={close} />
      <TicketDialog open={dialog === 'ticket'} id={dialogFor} onClose={close} />
      <StepUpDialog open={dialog === 'stepup'} target={dialogFor} onClose={close} />
    </>
  );
}

type P = { open: boolean; onClose: () => void; id?: string };

function BreakDialog({ open, onClose }: P) {
  const set = useDesk((s) => s.setAgentState);
  const [reason, setReason] = useState('break:Short break');
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title="Take a break" description="If you have active work, the change waits until it is finished.">
        <Field label="Reason">
          <Select value={reason} onChange={(e) => setReason(e.target.value)} autoFocus>
            <option value="break:Short break">Break · Short break</option>
            <option value="break:Comfort break">Break · Comfort break</option>
            <option value="lunch:Lunch">Lunch</option>
            <option value="meeting:Team huddle">Meeting · Team huddle</option>
            <option value="training:Product training">Training</option>
          </Select>
        </Field>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              const [s, r] = reason.split(':');
              set(s as 'break', r);
              const pending = useDesk.getState().pendingState;
              toast(pending ? 'Break queued' : 'State changed', { body: pending ? 'It starts when your active conversations are finished.' : r });
              onClose();
            }}
          >
            Confirm
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TransferDialog({ open, id, onClose }: P) {
  const conv = useDesk((s) => s.conversations.find((c) => c.id === id));
  const [target, setTarget] = useState<'queue' | 'agent'>('queue');
  const [to, setTo] = useState('');
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState('I’m transferring you to a colleague who specialises in this. They can see our whole conversation.');
  useEffect(() => {
    if (open) {
      setTo('');
      setNote('');
    }
  }, [open]);
  if (!conv) return null;
  const candidates = agents.filter((a) => a.id !== 'agt_thandi' && a.state !== 'offline');
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title="Transfer" description="The full conversation and handover context travel with it — the customer won’t repeat themselves.">
        <div className="mb-3 flex gap-1 rounded-md bg-surface-2 p-0.5" role="tablist">
          {(['queue', 'agent'] as const).map((t) => (
            <button key={t} role="tab" aria-selected={target === t} onClick={() => (setTarget(t), setTo(''))} className={cn('flex-1 cursor-pointer rounded py-1 text-xs font-medium', target === t ? 'bg-surface text-fg shadow-card' : 'text-muted')}>
              To a {t}
            </button>
          ))}
        </div>
        <div className="max-h-56 space-y-1 overflow-y-auto">
          {target === 'queue'
            ? queues
                .filter((q) => q.organizationId === conv.organizationId)
                .map((q) => (
                  <Choice key={q.id} selected={to === q.id} onClick={() => setTo(q.id)}>
                    <span className="flex-1 font-medium">{q.name}</span>
                    <span className="text-xs text-muted">
                      {q.waiting} waiting · {q.agentsAvailable} available
                    </span>
                  </Choice>
                ))
            : candidates.map((a) => (
                <Choice key={a.id} selected={to === a.id} onClick={() => setTo(a.id)} disabled={!agentStateMeta[a.state].routable}>
                  <AgentStateDot state={a.state} />
                  <span className="flex-1">
                    <span className="font-medium">{a.name}</span>
                    <span className="ml-1.5 text-xs text-muted">{a.languages.join(', ')}</span>
                  </span>
                  <OccupancyMeter value={a.occupancy} width={40} />
                </Choice>
              ))}
        </div>
        <Field label="Note for the receiving agent (internal)" className="mt-3">
          <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What should they know first?" />
        </Field>
        <Field label="Message the customer sees" hint="From the approved transition set" className="mt-3">
          <Select value={msg} onChange={(e) => setMsg(e.target.value)}>
            <option>I’m transferring you to a colleague who specialises in this. They can see our whole conversation.</option>
            <option>I’m bringing in a colleague who can authorise this. One moment, please.</option>
          </Select>
        </Field>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!to}
            onClick={() => {
              const name = target === 'queue' ? queues.find((q) => q.id === to)?.name : agents.find((a) => a.id === to)?.name;
              useDesk.getState().send(conv.id, msg);
              setTimeout(() => {
                useDesk.setState((s) => ({ conversations: s.conversations.filter((c) => c.id !== conv.id), activeId: s.conversations.find((c) => c.id !== conv.id && c.state === 'active')?.id ?? null }));
              }, 600);
              toast('Transferred', { tone: 'good', body: `To ${name}. Context and your note went with it.` });
              onClose();
            }}
          >
            Transfer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Choice({ selected, onClick, children, disabled }: { selected: boolean; onClick: () => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <button
      disabled={disabled}
      onClick={onClick}
      aria-pressed={selected}
      className={cn('flex w-full cursor-pointer items-center gap-2.5 rounded-md border px-3 py-2 text-left text-sm disabled:cursor-not-allowed disabled:opacity-45', selected ? 'border-primary bg-primary-soft' : 'border-border hover:bg-surface-2')}
    >
      {children}
    </button>
  );
}

function ParkDialog({ open, id, onClose }: P) {
  const park = useDesk((s) => s.park);
  const [reason, setReason] = useState('Awaiting third party');
  const [mins, setMins] = useState('60');
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title="Park this conversation" description="Parked work does not use your capacity and does not count as the customer waiting. A follow-up time is required.">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Reason">
            <Select value={reason} onChange={(e) => setReason(e.target.value)}>
              <option>Awaiting third party</option>
              <option>Awaiting internal team</option>
              <option>Awaiting customer documents</option>
            </Select>
          </Field>
          <Field label="Follow up in">
            <Select value={mins} onChange={(e) => setMins(e.target.value)}>
              <option value="30">30 minutes</option>
              <option value="60">1 hour</option>
              <option value="240">4 hours</option>
              <option value="1440">Tomorrow</option>
            </Select>
          </Field>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              if (id) park(id, reason, Number(mins) * 60_000);
              toast('Parked', { body: `Follow-up in ${Number(mins) >= 1440 ? '1 day' : `${mins} min`}.`, undo: () => id && useDesk.getState().unpark(id) });
              onClose();
            }}
          >
            Park
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RejectDialog({ open, id, onClose }: P) {
  const reject = useDesk((s) => s.reject);
  const [reason, setReason] = useState('Language not covered');
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title="Reject this offer" description="It goes to the next agent. Your reason is recorded.">
        <Field label="Reason">
          <Select value={reason} onChange={(e) => setReason(e.target.value)} autoFocus>
            <option>Language not covered</option>
            <option>At capacity</option>
            <option>Conflict of interest</option>
            <option>Technical problem</option>
          </Select>
        </Field>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              if (id) reject(id, reason);
              toast('Offer rejected', { body: `Re-offered to the next agent · ${reason}` });
              onClose();
            }}
          >
            Reject offer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EscalateDialog({ open, id, onClose }: P) {
  const [reason, setReason] = useState('Customer requests a manager');
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title="Escalate to your team leader" description="The conversation stays with you until it is reassigned.">
        <Field label="Why">
          <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              if (id) useDesk.getState().send(id, `Escalated to team leader: ${reason}`, { internal: true });
              toast('Escalated', { tone: 'good', body: 'Grace Achieng (team leader) has been notified.' });
              onClose();
            }}
          >
            Escalate
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TicketDialog({ open, id, onClose }: P) {
  const conv = useDesk((s) => s.conversations.find((c) => c.id === id));
  const create = useDesk((s) => s.createTicket);
  const nav = useNavigate();
  const [subject, setSubject] = useState('');
  const [priority, setPriority] = useState<'normal' | 'high' | 'urgent' | 'low'>('normal');
  useEffect(() => {
    if (conv) setSubject(conv.handover?.summary.wants ?? conv.subject ?? `Follow-up for ${customerById(conv.customerId).name}`);
  }, [conv]);
  if (!conv) return null;
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title="Create a ticket" description="Linked to this conversation. The SLA clock starts now.">
        <Field label="Subject">
          <Input value={subject} onChange={(e) => setSubject(e.target.value)} autoFocus />
        </Field>
        <Field label="Priority" className="mt-3">
          <Select value={priority} onChange={(e) => setPriority(e.target.value as typeof priority)}>
            <option value="low">Low</option>
            <option value="normal">Normal</option>
            <option value="high">High</option>
            <option value="urgent">Urgent</option>
          </Select>
        </Field>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!subject.trim()}
            onClick={() => {
              const t = create(conv.id, subject, priority);
              if (t) toast(`Ticket #${t.number} created`, { tone: 'good', body: 'Resolution SLA running.' });
              onClose();
              void nav;
            }}
          >
            Create ticket
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Step-up for a masked-field reveal: reason + re-authentication, 60 s expiry, audited. */
function StepUpDialog({ open, target, onClose }: { open: boolean; target?: string; onClose: () => void }) {
  const reveal = useDesk((s) => s.reveal);
  const [reason, setReason] = useState('');
  const [pin, setPin] = useState('');
  useEffect(() => {
    if (open) {
      setReason('');
      setPin('');
    }
  }, [open]);
  const isReveal = target?.startsWith('reveal:');
  const [, key1, key2, label] = (target ?? '').split(':');
  const fieldKey = `${key1}:${key2}`;

  if (!isReveal) {
    return (
      <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
        <DialogContent title="Step-up verification" description="The server sends the next challenge; you never see the expected answer.">
          <ol className="space-y-2 text-sm">
            {['Device trust — matched', 'One-time passcode to +234 ••• ••• 1847', 'Knowledge-based questions (answers hidden from you)'].map((s, i) => (
              <li key={s} className={cn('flex items-center gap-2 rounded-md border px-3 py-2', i === 0 ? 'border-good/30 bg-good-soft text-good' : 'border-border')}>
                <ShieldCheck className="size-4" /> {s}
              </li>
            ))}
          </ol>
          <DialogFooter>
            <Button variant="ghost" onClick={onClose}>
              Close
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                toast('Passcode sent', { body: 'To +234 ••• ••• 1847 · 1 of 3 attempts · you cannot change the destination' });
                onClose();
              }}
            >
              Send passcode
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={`Reveal ${label}`} description="Revealing personal data is audited. It hides again after 60 seconds.">
        <Field label="Reason (required)">
          <Select value={reason} onChange={(e) => setReason(e.target.value)} autoFocus>
            <option value="">Choose a reason…</option>
            <option>Customer asked to confirm details on file</option>
            <option>Contact-point verification</option>
            <option>Regulatory request</option>
          </Select>
        </Field>
        {LIVE ? (
          <Field label="Re-enter your password" className="mt-3">
            <Input type="password" autoComplete="current-password" value={pin} onChange={(e) => setPin(e.target.value)} />
          </Field>
        ) : (
          <Field label="Re-enter your PIN" hint="Demo: any 4 digits" className="mt-3">
            <Input type="password" inputMode="numeric" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} />
          </Field>
        )}
        <p className="mt-3 flex items-center gap-1.5 text-xs text-muted">
          <Lock className="size-3.5" /> Logged to the audit trail with your name, the reason and the time.
        </p>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!reason || (LIVE ? pin.length < 1 : pin.length < 4)}
            onClick={() => {
              reveal(fieldKey, reason, pin);
              if (!LIVE) toast(`${label} revealed for 60 s`, { body: 'Audit record written.' });
              onClose();
            }}
          >
            Reveal
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
