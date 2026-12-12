/**
 * Live mode for the agent desktop: the store's actions become requests to the platform and the staff
 * socket keeps the store in step. Demo mode (no VITE_AKILI_API) never loads this module's effects.
 *
 * The fixture arrays the components read (organizations, customers, articles, dispositions, canned
 * responses, tickets) are emptied and refilled from the API, so no made-up record is ever shown next
 * to a real one.
 */
import { api, ApiError, connectStream, getMe, type Me } from '@akili/client';
import {
  articles,
  cannedResponses,
  customers,
  dispositions,
  organizations,
  tickets,
  type Article,
  type Conversation,
  type Customer,
  type Message,
  type Ticket,
} from '@akili/testing';
import { toast } from '@akili/ui';
import { useDesk } from './store';

interface ServerCustomer {
  id: string; organizationId: string; name: string; language: string | null; segment: string | null; vip: boolean; createdAt: string;
  identities: { kind: string; masked: string; verified: boolean }[]; verified: boolean;
}
type ServerConversation = Omit<Conversation, 'state'> & { state: string; convState: string; customer: ServerCustomer | null; assignedUserId: string | null };

interface ServerArticle { id: string; organizationId: string; title: string; body: string; locale: string; status: string; version: number; updatedAt: number; excerpt: string }

/** Server articles are markdown with `## Heading` sections; the desk shows them as heading/text pairs. */
export function adaptArticle(a: ServerArticle): Article {
  const body = a.body.split(/^## /m).map((part) => part.trim()).filter(Boolean).map((part) => {
    const nl = part.indexOf('\n');
    return nl < 0 ? { heading: a.title, text: part } : { heading: part.slice(0, nl).trim(), text: part.slice(nl + 1).trim() };
  });
  return { id: a.id, kb: organizations.find((o) => o.id === a.organizationId)?.name ?? 'Shared knowledge', title: a.title, version: a.version, updatedAt: a.updatedAt,
    status: a.status === 'published' ? 'published' : 'draft', language: a.locale, excerpt: a.excerpt, body, views: 0, helpful: 0 };
}

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('') || '?';

function adaptCustomer(c: ServerCustomer): Customer {
  const phone = c.identities.find((i) => i.kind === 'phone' || i.kind === 'whatsapp');
  const email = c.identities.find((i) => i.kind === 'email');
  const seg = (['Standard', 'Premium', 'VIP', 'SME'] as const).find((s) => s.toLowerCase() === (c.segment ?? '').toLowerCase()) ?? 'Standard';
  return {
    id: c.id, organizationId: c.organizationId, name: c.name, initials: initials(c.name), segment: seg, vip: c.vip,
    tenureMonths: Math.max(0, Math.round((Date.now() - new Date(c.createdAt).getTime()) / (30 * 86400_000))),
    language: c.language ?? 'en', city: '', country: '', maskedPhone: phone?.masked ?? '—', maskedEmail: email?.masked ?? '—', maskedId: '—',
    ltvBand: 'Medium', consent: { marketing: false, whatsapp: false, recording: false, updatedAt: Date.now() }, tags: [],
    verification: c.verified ? { state: 'verified', method: 'Channel identity' } : { state: 'unverified', missing: 'Not verified in this conversation' },
    matchConfidence: c.identities.length ? 0.9 : 0.5, matchBasis: c.identities.length ? c.identities.map((i) => i.kind).join(' + ') : 'Web visitor', riskFlags: [],
  };
}

function upsertCustomer(c: ServerCustomer | null) {
  if (!c) return;
  const a = adaptCustomer(c);
  const i = customers.findIndex((x) => x.id === a.id);
  if (i >= 0) customers[i] = a;
  else customers.push(a);
}

type ServerMessage = Omit<Message, 'status' | 'attachments'> & { status?: string; attachments?: { filename?: string | null; kind?: string; size?: number | null }[] };

/** Server messages: 'queued' shows as sending; channel attachments as name and size. */
function adaptMessage(m: ServerMessage): Message {
  return {
    ...m,
    status: m.status === 'queued' ? 'sending' : (m.status as Message['status']),
    attachments: m.attachments?.map((a) => ({ name: a.filename ?? a.kind ?? 'attachment', size: a.size ? `${Math.max(1, Math.round(a.size / 1024))} KB` : '' })),
  };
}

function adaptConversation(s: ServerConversation): Conversation | null {
  upsertCustomer(s.customer);
  if (s.convState === 'closed' || s.state === 'done' || s.state === 'abandoned') return null;
  const { customer: _c, convState: _s, assignedUserId: _a, ...rest } = s;
  return { ...rest, messages: (s.messages as unknown as ServerMessage[]).map(adaptMessage), state: s.state as Conversation['state'], workItemId: s.workItemId ?? '', sentiment: s.sentiment ?? [], compliance: s.compliance ?? [], tags: s.tags ?? [] };
}

type ServerTicket = Omit<Ticket, 'status'> & { status: string; customer: ServerCustomer | null; assigneeUserId?: string };

function adaptTicket(t: ServerTicket): Ticket {
  upsertCustomer(t.customer);
  const { customer: _c, assigneeUserId: _a, ...rest } = t;
  return { ...rest, status: t.status as Ticket['status'] };
}

/** Keeps the store's ticket list and the conversation → ticket link in step with the server's copy. */
function upsertTicket(t: Ticket) {
  set((s) => ({
    tickets: s.tickets.some((x) => x.id === t.id) ? s.tickets.map((x) => (x.id === t.id ? t : x)) : [t, ...s.tickets],
    conversations: t.conversationId ? s.conversations.map((c) => (c.id === t.conversationId ? { ...c, ticketId: t.id } : c)) : s.conversations,
  }));
}

const set = useDesk.setState;
const get = useDesk.getState;

function upsertConversation(c: Conversation) {
  set((s) => {
    const exists = s.conversations.some((x) => x.id === c.id);
    return { conversations: exists ? s.conversations.map((x) => (x.id === c.id ? { ...c, unread: x.unread } : x)) : [c, ...s.conversations] };
  });
}

async function loadConversation(id: string) {
  const s = await api<ServerConversation>('GET', `/v1/conversations/${id}`);
  const c = adaptConversation(s);
  if (c) upsertConversation(c);
  return c;
}

const fail = (title: string) => (e: unknown) => toast(title, { body: e instanceof ApiError ? e.message : 'Please try again.', tone: 'warn' });

/** Replace the demo actions with ones that talk to the platform. */
function installActions() {
  set({
    accept: (id) => {
      const c = get().conversations.find((x) => x.id === id);
      if (!c || c.state !== 'offered') return;
      api('POST', `/v1/work-items/${c.workItemId}/accept`)
        .then(() => loadConversation(id))
        .then(() => set((s) => ({ activeId: id, popAt: { ...s.popAt, [id]: Date.now() }, handoverOpen: { ...s.handoverOpen, [id]: !!c.handover } })))
        .catch((e) => {
          fail('Couldn’t accept')(e);
          if (e instanceof ApiError && e.status === 409) set((s) => ({ conversations: s.conversations.filter((x) => x.id !== id) }));
        });
    },

    reject: (id, reason) => {
      const c = get().conversations.find((x) => x.id === id);
      if (!c) return;
      set((s) => ({ conversations: s.conversations.filter((x) => x.id !== id), activeId: s.activeId === id ? null : s.activeId }));
      api('POST', `/v1/work-items/${c.workItemId}/reject`, { reason: reason || 'Declined' }).catch(fail('Couldn’t decline the offer'));
    },

    send: (id, text, opts = {}) => {
      const s = get();
      if (!text.trim()) return;
      const localId = `local-${crypto.randomUUID()}`;
      const [first, last] = s.me.name.split(' ');
      const msg: Message = {
        id: localId, role: 'human_agent', author: `${first} ${last?.[0] ?? ''}.`.replace(' .', ''), text: text.trim(), at: Date.now(),
        internal: opts.internal, kind: opts.internal ? 'note' : opts.template ? 'template' : undefined, status: 'sending',
      };
      set((st) => ({
        conversations: st.conversations.map((c) => (c.id === id ? { ...c, messages: [...c.messages, msg], aiDraft: undefined } : c)),
        drafts: { ...st.drafts, [id]: '' },
      }));
      api<Message>('POST', `/v1/conversations/${id}/messages`, { text: msg.text, internal: !!opts.internal, ...(typeof opts.template === 'object' ? { template: opts.template } : {}) }, { idempotencyKey: localId })
        .then((raw) => adaptMessage(raw as unknown as ServerMessage))
        .then((m) => set((st) => ({
          conversations: st.conversations.map((c) => c.id !== id ? c : {
            ...c,
            waitingSince: opts.internal ? c.waitingSince : undefined,
            sla: opts.internal || !c.sla ? c.sla : c.sla.kind === 'first_response' || c.sla.kind === 'next_response' ? { ...c.sla, stoppedAt: Date.now() } : c.sla,
            // The socket may already have delivered the server copy.
            messages: c.messages.some((x) => x.id === m.id) ? c.messages.filter((x) => x.id !== localId) : c.messages.map((x) => (x.id === localId ? m : x)),
          }),
        })))
        .catch((e) => {
          set((st) => ({ conversations: st.conversations.map((c) => (c.id === id ? { ...c, messages: c.messages.map((x) => (x.id === localId ? { ...x, status: 'failed' as const } : x)) } : c)) }));
          fail('Message not sent')(e);
        });
    },

    park: (id, reason, untilMs) => {
      const c = get().conversations.find((x) => x.id === id);
      if (!c) return;
      api('POST', `/v1/work-items/${c.workItemId}/park`, { minutes: Math.max(1, Math.round(untilMs / 60_000)), reason })
        .then(() => set((s) => ({
          conversations: s.conversations.map((x) => (x.id === id ? { ...x, state: 'parked', parkReason: reason, parkedUntil: Date.now() + untilMs } : x)),
          activeId: s.activeId === id ? null : s.activeId,
        })))
        .catch(fail('Couldn’t park this conversation'));
    },

    unpark: (id) => {
      const c = get().conversations.find((x) => x.id === id);
      if (!c) return;
      api('POST', `/v1/work-items/${c.workItemId}/unpark`)
        .then(() => set((s) => ({ conversations: s.conversations.map((x) => (x.id === id ? { ...x, state: 'active', parkReason: undefined, parkedUntil: undefined } : x)), activeId: id })))
        .catch(fail('Couldn’t resume this conversation'));
    },

    complete: (id, disposition, note) => {
      api('POST', `/v1/conversations/${id}/close`, { dispositionCode: disposition, note })
        .then(() => set((s) => ({
          conversations: s.conversations.filter((c) => c.id !== id),
          activeId: s.activeId === id ? (s.conversations.find((c) => c.id !== id && c.state === 'active')?.id ?? null) : s.activeId,
          wrapUpFor: null,
          me: { ...s.me, handledToday: s.me.handledToday + 1 },
        })))
        .catch(fail('Couldn’t complete wrap-up'));
    },

    setAgentState: (state, reason) => {
      api<{ state: Conversation['state'] & string; reason?: string; pendingState?: string; deferred?: boolean }>('PUT', '/v1/me/state', { state, reason })
        .then((r) => {
          if (r.deferred) set({ pendingState: { state, reason: reason ?? '' } });
          else set({ agentState: r.state as never, stateSince: Date.now(), stateReason: r.reason ?? undefined, pendingState: undefined });
        })
        .catch(fail('Couldn’t change your state'));
    },

    reveal: (key, reason, secret) => {
      const [customerId, kind] = key.split(':');
      api<{ value: string; expiresInSeconds: number }>('POST', `/v1/customers/${customerId}/reveal`, { kind, reason, password: secret ?? '' })
        .then((r) => {
          set((s) => ({ revealed: { ...s.revealed, [key]: Date.now() + r.expiresInSeconds * 1000 }, revealedValues: { ...s.revealedValues, [key]: r.value } }));
          setTimeout(() => set((s) => { const v = { ...s.revealedValues }; delete v[key]; return { revealedValues: v }; }), r.expiresInSeconds * 1000);
          toast('Revealed for 60 s', { body: 'Audit record written.' });
        })
        .catch(fail('Not revealed'));
    },

    simulateHandover: () => toast('Not available in live mode', { body: 'Handovers come from real customers here.' }),
    ingest: () => {},

    createTicket: (convId, subject, priority) => {
      api<ServerTicket>('POST', '/v1/tickets', { conversationId: convId, subject, priority, assignToMe: true }, { idempotencyKey: crypto.randomUUID() })
        .then((t) => {
          const ticket = adaptTicket(t);
          upsertTicket(ticket);
          toast(`Ticket #${ticket.number} created`, { tone: 'good', body: 'First response and resolution clocks are running.' });
        })
        .catch(fail('Couldn’t create the ticket'));
      return null;
    },

    setTicketStatus: (ticketId, status, reason) => {
      const pending = status.startsWith('pending');
      api<ServerTicket>('POST', `/v1/tickets/${ticketId}/status`, { status, ...(pending ? { pendingReason: reason } : { reason }) })
        .then((t) => upsertTicket(adaptTicket(t)))
        .catch(fail('Status not changed'));
    },

    addTicketEvent: (ticketId, kind, text) => {
      api<ServerTicket>('POST', `/v1/tickets/${ticketId}/comments`, { text, internal: kind === 'internal' }, { idempotencyKey: crypto.randomUUID() })
        .then((t) => upsertTicket(adaptTicket(t)))
        .catch(fail(kind === 'internal' ? 'Comment not added' : 'Reply not sent'));
    },
  });
}

function onFrame(f: { type: string; [k: string]: any }) {
  switch (f.type) {
    case 'offer': {
      const c = f.conversation ? adaptConversation(f.conversation) : null;
      if (c) upsertConversation({ ...c, state: 'offered', offeredAt: Date.now(), offerTimeoutMs: f.expiresAt ? new Date(f.expiresAt).getTime() - Date.now() : 30_000 });
      else void loadConversation(f.conversationId);
      return;
    }
    case 'message': {
      const conv = get().conversations.find((c) => c.id === f.conversationId);
      if (!conv) { void loadConversation(f.conversationId); return; }
      const m = adaptMessage(f.message as ServerMessage);
      if (conv.messages.some((x) => x.id === m.id)) return;
      set((s) => ({
        conversations: s.conversations.map((c) => {
          if (c.id !== f.conversationId) return c;
          // Our own optimistic copy is replaced by the server's.
          const mine = m.role === 'human_agent' ? c.messages.findIndex((x) => x.status === 'sending' && x.text === m.text) : -1;
          const messages = mine >= 0 ? c.messages.map((x, i) => (i === mine ? m : x)) : [...c.messages, m];
          const fromCustomer = m.role === 'customer';
          return { ...c, messages, unread: fromCustomer && s.activeId !== c.id ? c.unread + 1 : c.unread, waitingSince: fromCustomer ? (c.waitingSince ?? m.at) : c.waitingSince };
        }),
      }));
      return;
    }
    case 'ticket': {
      upsertTicket(adaptTicket(f.ticket as ServerTicket));
      return;
    }
    case 'message.status': {
      const status = f.status === 'queued' ? 'sending' : (f.status as Message['status']);
      set((s) => ({
        conversations: s.conversations.map((c) => c.id !== f.conversationId ? c : {
          ...c, messages: c.messages.map((x) => (x.id === f.messageId ? { ...x, status, deliveryError: f.error } : x)),
        }),
      }));
      if (f.status === 'failed') toast('A message was not delivered', { tone: 'warn', body: f.error ?? 'The channel rejected it.' });
      return;
    }
    case 'conversation.closed': {
      if (f.by === 'agent') return;
      const note: Message = { id: `closed-${f.conversationId}`, role: 'system', kind: 'transition', text: 'The customer ended the chat. Complete wrap-up when ready.', at: Date.now() };
      set((s) => ({
        conversations: s.conversations
          .filter((c) => !(c.id === f.conversationId && c.state === 'offered'))
          .map((c): Conversation => (c.id === f.conversationId ? { ...c, state: 'wrapping', messages: [...c.messages, note] } : c)),
      }));
      return;
    }
    case 'state':
      set({ agentState: f.state, stateSince: Date.now(), stateReason: f.reason ?? undefined, pendingState: undefined });
      return;
    case 'state.forced':
      toast('Your state was changed', { body: `${f.by} set you to ${String(f.state).replace('_', ' ')}: ${f.reason}` });
      return;
  }
}

/** Loads everything the desk shows and opens the socket. Returns the signed-in user. */
export async function startLive(): Promise<Me> {
  const me = await getMe();
  installActions();

  organizations.splice(0, organizations.length, ...me.organizations.filter((o) => !o.isRoot).map((o) => ({
    id: o.id, name: o.name, short: o.name.split(' ')[0]!, vertical: '', country: '', color: o.brandColor ?? '#64748b',
  })));
  customers.splice(0);
  articles.splice(0);
  tickets.splice(0);

  const [convs, canned, disps, state, kb, tks] = await Promise.all([
    api<{ items: ServerConversation[] }>('GET', '/v1/conversations?scope=mine'),
    api<{ items: { id: string; shortcut: string; title: string; text: string; scope: 'tenant' | 'organization' }[] }>('GET', '/v1/canned-responses'),
    api<{ items: { id: string; label: string; children: { id: string; label: string }[] }[] }>('GET', '/v1/dispositions'),
    api<{ state: string; reason: string | null; pendingState: string | null; since: string }>('GET', '/v1/me/state'),
    api<{ items: ServerArticle[] }>('GET', '/v1/kb/articles'),
    api<{ items: ServerTicket[] }>('GET', '/v1/tickets?scope=all&status=any&limit=300'),
  ]);
  const ticketList = tks.items.map(adaptTicket);
  articles.splice(0, articles.length, ...kb.items.filter((a) => a.status === 'published').map(adaptArticle));
  cannedResponses.splice(0, cannedResponses.length, ...canned.items);
  dispositions.splice(0, dispositions.length, ...disps.items);
  const conversations = convs.items.map(adaptConversation).filter((c): c is Conversation => !!c);

  set((s) => ({
    me: { ...s.me, id: me.user.id, name: me.user.name, initials: initials(me.user.name), role: me.user.role === 'agent' ? 'agent' : 'supervisor', handledToday: 0, ahtSec: 0, csat: 0, active: [] },
    occupancy: 0,
    agentState: state.state as never,
    stateSince: new Date(state.since).getTime(),
    stateReason: state.reason ?? undefined,
    pendingState: state.pendingState ? { state: state.pendingState as never, reason: state.reason ?? '' } : undefined,
    conversations: conversations.map((c) => ({ ...c, ticketId: ticketList.find((t) => t.conversationId === c.id)?.id ?? c.ticketId })),
    tickets: ticketList,
    activeId: conversations.find((c) => c.state === 'active')?.id ?? null,
    drafts: {}, notes: {}, queued: [],
  }));

  connectStream(onFrame, (st) => {
    set({ degradation: st === 'open' ? 0 : 4 });
    // After a reconnect, re-read the work list: frames sent while away were missed.
    if (st === 'open') void api<{ items: ServerConversation[] }>('GET', '/v1/conversations?scope=mine').then((r) => {
      const fresh = r.items.map(adaptConversation).filter((c): c is Conversation => !!c);
      set((s) => ({ conversations: fresh.map((c) => ({ ...c, unread: s.conversations.find((x) => x.id === c.id)?.unread ?? c.unread })) }));
    });
  });
  return me;
}
