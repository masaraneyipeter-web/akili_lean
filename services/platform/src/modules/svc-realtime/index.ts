import type { FastifyInstance } from 'fastify';
import type { WebSocket } from 'ws';
import { withTenant } from '../../lib/db';
import { on, type DispatchedEvent } from '../../lib/events';
import type { Principal } from '../../lib/http';
import { messageDto } from '../svc-conversation';

/**
 * WebSocket fan-out hub (svc-realtime). One process (ADR-017), so the hub is in memory.
 * Staff sockets are keyed by user; widget sockets by conversation.
 */
interface StaffSocket { ws: WebSocket; p: Principal }
const staff = new Map<string, Set<StaffSocket>>();          // userId -> sockets
const widgets = new Map<string, Set<WebSocket>>();          // conversationId -> sockets
type Inbound = (p: Principal, msg: any) => void;
const inboundHandlers: Inbound[] = [];
const disconnectHandlers: ((p: Principal) => void)[] = [];
type WidgetInbound = (conversationId: string, msg: any) => void;
const widgetInbound: WidgetInbound[] = [];

const send = (ws: WebSocket, payload: unknown) => { if (ws.readyState === 1) ws.send(JSON.stringify(payload)); };

export const realtime = {
  toUser(userId: string | null | undefined, payload: unknown) {
    if (!userId) return;
    for (const s of staff.get(userId) ?? []) send(s.ws, payload);
  },
  /** Supervisors and admins whose organisation set includes this organisation. */
  toSupervisors(tenantId: string, organizationId: string, payload: unknown) {
    for (const set of staff.values()) for (const s of set)
      if (s.p.tenantId === tenantId && s.p.role !== 'agent' && s.p.orgIds.includes(organizationId)) send(s.ws, payload);
  },
  toWidget(conversationId: string, payload: unknown) {
    for (const ws of widgets.get(conversationId) ?? []) send(ws, payload);
  },
  isOnline: (userId: string) => (staff.get(userId)?.size ?? 0) > 0,
  onStaffMessage: (fn: Inbound) => inboundHandlers.push(fn),
  onStaffDisconnect: (fn: (p: Principal) => void) => disconnectHandlers.push(fn),
  onWidgetMessage: (fn: WidgetInbound) => widgetInbound.push(fn),
  attachWidget(conversationId: string, ws: WebSocket) {
    const set = widgets.get(conversationId) ?? new Set();
    set.add(ws);
    widgets.set(conversationId, set);
    ws.on('message', (raw) => { try { const m = JSON.parse(String(raw)); widgetInbound.forEach((f) => f(conversationId, m)); } catch { /* ignore */ } });
    ws.on('close', () => { set.delete(ws); if (!set.size) widgets.delete(conversationId); });
  },
};

export function registerRealtime(app: FastifyInstance) {
  app.get('/v1/stream', { websocket: true }, (socket, req) => {
    const p = req.principal;
    if (!p) { socket.close(4401, 'unauthorized'); return; }
    const entry = { ws: socket, p };
    const set = staff.get(p.userId) ?? new Set();
    set.add(entry);
    staff.set(p.userId, set);
    send(socket, { type: 'hello', userId: p.userId });
    socket.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw));
        if (msg?.type === 'ping') return send(socket, { type: 'pong' });
        inboundHandlers.forEach((f) => f(p, msg));
      } catch { /* malformed frames are ignored */ }
    });
    socket.on('close', () => {
      set.delete(entry);
      if (!set.size) { staff.delete(p.userId); disconnectHandlers.forEach((f) => f(p)); }
    });
  });

  // Conversation events → desktop, supervisors and the widget.
  on('*', 'svc-realtime.fanout', async (e: DispatchedEvent) => {
    const ctx = { tenantId: e.tenantId, orgIds: [e.organizationId] };
    if (e.type === 'akili.conversation.message.received' || e.type === 'akili.conversation.message.sent') {
      const row = await withTenant(ctx, async (tx) => (await tx.query(
        `select m.*, c.assigned_user_id, (select offered_to from app.work_item w where w.conversation_id = c.id and w.state = 'offered' limit 1) as offered_to
         from app.message m join app.conversation c on c.id = m.conversation_id where m.id = $1`, [e.data.messageId])).rows[0]);
      if (!row) return;
      const payload = { type: 'message', conversationId: row.conversation_id, message: messageDto(row) };
      realtime.toUser(row.assigned_user_id, payload);
      if (row.offered_to !== row.assigned_user_id) realtime.toUser(row.offered_to, payload);
      realtime.toSupervisors(e.tenantId, e.organizationId, payload);
      if (row.kind !== 'note' && row.kind !== 'tool' && row.role !== 'customer') realtime.toWidget(row.conversation_id, payload);
      return;
    }
    if (e.type === 'akili.conversation.conversation.closed') {
      const payload = { type: 'conversation.closed', conversationId: e.data.conversationId, by: e.data.by };
      realtime.toWidget(e.data.conversationId, payload);
      realtime.toUser(e.data.assignedUserId, payload);
      realtime.toSupervisors(e.tenantId, e.organizationId, payload);
      return;
    }
    // Everything else is a fact supervisors' live views refresh on.
    realtime.toSupervisors(e.tenantId, e.organizationId, { type: 'event', event: { type: e.type, subject: e.subject, data: e.data, time: e.time } });
  });
}
