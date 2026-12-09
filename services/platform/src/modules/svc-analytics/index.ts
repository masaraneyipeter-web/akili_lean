import type { FastifyInstance } from 'fastify';
import { withTenant } from '../../lib/db';
import { ctxOf, requireUser } from '../../lib/http';
import { dailyLedgerFacts } from '../svc-billing';
import { dailyConversationFacts, liveConversations, queueAiToday } from '../svc-conversation';
import { customerNames } from '../svc-customer';
import { agentFloor } from '../svc-presence';
import { agentWorkload, dailyRoutingFacts, queueFloor, SL_THRESHOLD_S } from '../svc-routing';

/**
 * svc-analytics, lean: read-only roll-ups composed from the owning modules' read models (never their
 * tables). Two views: the supervisor's live floor, and daily facts for reports. Figures are computed
 * on request from the operational tables; at five customers that is cheaper than a warehouse.
 */

const DAY = 86400_000;
const utcDay = (d: Date | string) => { const x = new Date(d); return Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate()); };

export function registerAnalytics(app: FastifyInstance) {
  /** The floor right now: queues, people and open conversations, in one snapshot (the supervisor polls it). */
  app.get('/v1/supervisor/floor', async (req) => {
    const p = requireUser(req, 'supervisor');
    return withTenant(ctxOf(req, p), async (tx) => {
      const [queues, ai, agents, work, convs] = [await queueFloor(tx), await queueAiToday(tx), await agentFloor(tx), await agentWorkload(tx), await liveConversations(tx)];
      const names = await customerNames(tx, [...new Set([...convs.map((c) => c.customer_id), ...work.flatMap((w) => (w.active as { customerId: string }[]).map((a) => a.customerId))])].filter(Boolean));
      const aiBy = new Map(ai.map((r) => [r.queue_id, r]));
      const workBy = new Map(work.map((w) => [w.user_id, w]));
      const agentName = new Map(agents.map((a) => [a.id, a.name]));
      return {
        at: Date.now(), slThresholdSec: SL_THRESHOLD_S,
        queues: queues.map((q) => ({ ...q, ai: aiBy.get(q.id) ?? { eligible: 0, contained: 0, handovers: 0, active: 0 } })),
        agents: agents.map((a) => {
          const w = workBy.get(a.id);
          return { ...a, load: w?.load ?? 0, handledToday: w?.handled_today ?? 0, ahtSec: Math.round(w?.aht_s ?? 0),
            active: ((w?.active ?? []) as { conversationId: string; customerId: string; channel: string | null }[])
              .map((x) => ({ ...x, customer: names.get(x.customerId) ?? 'Customer' })) };
        }),
        conversations: convs.map((c) => ({
          id: c.id, organizationId: c.organization_id, channel: c.channel, customerId: c.customer_id, customerName: names.get(c.customer_id) ?? 'Customer',
          aiLed: c.ai_led, handedOver: !!c.handover, assignedUserId: c.assigned_user_id, agentName: c.assigned_user_id ? agentName.get(c.assigned_user_id) : undefined,
          queueId: c.queue_id, language: c.language ?? 'en', startedAt: new Date(c.created_at).getTime(), updatedAt: new Date(c.updated_at).getTime(),
          sentiment: c.sentiment ?? [], complianceFlags: c.compliance_flags ?? [], reasonCode: c.handover?.reasonCode ?? null, messages: c.messages,
        })),
      };
    });
  });

  /** Daily facts per organisation, channel and language for the last `days` complete and current days. */
  app.get('/v1/reports/facts', async (req) => {
    const p = requireUser(req, 'supervisor');
    const days = Math.min(90, Math.max(1, Number((req.query as { days?: string }).days ?? 30)));
    const from = new Date(utcDay(new Date()) - (days - 1) * DAY);
    return withTenant(ctxOf(req, p), async (tx) => {
      const [conv, routing, ledger] = [await dailyConversationFacts(tx, from), await dailyRoutingFacts(tx, from), await dailyLedgerFacts(tx, from)];
      const today = utcDay(new Date());
      const rows = conv.map((c) => {
        const day = utcDay(c.day);
        const r = routing.filter((x) => utcDay(x.day) === day && x.organization_id === c.organization_id && x.channel === c.channel);
        const l = ledger.filter((x) => utcDay(x.day) === day && x.organization_id === c.organization_id && x.channel === c.channel);
        // Routing and ledger facts are per channel; they are attributed to the channel's main language row.
        const main = !conv.some((o) => utcDay(o.day) === day && o.organization_id === c.organization_id && o.channel === c.channel && o.offered > c.offered);
        const sum = (xs: Record<string, any>[], k: string) => (main ? xs.reduce((a, x) => a + Number(x[k] ?? 0), 0) : 0);
        const reasons: Record<string, number> = {};
        for (const code of (c.reasons ?? []) as string[]) reasons[code] = (reasons[code] ?? 0) + 1;
        return {
          dayIndex: Math.round((today - day) / DAY), date: day, orgId: c.organization_id, channel: c.channel, language: c.language,
          offered: c.offered, eligible: c.eligible, humanOnly: c.human_only,
          verified: sum(l, 'verified'), contained: sum(l, 'contained'), assisted: sum(l, 'assisted'),
          abandoned: sum(r, 'abandoned'), shortAbandons: sum(r, 'short_abandons'),
          humanHandled: c.human_handled, handled: c.handled, slEligible: sum(r, 'sl_eligible'), slMet: sum(r, 'sl_met'),
          handleSec: Math.round(c.handle_sec), frtSec: Math.round(c.frt_sec), frtCount: c.frt_count,
          fcrBase: 0, fcrMet: 0, surveys: 0, responses: 0, satisfied: 0, scoreSum: 0, aiResponses: 0, aiSatisfied: 0, reasons,
        };
      });
      return { days, from: from.getTime(), rows };
    });
  });
}
