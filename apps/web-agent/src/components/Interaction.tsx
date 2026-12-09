import { customerById, orgById, type Conversation } from '@akili/testing';
import { Link } from '@tanstack/react-router';
import {
  Avatar,
  Badge,
  Button,
  ChannelIcon,
  Empty,
  LanguageBadge,
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
  OrgBadge,
  Tooltip,
  VerificationBadge,
  channelMeta,
  toast,
} from '@akili/ui';
import { ArrowRightLeft, CheckCircle2, Crown, Flag, Inbox, MoreHorizontal, PanelRight, ParkingSquare, ShieldAlert, Ticket, TriangleAlert, WifiOff } from 'lucide-react';
import { useRef } from 'react';
import { degradationMeta, useDesk } from '../store';
import { useUi } from '../ui-store';
import { Composer, type ComposerHandle } from './Composer';
import { HandoverSummary } from './HandoverSummary';
import { MessageStream } from './MessageStream';

export function Interaction({ conv, onOpenContext }: { conv: Conversation | undefined; onOpenContext: () => void }) {
  const composer = useRef<ComposerHandle>(null);
  const degradation = useDesk((s) => s.degradation);

  if (!conv) {
    return (
      <div className="flex min-w-0 flex-1 items-center justify-center bg-bg">
        <Empty icon={<Inbox />} title="No interaction selected">
          Pick a conversation from your work list, or accept an offer. Press <b>?</b> for keyboard shortcuts.
        </Empty>
      </div>
    );
  }

  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-bg" aria-label="Active interaction">
      <InteractionHeader conv={conv} onOpenContext={onOpenContext} />
      {degradation > 0 && (
        <div className={`flex items-center gap-2 border-b px-4 py-1.5 text-xs ${degradation >= 4 ? 'border-critical/30 bg-critical-soft text-critical' : 'border-warn/30 bg-warn-soft text-warn'}`} role="status">
          <WifiOff className="size-3.5" />
          <b>L{degradation} {degradationMeta[degradation].name}:</b> {degradationMeta[degradation].reason}. Paused: {degradationMeta[degradation].shed}.
        </div>
      )}
      {conv.handover && <HandoverSummary conv={conv} onUseNextAction={() => composer.current?.insert(nextActionReply(conv))} />}
      <MessageStream conv={conv} />
      <Composer ref={composer} conv={conv} key={conv.id} />
    </section>
  );
}

function nextActionReply(conv: Conversation) {
  if (conv.id.includes('amina') || conv.id.startsWith('cnv_sim') || conv.id.startsWith('live_'))
    return 'Hi {{customer.first_name}}, I’m {{agent.first_name}}. I’ve read your conversation, so no need to repeat anything. I can add a provisional credit of ₦12,500 to your wallet today while we raise a dispute with the merchant — it usually takes up to 10 business days. Your card stays frozen until you choose to unfreeze it.';
  return 'Hi {{customer.first_name}}, I’m {{agent.first_name}} — I’ve read your conversation and I’m on it. I’ve raised a trace with the partner bank and will update you by {{callback_time}}.';
}

function InteractionHeader({ conv, onOpenContext }: { conv: Conversation; onOpenContext: () => void }) {
  const cust = customerById(conv.customerId);
  const org = orgById(conv.organizationId);
  const open = useUi((s) => s.open);
  const requestWrapUp = useDesk((s) => s.requestWrapUp);
  const ticket = useDesk((s) => (conv.ticketId ? s.tickets.find((t) => t.id === conv.ticketId) : undefined));

  return (
    <header className="flex items-center gap-3 border-b border-border bg-surface px-4 py-2">
      <Avatar initials={cust.initials} color={org.color} size="lg" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h2 className="truncate text-[15px] font-semibold text-fg">{cust.name}</h2>
          {cust.vip && (
            <Badge tone="warn">
              <Crown /> VIP
            </Badge>
          )}
          <Badge>{cust.segment}</Badge>
          <VerificationBadge v={cust.verification} />
          {cust.matchConfidence < 0.9 && (
            <Tooltip content={`Identity match ${Math.round(cust.matchConfidence * 100)}% — basis: ${cust.matchBasis}`}>
              <span>
                <Badge tone="warn">
                  <TriangleAlert /> Probable match — verify
                </Badge>
              </span>
            </Tooltip>
          )}
          {cust.riskFlags.map((f) => (
            <Badge key={f} tone="serious">
              <ShieldAlert /> {f}
            </Badge>
          ))}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted">
          <OrgBadge name={org.name} color={org.color} />
          <span className="inline-flex items-center gap-1">
            <ChannelIcon channel={conv.channel} /> {channelMeta[conv.channel].label} · {conv.queue}
          </span>
          <LanguageBadge code={conv.language} modality="text" />
          <span className="font-mono text-[11px]">{cust.maskedId}</span>
          {ticket && (
            <Link to="/tickets/$ticketId" params={{ ticketId: ticket.id }} className="inline-flex items-center gap-1 text-primary hover:underline">
              <Ticket className="size-3" />#{ticket.number}
            </Link>
          )}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Tooltip content="Transfer (to queue or agent)">
          <Button size="sm" variant="ghost" onClick={() => open('transfer', conv.id)}>
            <ArrowRightLeft /> <span className="hidden 2xl:inline">Transfer</span>
          </Button>
        </Tooltip>
        <Tooltip content="Park with a follow-up time (Ctrl+Shift+P)">
          <Button size="sm" variant="ghost" onClick={() => open('park', conv.id)}>
            <ParkingSquare /> <span className="hidden 2xl:inline">Park</span>
          </Button>
        </Tooltip>
        {!conv.ticketId && (
          <Tooltip content="Create a ticket with an SLA">
            <Button size="sm" variant="ghost" onClick={() => open('ticket', conv.id)}>
              <Ticket /> <span className="hidden 2xl:inline">Ticket</span>
            </Button>
          </Tooltip>
        )}
        <Menu>
          <MenuTrigger asChild>
            <Button size="icon-sm" variant="ghost" aria-label="More actions">
              <MoreHorizontal />
            </Button>
          </MenuTrigger>
          <MenuContent align="end">
            <MenuItem onSelect={() => open('escalate', conv.id)}>
              <ShieldAlert /> Escalate to supervisor
            </MenuItem>
            <MenuItem onSelect={() => open('stepup', conv.id)}>
              <ShieldAlert /> Step-up verification
            </MenuItem>
            <MenuItem onSelect={() => toast('Flagged for QA', { body: 'Will be sampled when QA launches (V1). Interaction data is captured now.' })}>
              <Flag /> Flag for QA
            </MenuItem>
            <MenuSeparator />
            <MenuItem
              onSelect={() => {
                navigator.clipboard?.writeText(conv.workItemId).catch(() => undefined);
                toast('Reference copied', { body: conv.workItemId });
              }}
            >
              Copy reference
            </MenuItem>
          </MenuContent>
        </Menu>
        <Button size="sm" variant="primary" onClick={() => requestWrapUp(conv.id)}>
          <CheckCircle2 /> Wrap up
        </Button>
        <Button size="icon-sm" variant="ghost" className="xl:hidden" onClick={onOpenContext} aria-label="Open customer context">
          <PanelRight />
        </Button>
      </div>
    </header>
  );
}
