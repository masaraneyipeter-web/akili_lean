/**
 * Live mode for the Admin Console: the store is filled from the platform and its actions become
 * requests to it. Demo mode (no VITE_AKILI_API) never loads this module.
 *
 * Objects with a version history come from app.config_version. Objects the platform runs that have
 * never been edited here are adapted from the operational tables and shown as version 1, "imported
 * from the running configuration"; their first write sends that version as the baseline so the
 * history on the server starts in the same place. Fixture arrays the screens read directly are
 * emptied or refilled in place, so no made-up record is ever shown next to a real one.
 */
import { api, ApiError, getMe, type Me } from '@akili/client';
import {
  adminMe,
  ledgerLines,
  ledgerPeriod,
  orgConfigs,
  queues as deskQueues,
  roles as builtInRoles,
  tenantProfile,
  usageSummary,
  type AdminUser,
  type AuditEntry,
  type Disposition,
  type FieldChange,
  type KnowledgeBase,
  type LedgerLine,
  type RoleDef,
  type VersionMeta,
} from '@akili/testing';
import { toast } from '@akili/ui';
import { diffEntities, stripMeta } from './lib/diff';
import { liveWrites } from './lib/live';
import { useAdmin, type Collections, type InviteLink, type Kind, type LedgerSummary } from './store';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
type ServerRole = 'agent' | 'supervisor' | 'admin';

interface ConfigObject { kind: Kind; id: string; organizationId: string; payload: Row; meta: VersionMeta }
interface AdminConfig { projectedKinds: string[]; objects: ConfigObject[]; operational: Record<string, Row[]> }
interface ServerUser {
  id: string; email: string; name: string; role: ServerRole; status: 'active' | 'invited' | 'suspended'; mfaEnabled: boolean; languages: string[];
  capacity: number; homeOrganizationId: string; organizationIds: string[]; state: string; stateSince: string | null; lastActiveAt: number | null;
}
interface ServerAudit {
  seq: string; id: string; organization_id: string | null; actor_kind: string; actor_name: string | null; action: string; object_type: string;
  object_id: string | null; before: Row | null; after: Row | null; reason: string | null; trace_id: string | null; hash: string; created_at: string;
}
type ServerLedgerLine = LedgerLine & { priceUsd: number; status: string };
interface LedgerPage { month: string; priceBook: string; currency: string; summary: Omit<LedgerSummary, 'month' | 'priceBook' | 'currency'>; items: ServerLedgerLine[] }

const ROLE_ID: Record<ServerRole, string> = { admin: 'role_tenant_admin', supervisor: 'role_supervisor', agent: 'role_agent' };
const roleFor = (roleId: string): ServerRole => (roleId === 'role_tenant_admin' || roleId === 'role_org_admin' ? 'admin' : roleId === 'role_supervisor' || roleId === 'role_team_leader' ? 'supervisor' : 'agent');
const PRIORITY_SCALE = { urgent: 0.25, high: 0.5, normal: 1, low: 2 } as const;
const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const SWATCHES = ['#257de0', '#6a4ce2', '#00866b', '#d9591c', '#b0398f', '#0b6e64'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

let me: Me;
let rootId = '';
let allOrgIds: string[] = [];
let importedAt = Date.now();
/** Objects shown as "imported" that have no history on the server yet: their first write carries this baseline. */
const baselines = new Map<string, Row>();

const key = (kind: Kind, id: string) => `${kind}:${id}`;
const orgRef = (id?: string | null) => (!id || id === rootId ? 'tenant' : id);
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('') || '?';
const enc = encodeURIComponent;
const message = (e: unknown) => (e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Something went wrong');
const kbIdFor = (orgId: string) => `kb_${orgRef(orgId)}`;
const minutes = (s: unknown, fallback: number) => (s == null || Number.isNaN(Number(s)) ? fallback : Math.max(1, Math.round(Number(s) / 60)));

/* ---------------------------------------------------------------- wire format */

const stripRoute = (r: unknown) => (typeof r === 'string' ? r.replace(/^gw-llm\//, '') : r);
const addRoute = (r: unknown) => (typeof r === 'string' && r && !r.includes('/') ? `gw-llm/${r}` : r);

/** The console's object as the platform stores it (the AI model route is a bare tier name there). */
function toWire(kind: Kind, e: object): Row {
  const p = { ...(stripMeta(e) as Row) };
  if (kind === 'aiAgents') {
    p.modelRoute = stripRoute(p.modelRoute);
    p.fallbackRoute = stripRoute(p.fallbackRoute);
  }
  return p;
}
function fromWire(kind: Kind, p: Row): Row {
  if (kind !== 'aiAgents') return p;
  return { ...p, modelRoute: addRoute(p.modelRoute), fallbackRoute: addRoute(p.fallbackRoute) };
}
function metaFromWire(kind: Kind, m: VersionMeta): VersionMeta {
  return { ...m, history: m.history.map((h) => (h.snapshot ? { ...h, snapshot: JSON.stringify(fromWire(kind, JSON.parse(h.snapshot))) } : h)) };
}
const importedMeta = (e: object): VersionMeta => ({
  version: 1, liveVersion: 1, status: 'published', updatedAt: importedAt, updatedBy: 'System',
  history: [{ version: 1, at: importedAt, actor: 'System', note: 'Imported from the running configuration', changes: [], state: 'live', snapshot: JSON.stringify(e) }],
});

/* ------------------------------------------------------- operational adapters */

function adaptOrgs(rows: Row[]) {
  return rows.filter((o) => !o.is_root).map((o, i) => ({
    id: o.id, name: o.name, short: String(o.name).split(/\s+/)[0], vertical: '', color: o.brand_color ?? SWATCHES[i % SWATCHES.length], status: 'live',
    countries: '', jurisdiction: o.jurisdiction ?? '', regulator: '', cell: '', residencyNote: '', timezone: '', defaultLanguage: 'en', supportDomain: '', businessUnits: [],
  }));
}

function adaptSkills(rows: Row[]) {
  return rows.map((s) => ({
    id: s.id, name: s.name, organizationId: orgRef(s.organization_id), category: s.kind === 'language' ? 'language' : s.kind === 'channel' ? 'channel' : 'product',
    description: '', agents: 0, distribution: [0, 0, 0, 0, 0],
  }));
}

function adaptCalendars(rows: Row[]) {
  return rows.map((c) => ({
    id: c.id, name: c.name, organizationId: orgRef(c.organization_id), timezone: c.timezone ?? 'Africa/Nairobi',
    hours: DAY_KEYS.map((k, day) => {
      const span = (c.weekly ?? {})[k]?.[0] as [string, string] | undefined;
      return span ? { day, open: span[0], close: span[1] } : { day, open: null, close: null };
    }),
    holidays: Array.isArray(c.holidays) ? c.holidays.filter((h: Row) => h && h.id && h.name && h.month && h.day) : [],
  }));
}

function adaptSla(rows: Row[]) {
  return rows.map((p) => ({
    id: p.id, name: p.name, organizationId: orgRef(p.organization_id), description: '', appliesTo: '', calendarId: p.business_hours_id ?? '',
    targets: (Object.keys(PRIORITY_SCALE) as (keyof typeof PRIORITY_SCALE)[]).map((priority) => {
      const t = (p.targets ?? {})[priority] as Row | undefined;
      const f = PRIORITY_SCALE[priority];
      return {
        priority,
        firstResponseMin: minutes(t?.first_response_s ?? (p.first_response_s != null ? p.first_response_s * f : null), 60),
        nextResponseMin: minutes(t?.next_response_s ?? (p.next_response_s != null ? p.next_response_s * f : null), 120),
        resolutionMin: minutes(t?.resolution_s ?? (p.resolution_s != null ? p.resolution_s * f : null), 1440),
      };
    }),
    pauseOn: p.pause_on ?? [], warningPct: 75, escalations: [], customerWaiting: false, regulated: false,
    // No attainment or open-ticket figures are kept per policy yet; the screens show a dash for -1.
    activeTickets: -1, attainment30d: -1,
  }));
}

function adaptQueues(rows: Row[]) {
  return rows.map((q) => ({
    id: q.id, name: q.name, organizationId: orgRef(q.organization_id), description: '', channels: q.channels ?? [],
    skills: ((q.required_skills ?? []) as string[]).map((skillId) => ({ skillId, minProficiency: 1 })),
    languages: q.language ? [q.language] : ['en'], strategy: q.routing_method === 'least_occupied' ? 'least_occupied' : 'longest_idle',
    priorityRules: [], overflow: [], concurrency: { web_chat: 0.25, whatsapp: 0.25, email: 0.15 }, maxConcurrentItems: 3,
    offerTimeoutSec: Number(q.offer_timeout_s ?? 30), wrapUpSec: 60, dispositionRequired: true, aiFirst: true,
    slaPolicyId: q.sla_policy_id ?? '', calendarId: q.business_hours_id ?? '', serviceLevel: { pct: 80, withinSec: 60 },
  }));
}

function adaptDispositions(rows: Row[], orgName: (id: string) => string) {
  const byOrg = new Map<string, Row[]>();
  for (const d of rows) byOrg.set(d.organization_id, [...(byOrg.get(d.organization_id) ?? []), d]);
  return [...byOrg.entries()].map(([org, ds]) => {
    const tree = (parent: string | null): Disposition[] =>
      ds.filter((d) => (d.parent_code ?? null) === parent).map((d) => {
        const children = tree(d.code);
        return children.length ? { id: d.code, label: d.label, children } : { id: d.code, label: d.label };
      });
    return { id: org, name: org === rootId ? 'Tenant default tree' : `${orgName(org)} dispositions`, organizationId: orgRef(org), tree: tree(null) };
  });
}

function adaptWebChat(rows: Row[]) {
  return rows.filter((c) => c.kind === 'web_chat').map((c) => {
    const cfg = (c.config ?? {}) as Row;
    return {
      id: c.id, name: c.name, organizationId: orgRef(c.organization_id), brandColor: cfg.accent ?? '#0b6e64', position: cfg.position === 'left' ? 'left' : 'right',
      launcherLabel: cfg.launcherLabel ?? 'Chat with us', greeting: cfg.greeting ?? '',
      allowedDomains: ((cfg.allowedOrigins ?? []) as string[]).map((o) => o.replace(/^https?:\/\//, '')),
      preChat: { name: false, email: false, phone: false, ...(cfg.preChat ?? {}) }, attachments: !!cfg.attachments, csat: !!cfg.csat, humanButton: cfg.humanButton !== false,
      status: c.status === 'active' ? 'live' : 'not_installed', conversations7d: Number(c.conversations7d ?? 0),
    };
  });
}

function adaptWhatsApp(rows: Row[]) {
  return rows.filter((c) => c.kind === 'whatsapp').map((c) => ({
    id: c.id, name: c.name, organizationId: orgRef(c.organization_id), number: c.address ?? '', displayName: c.name, bsp: 'Meta Cloud API (direct)',
    status: c.status === 'active' ? 'connected' : 'not_connected', onboardingSteps: [],
    templates: (((c.config ?? {}).templates ?? []) as Row[]).map((t) => ({ name: t.name, category: 'Utility', language: t.language ?? 'en', status: t.status ?? 'approved', body: t.body ?? '', sent30d: 0 })),
    serviceOnly: false,
  }));
}

function adaptEmail(rows: Row[]) {
  const unchecked = { status: 'pending', detail: 'Not checked by this deployment' };
  return rows.filter((c) => c.kind === 'email').map((c) => ({
    id: c.id, name: c.name, organizationId: orgRef(c.organization_id), domain: String(c.address ?? '').split('@')[1] ?? '',
    addresses: c.address ? [{ address: c.address, queueId: c.default_queue_id ?? '', verified: c.status === 'active', received7d: Number(c.conversations7d ?? 0) }] : [],
    spf: unchecked, dkim: unchecked, dmarc: unchecked, signature: '', replyFrom: `${(c.config ?? {}).fromName ?? c.name} <${c.address ?? ''}>`, aiDraftOnly: true,
  }));
}

const TOOLS = [
  { key: 'search_knowledge', name: 'Search knowledge', description: 'Finds published articles of the conversation’s organisation to ground an answer.', params: ['query'] },
  { key: 'close_resolved', name: 'Close as resolved', description: 'Closes the conversation once the customer confirms the issue is solved.', params: ['confirmation_quote'] },
  { key: 'hand_over_to_human', name: 'Hand over to a person', description: 'Queues the conversation for an agent with a structured summary.', params: ['reason_code', 'wants', 'next_action'] },
];
function builtInTools() {
  return TOOLS.map((t) => ({ id: `tool_${t.key}`, ...t, tier: 0, organizationId: 'tenant', sideEffect: false, autonomous: true, calls30d: 0, successRate: 1, p95ms: 0 }));
}

function adaptAiAgents(rows: Row[], prompts: Row[]) {
  return rows.map((a) => {
    const versions = prompts.filter((p) => p.name === a.prompt_name && (p.organization_id === a.organization_id || p.organization_id === rootId));
    return {
      id: a.id, name: a.name, organizationId: orgRef(a.organization_id), persona: a.persona_name ?? a.name, tone: 'neutral',
      modelRoute: addRoute(a.model_route ?? 'standard'), fallbackRoute: 'gw-llm/economy', promptName: a.prompt_name ?? '',
      pinnedVersion: Number(versions.find((p) => p.status === 'live' || p.status === 'published')?.version ?? versions[0]?.version ?? 1),
      promptVersions: versions.map((p) => ({ version: Number(p.version), at: Date.parse(p.created_at), author: 'AI operations', changelog: p.changelog ?? '', eval: 'not_run' })),
      disclosure: a.disclosure_text ?? '', disclosureOptions: a.disclosure_text ? [a.disclosure_text] : [],
      thresholds: { resolution: Number(a.handover_threshold ?? 0.62), tool: Number(a.confident_threshold ?? 0.75) }, t3Raise: 0,
      monthlyBudgetUsd: Number(a.monthly_budget_usd ?? 0), spentUsd: Number(a.spent_usd ?? 0), softWarnPct: 80, hardStop: 'handover',
      channels: a.channels ?? [], languages: ['en'], knowledgeBaseIds: [kbIdFor(a.organization_id)], toolIds: TOOLS.map((t) => `tool_${t.key}`),
      status: ['live', 'draft', 'paused'].includes(a.status) ? a.status : 'draft', conversations30d: Number(a.conversations30d ?? 0), containment: 0,
    };
  });
}

/** Server articles are markdown with `## Heading` sections; the console edits them as heading/text pairs. */
function adaptArticles(rows: Row[]) {
  return rows.map((a) => {
    const body = String(a.body ?? '').split(/^## /m).map((part) => part.trim()).filter(Boolean).map((part) => {
      const nl = part.indexOf('\n');
      return nl < 0 ? { heading: a.title, text: part } : { heading: part.slice(0, nl).trim(), text: part.slice(nl + 1).trim() };
    });
    const plain = body.map((b) => b.text).join(' ').replace(/\s+/g, ' ');
    return {
      id: a.id, name: a.title, kbId: kbIdFor(a.organization_id), organizationId: orgRef(a.organization_id), status: a.status === 'published' ? 'published' : 'draft',
      language: a.locale ?? 'en', excerpt: plain.length > 160 ? `${plain.slice(0, 157)}…` : plain, body, views: 0, helpful: 0, citations30d: 0,
    };
  });
}

/** Live figures that belong to the running platform, not to the stored configuration. */
const METRICS: Partial<Record<Kind, string[]>> = { slaPolicies: ['activeTickets', 'attainment30d'], aiAgents: ['spentUsd', 'conversations30d'], webChat: ['conversations7d'], email: ['addresses'], skills: ['agents', 'distribution'] };

/** One collection: running configuration first, then each object's stored version history over it. */
function merge(kind: Kind, base: Row[], objects: ConfigObject[], published: Record<string, string>): Row[] {
  const out: Row[] = base.map((e) => {
    const obj = objects.find((o) => o.kind === kind && o.id === e.id);
    if (!obj) {
      const wire = toWire(kind, e);
      baselines.set(key(kind, e.id), wire);
      published[key(kind, e.id)] = JSON.stringify(e);
      return { ...e, meta: importedMeta(e) };
    }
    const payload = fromWire(kind, obj.payload);
    for (const m of METRICS[kind] ?? []) if (e[m] !== undefined) payload[m] = e[m];
    return { ...payload, id: e.id, meta: metaFromWire(kind, obj.meta) };
  });
  for (const o of objects.filter((x) => x.kind === kind && !base.some((e) => e.id === x.id))) out.push({ ...fromWire(kind, o.payload), id: o.id, meta: metaFromWire(kind, o.meta) });
  for (const e of out) {
    const live = (e.meta as VersionMeta).history.find((h) => h.state === 'live');
    if (live?.snapshot) published[key(kind, e.id)] = live.snapshot;
  }
  return out;
}

/* ------------------------------------------------------------- other records */

function adaptUser(u: ServerUser): AdminUser {
  const orgs = u.role === 'admin' ? ['*'] : u.organizationIds.filter((o) => o !== rootId);
  return {
    id: u.id, name: u.name, initials: initials(u.name), email: u.email, roleId: ROLE_ID[u.role] ?? 'role_agent', orgs: orgs.length ? orgs : ['*'], teams: [],
    mfa: u.mfaEnabled ? 'enrolled' : u.status === 'invited' ? 'pending_invite' : 'not_enrolled', status: u.status,
    lastActive: u.lastActiveAt ?? undefined, languages: u.languages ?? [],
  };
}

const str = (v: unknown) => (v == null ? '—' : typeof v === 'string' ? v : JSON.stringify(v));
function auditChanges(a: ServerAudit): FieldChange[] {
  if (Array.isArray(a.after?.changes)) return a.after.changes as FieldChange[];
  const before = a.before ?? {};
  const after = a.after ?? {};
  return Object.keys(after).filter((k) => !['name', 'version', 'changes'].includes(k) && str(before[k]) !== str(after[k])).map((k) => ({ field: k, before: str(before[k]), after: str(after[k]) }));
}

function adaptAudit(a: ServerAudit): AuditEntry {
  const s = useAdmin.getState();
  const id = a.object_id ?? '';
  const named = (Object.keys(LABELS) as Kind[]).map((k) => (s[k] as unknown as { id: string; name: string }[]).find((e) => e.id === id)?.name).find(Boolean);
  const objectName = (a.after?.name as string | undefined) ?? named ?? s.users.find((u) => u.id === id)?.name ?? (id || a.object_type);
  const actorType = (['user', 'system', 'api', 'ai'] as const).find((k) => k === a.actor_kind) ?? 'system';
  return {
    id: a.id, at: Date.parse(a.created_at), actor: a.actor_name ?? (actorType === 'user' ? 'Unknown user' : 'System'), actorType, action: a.action,
    objectType: a.object_type, objectId: id, objectName, ...(orgRef(a.organization_id) === 'tenant' ? {} : { organizationId: a.organization_id! }),
    ...(typeof a.after?.version === 'number' ? { version: a.after.version as number } : {}), changes: auditChanges(a), traceId: a.trace_id ?? '', hash: a.hash,
  };
}
const LABELS: Record<Kind, true> = {
  orgs: true, roles: true, skills: true, calendars: true, slaPolicies: true, queues: true, lifecycles: true, dispositionSets: true, customFields: true, webChat: true,
  whatsapp: true, email: true, aiAgents: true, tools: true, handover: true, guardrails: true, languages: true, articles: true, workflows: true,
};

async function refreshAudit() {
  try {
    const r = await api<{ items: ServerAudit[] }>('GET', '/v1/audit-events?limit=100');
    useAdmin.setState({ audit: r.items.map(adaptAudit) });
  } catch {
    // The audit view keeps what it had; the next write refreshes it again.
  }
}

async function loadLedger() {
  const r = await api<LedgerPage>('GET', '/v1/billing/ledger');
  const lines: LedgerLine[] = r.items.map((l) => ({ ...l, organizationId: l.organizationId, tier: l.tier ?? 'T1' }));
  ledgerLines.splice(0, ledgerLines.length, ...lines);
  const [y, m] = r.month.split('-').map(Number);
  ledgerPeriod.start = Date.UTC(y!, m! - 1, 1);
  ledgerPeriod.end = Math.min(Date.now(), Date.UTC(y!, m!, 1));
  ledgerPeriod.label = `${new Date(ledgerPeriod.start).toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' })} (UTC)`;
  tenantProfile.billingCurrency = r.currency;
  tenantProfile.verifiedIncluded = r.summary.freeAllowance;
  useAdmin.setState({ ledger: lines, ledgerSummary: { month: r.month, priceBook: r.priceBook, currency: r.currency, ...r.summary }, disputes: {} });
}

/* ------------------------------------------------------------------- writes */

let chain: Promise<boolean> = Promise.resolve(true);

/** Writes run one after another; a failure undoes its optimistic change and says why. */
function enqueue(what: string, run: () => Promise<void>, undo: () => void, opts: { audit?: boolean } = {}) {
  const p = chain.then(async () => {
    try {
      await run();
      return true;
    } catch (e) {
      undo();
      toast(`${what} failed`, { body: message(e), tone: 'warn', ms: 7000 });
      return false;
    } finally {
      if (opts.audit !== false) void refreshAudit();
    }
  });
  chain = p;
  return p;
}
liveWrites.settled = () => chain;

const list = (kind: Kind) => useAdmin.getState()[kind] as unknown as Row[];
const findEntity = (kind: Kind, id: string) => list(kind).find((e) => e.id === id);

function capture(kind: Kind, id: string): { entity: Row | undefined; snap: string | undefined } {
  return { entity: findEntity(kind, id), snap: useAdmin.getState().published[key(kind, id)] };
}
function restore(kind: Kind, id: string, before: ReturnType<typeof capture>) {
  useAdmin.setState((s) => {
    const cur = s[kind] as unknown as Row[];
    const next = before.entity ? cur.map((e) => (e.id === id ? before.entity! : e)) : cur.filter((e) => e.id !== id);
    const published = { ...s.published };
    if (before.snap === undefined) delete published[key(kind, id)];
    else published[key(kind, id)] = before.snap;
    return { [kind]: next, published } as Partial<ReturnType<typeof useAdmin.getState>>;
  });
}
function applyMeta(kind: Kind, id: string, meta: VersionMeta | null) {
  useAdmin.setState((s) => {
    const cur = s[kind] as unknown as Row[];
    const next = meta ? cur.map((e) => (e.id === id ? { ...e, meta: metaFromWire(kind, meta) } : e)) : cur.filter((e) => e.id !== id);
    return { [kind]: next } as Partial<ReturnType<typeof useAdmin.getState>>;
  });
}
/** Runs a local store action without the made-up audit entry it adds: the server keeps the real one. */
function quietly<T>(fn: () => T): T {
  const audit = useAdmin.getState().audit;
  const r = fn();
  useAdmin.setState({ audit });
  return r;
}
const clip = (cs: FieldChange[]) => cs.slice(0, 500).map((c) => ({ field: c.field.slice(0, 200), before: String(c.before).slice(0, 4000), after: String(c.after).slice(0, 4000) }));
const withBaseline = (kind: Kind, id: string) => (baselines.has(key(kind, id)) ? { baseline: baselines.get(key(kind, id)) } : {});

function installActions() {
  const orig = useAdmin.getState();

  useAdmin.setState({
    log: () => {},

    saveDraft: (kind, id, next, note) => {
      const before = capture(kind, id);
      const changes = clip(diffEntities(useAdmin.getState().baseline(kind, id), stripMeta(next)));
      const v = quietly(() => orig.saveDraft(kind, id, next, note));
      if (!v) return v;
      void enqueue('Saving the draft', async () => {
        const r = await api<{ meta: VersionMeta }>('PUT', `/v1/admin/config/${kind}/${enc(id)}/draft`, { payload: toWire(kind, next), changes, ...(note ? { note } : {}), ...withBaseline(kind, id) });
        baselines.delete(key(kind, id));
        applyMeta(kind, id, r.meta);
      }, () => restore(kind, id, before));
      return v;
    },

    publish: (kind, id, next, note, action) => {
      const before = capture(kind, id);
      const cur = findEntity(kind, id);
      const ent = (next ?? cur) as object | undefined;
      const changes = ent ? clip(diffEntities(useAdmin.getState().baseline(kind, id), stripMeta(ent))) : [];
      const v = quietly(() => orig.publish(kind, id, next, note, action));
      if (!v) return v;
      const payload = next ? toWire(kind, next) : cur && cur.meta.status === 'draft' ? undefined : cur ? toWire(kind, cur) : undefined;
      void enqueue('Publishing', async () => {
        const r = await api<{ meta: VersionMeta }>('POST', `/v1/admin/config/${kind}/${enc(id)}/publish`, {
          ...(payload ? { payload } : {}), changes, ...(note ? { note } : {}), ...(action ? { action } : {}), ...withBaseline(kind, id),
        });
        baselines.delete(key(kind, id));
        applyMeta(kind, id, r.meta);
      }, () => restore(kind, id, before));
      return v;
    },

    discardDraft: (kind, id) => {
      const before = capture(kind, id);
      quietly(() => orig.discardDraft(kind, id));
      void enqueue('Discarding the draft', async () => {
        const r = await api<{ meta: VersionMeta | null }>('DELETE', `/v1/admin/config/${kind}/${enc(id)}/draft`);
        applyMeta(kind, id, r.meta);
      }, () => restore(kind, id, before));
    },

    createEntity: (kind, entity, publishNow = false) => {
      const id = (entity as { id: string }).id;
      quietly(() => orig.createEntity(kind, entity, publishNow));
      const changes = [{ field: LABEL_OF(kind), before: '—', after: (entity as { name: string }).name }];
      void enqueue(publishNow ? 'Creating' : 'Creating the draft', async () => {
        const path = `/v1/admin/config/${kind}/${enc(id)}/${publishNow ? 'publish' : 'draft'}`;
        const r = await api<{ meta: VersionMeta }>(publishNow ? 'POST' : 'PUT', path, { payload: toWire(kind, entity), changes });
        applyMeta(kind, id, r.meta);
        if (kind === 'orgs' && publishNow) allOrgIds = [...allOrgIds, id];
      }, () => restore(kind, id, { entity: undefined, snap: undefined }));
    },

    inviteUser: (u) => {
      useAdmin.setState((s) => ({ users: [u, ...s.users] }));
      const organizationIds = u.orgs.includes('*') || roleFor(u.roleId) === 'admin' ? allOrgIds : u.orgs.filter((o) => UUID.test(o));
      void enqueue(`Inviting ${u.email}`, async () => {
        const r = await api<ServerUser & { inviteUrl?: string; emailed?: boolean }>('POST', '/v1/users', {
          email: u.email, name: u.name, role: roleFor(u.roleId), organizationIds: organizationIds.length ? organizationIds : [rootId], languages: u.languages,
        });
        useAdmin.setState((s) => ({ users: s.users.map((x) => (x.id === u.id ? adaptUser(r) : x)) }));
        if (r.inviteUrl) useAdmin.getState().setLastInvite({ name: r.name, email: r.email, url: r.inviteUrl, emailed: !!r.emailed });
      }, () => useAdmin.setState((s) => ({ users: s.users.filter((x) => x.id !== u.id) })));
    },

    resendInvite: (id) => {
      const u = useAdmin.getState().users.find((x) => x.id === id);
      if (!u) return;
      void enqueue('Sending a new invitation', async () => {
        const r = await api<{ inviteUrl: string; emailed: boolean }>('POST', `/v1/users/${enc(id)}/invite`);
        useAdmin.getState().setLastInvite({ name: u.name, email: u.email, url: r.inviteUrl, emailed: r.emailed } satisfies InviteLink);
      }, () => {});
    },

    resetMfa: (id) => {
      const prev = useAdmin.getState().users.find((x) => x.id === id);
      if (!prev) return;
      useAdmin.setState((s) => ({ users: s.users.map((x) => (x.id === id ? { ...x, mfa: 'not_enrolled' } : x)) }));
      void enqueue(`Resetting two-factor for ${prev.name}`, async () => {
        const r = await api<{ mfaEnabled: boolean }>('POST', `/v1/users/${enc(id)}/mfa/reset`);
        useAdmin.setState((s) => ({ users: s.users.map((x) => (x.id === id ? { ...x, mfa: r.mfaEnabled ? 'enrolled' : 'not_enrolled' } : x)) }));
      }, () => useAdmin.setState((s) => ({ users: s.users.map((x) => (x.id === id ? prev : x)) })));
    },

    updateUser: (id, patch) => {
      const prev = useAdmin.getState().users.find((x) => x.id === id);
      if (!prev) return;
      const body: Row = {};
      if (patch.status && patch.status !== 'invited') body.status = patch.status;
      if (patch.roleId) body.role = roleFor(patch.roleId);
      if (patch.orgs) body.organizationIds = patch.orgs.includes('*') ? allOrgIds : patch.orgs.filter((o) => UUID.test(o));
      if (patch.name) body.name = patch.name;
      if (patch.languages) body.languages = patch.languages;
      useAdmin.setState((s) => ({ users: s.users.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
      if (!Object.keys(body).length) return;
      void enqueue(`Updating ${prev.name}`, async () => {
        const r = await api<ServerUser>('PATCH', `/v1/users/${enc(id)}`, body);
        useAdmin.setState((s) => ({ users: s.users.map((x) => (x.id === id ? adaptUser(r) : x)) }));
      }, () => useAdmin.setState((s) => ({ users: s.users.map((x) => (x.id === id ? prev : x)) })));
    },

    setDispute: (lineId, st, reason) => {
      useAdmin.setState((s) => ({ disputes: { ...s.disputes, [lineId]: st } }));
      void enqueue(st === 'vetoed' ? 'Vetoing the line' : 'Challenging the line', async () => {
        await api('POST', `/v1/billing/ledger/${enc(lineId)}/challenge`, { reason: reason ?? '', veto: st === 'vetoed' }, { idempotencyKey: crypto.randomUUID() });
        await loadLedger();
      }, () => useAdmin.setState((s) => {
        const disputes = { ...s.disputes };
        delete disputes[lineId];
        return { disputes };
      }));
    },
  });
}
const LABEL_OF = (kind: Kind) => ({ orgs: 'Organisation', skills: 'Skill', queues: 'Queue', calendars: 'Business hours', slaPolicies: 'SLA policy' } as Partial<Record<Kind, string>>)[kind] ?? 'Object';

/* --------------------------------------------------------------------- load */

let started: Promise<void> | null = null;
/** Loads once per page (React's strict mode runs effects twice in development). */
export function startLive() {
  started ??= load().catch((e) => {
    started = null;
    throw e;
  });
  return started;
}

async function load() {
  me = await getMe();
  if (me.user.role !== 'admin') throw Object.assign(new Error('The Admin Console is for tenant admins. Sign in with an admin account.'), { status: 403 });
  const [config, users, audit] = await Promise.all([
    api<AdminConfig>('GET', '/v1/admin/config'),
    api<{ items: ServerUser[] }>('GET', '/v1/users'),
    api<{ items: ServerAudit[] }>('GET', '/v1/audit-events?limit=100'),
  ]);
  const op = config.operational;
  const root = op.orgs!.find((o) => o.is_root) ?? me.organizations.find((o) => o.isRoot);
  rootId = root?.id ?? '';
  allOrgIds = me.organizations.map((o) => o.id);
  importedAt = root && 'created_at' in root ? Date.parse(root.created_at as string) : Date.now();
  const orgNameOf = (id: string) => op.orgs!.find((o) => o.id === id)?.name ?? 'Organisation';

  // Identity and tenant shown in the shell.
  Object.assign(adminMe, { id: me.user.id, name: me.user.name, initials: initials(me.user.name), email: me.user.email, role: 'Tenant admin' });
  Object.assign(tenantProfile, { id: me.tenant.id, name: me.tenant.name, legalName: me.tenant.name, kind: 'Tenant', cell: '', cellLocation: '', plan: '', provisionedAt: importedAt });
  deskQueues.splice(0, deskQueues.length);

  const objects = config.objects;
  const published: Record<string, string> = {};
  const orgs = merge('orgs', adaptOrgs(op.orgs ?? []), objects, published);
  orgConfigs.splice(0, orgConfigs.length, ...(orgs as never[]));

  const articles = merge('articles', adaptArticles(op.articles ?? []), objects, published);
  const kbOrgs = [...new Set([...orgs.map((o) => o.id as string), ...articles.map((a) => a.organizationId as string)])];
  const knowledgeBases: KnowledgeBase[] = kbOrgs.map((org) => {
    const mine = articles.filter((a) => a.organizationId === org);
    const name = org === 'tenant' ? 'Shared knowledge' : `${orgs.find((o) => o.id === org)?.name ?? 'Organisation'} knowledge`;
    return {
      id: kbIdFor(org), name, organizationId: org, languages: [...new Set(mine.map((a) => a.language as string))], source: 'Articles written in this console',
      lastIngest: Math.max(importedAt, ...(op.articles ?? []).filter((a) => orgRef(a.organization_id) === org).map((a) => Date.parse(a.updated_at))),
      chunks: mine.length, articleCount: mine.length, status: 'healthy',
    };
  });

  const roles = merge('roles', builtInRoles.filter((r) => Object.values(ROLE_ID).includes(r.id)).map((r) => ({ ...stripMeta(r), mfaRequired: false }) as Omit<RoleDef, 'meta'>), objects, published);

  const collections: Collections = {
    orgs,
    roles,
    skills: merge('skills', adaptSkills(op.skills ?? []), objects, published),
    calendars: merge('calendars', adaptCalendars(op.calendars ?? []), objects, published),
    slaPolicies: merge('slaPolicies', adaptSla(op.slaPolicies ?? []), objects, published),
    queues: merge('queues', adaptQueues(op.queues ?? []), objects, published),
    lifecycles: merge('lifecycles', [], objects, published),
    dispositionSets: merge('dispositionSets', adaptDispositions(op.dispositions ?? [], orgNameOf), objects, published),
    customFields: merge('customFields', [], objects, published),
    webChat: merge('webChat', adaptWebChat(op.channels ?? []), objects, published),
    whatsapp: merge('whatsapp', adaptWhatsApp(op.channels ?? []), objects, published),
    email: merge('email', adaptEmail(op.channels ?? []), objects, published),
    aiAgents: merge('aiAgents', adaptAiAgents(op.aiAgents ?? [], op.promptVersions ?? []), objects, published),
    tools: merge('tools', builtInTools(), objects, published),
    handover: merge('handover', [], objects, published),
    guardrails: merge('guardrails', [], objects, published),
    languages: merge('languages', [], objects, published),
    articles,
    workflows: merge('workflows', [], objects, published),
  } as unknown as Collections;

  const adminUsers = users.items.map(adaptUser);
  useAdmin.setState({
    ...collections,
    users: adminUsers,
    tags: [],
    evalRuns: [],
    knowledgeBases,
    disputes: {},
    published,
    orgScope: 'all',
  });
  useAdmin.setState({ audit: audit.items.map(adaptAudit) });

  Object.assign(usageSummary, {
    seatsUsed: adminUsers.filter((u) => u.status !== 'suspended').length,
    aiSpendUsd: collections.aiAgents.reduce((a, g) => a + g.spentUsd, 0),
    aiConversations30d: collections.aiAgents.reduce((a, g) => a + g.conversations30d, 0),
    conversations30d: collections.aiAgents.reduce((a, g) => a + g.conversations30d, 0),
  });
  tenantProfile.seats = adminUsers.length;
  tenantProfile.aiBudgetUsd = collections.aiAgents.reduce((a, g) => a + g.monthlyBudgetUsd, 0);

  await loadLedger();
  installActions();
}
